import { CONFIG } from '../config';
import {
  accuracy, Calibrator, isCorrect, parseTrace, PieceTracker, PROFILES, suggestLiftGap, TracePlayer,
  TraceRecorder, v3, type LossReport, type TouchFrame, type TouchPoint, type Trace,
} from '../piece';
import { clearScale, createInput, inputKind, loadScale, saveScale } from './input';
import { drawSurface, PadHistory } from './labDraw';
import { LabelledTest } from './labTest';
import { isNonNegative, isString, load, save } from './storage';

const LAB = CONFIG.lab;

const CALIBRATION_HELP = {
  place: 'Place the Slidestick and hold it still',
  'poor-fit': 'Those touches do not match this profile. Try again',
  ambiguous: 'The layout was unclear. Try again',
};

const REASONS: Record<LossReport['reason'], string> = {
  gap: 'gap rule',
  'lift-held': 'LIFT still down at timeout',
  cancelled: 'cancelled by the system',
  'one-pad': 'one pad left for too long',
  'poor-fit': 'pads stopped matching',
};

export function mountTouchLab(root: HTMLElement): () => void {
  const kind = inputKind();
  root.innerHTML = `
    <div class="lab">
      <canvas class="surface" aria-label="Touch surface"></canvas>
      <aside class="panel">
        <header><button data-id="back">Back</button><h1>Touch Lab</h1></header>
        <p class="status" data-id="status" role="status"></p>
        <dl data-id="readout"></dl>
        <canvas class="timeline" data-id="timeline" aria-label="Pads over the last 3 seconds"></canvas>

        <section>
          <label>Slidestick
            <select data-id="profile">
              ${Object.keys(PROFILES).map((id) => `<option>${id}</option>`).join('')}
            </select>
          </label>
          <div class="row">
            <button data-id="calibrate">Calibrate</button>
            <button data-id="clearScale">Clear</button>
          </div>
          <p data-id="scale"></p>
          <label>liftGapMs <output data-id="gapValue"></output>
            <input data-id="gap" type="range" step="1" min="${LAB.liftGapMinMs}" max="${LAB.liftGapMaxMs}" />
          </label>
        </section>

        <section>
          <h2>Release and lift test</h2>
          <button data-id="test"></button>
          <div data-id="result" aria-live="polite"></div>
        </section>

        <section>
          <h2>Trace</h2>
          <div class="row">
            <button data-id="record"></button>
            <button data-id="export">Export JSON</button>
          </div>
          <div class="row">
            <button data-id="replay"></button>
            <label class="button">Open file<input data-id="file" type="file" accept=".json,application/json" /></label>
          </div>
          <p data-id="trace"></p>
        </section>

        <section>
          <h2>Losses</h2>
          <ol class="losses" data-id="losses"></ol>
        </section>

        <p class="hint">${kind === 'sim'
    ? 'Simulator: move the mouse. Wheel or Q and E rotate. Click or Space fires. R releases, L lifts, N adds noise.'
    : 'On an iPad, first turn off Four &amp; Five Finger Gestures in Settings, under Multitasking &amp; Gestures. They can cancel the pads.'}</p>
      </aside>
    </div>`;

  const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
    root.querySelector<T>(`[data-id="${id}"]`)!;
  const surface = root.querySelector<HTMLCanvasElement>('.surface')!;
  const timeline = $<HTMLCanvasElement>('timeline');
  const profileSelect = $<HTMLSelectElement>('profile');
  const gapInput = $<HTMLInputElement>('gap');
  const fileInput = $<HTMLInputElement>('file');
  const setText = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };

  // v3 is the only printed piece, so it is the default.
  const savedProfile = load('profile', isString);
  let profile = PROFILES[savedProfile ?? ''] ?? v3;
  let scale = loadScale(kind, profile);
  let liftGap = load('liftGapMs', isNonNegative) ?? CONFIG.piece.tracker.liftGapMs;

  const tracker = new PieceTracker(
    profile, { ...CONFIG.piece.tracker, liftGapMs: liftGap }, scale.pxPerMm,
  );
  const input = createInput(kind, surface, profile);
  const history = new PadHistory();
  const recorder = new TraceRecorder(LAB.recordingMaxMs);

  let touches: TouchPoint[] = [];
  let calibrator: Calibrator | null = null;
  let calibrationError: string | null = null;
  let test: LabelledTest | null = null;
  let trace: Trace | null = null;
  let player: TracePlayer | null = null;
  let replayEndedAt: number | null = null;
  let presses = 0;
  let losses = 0;

  const handleFrame = (frame: TouchFrame) => {
    touches = frame.touches;
    recorder.add(frame);
    tracker.handleFrame(frame);
    history.update(frame.t, tracker.debug.touchIds, profile.pads);
  };
  input.source.onFrame((f) => { if (!player) handleFrame(f); });

  tracker.onEvent((e) => { if (e.type === 'triggerDown') presses++; });
  tracker.onLoss((report) => {
    losses++;
    test?.add(report);
    logLoss(report);
    if (test?.finished) finishTest(test);
  });

  function logLoss(r: LossReport): void {
    const li = document.createElement('li');
    const first = r.order[0]?.t ?? r.t;
    const order = r.order.map((o) => `${o.pad} +${(o.t - first).toFixed(0)}`).join(', ');
    const gap = r.gapMs === null ? 'no gap' : `gap ${r.gapMs.toFixed(1)} ms`;
    const title = document.createElement('strong');
    title.textContent = r.decision;
    li.append(title, ` ${gap}, ${REASONS[r.reason]}`, document.createElement('br'), order);
    $('losses').prepend(li);
    while ($('losses').children.length > LAB.lossLogLength) $('losses').lastChild!.remove();
  }

  // ---- settings ----

  function applyScale(): void {
    scale = loadScale(kind, profile);
    tracker.setPxPerMm(scale.pxPerMm);
    // A piece held perfectly still sends no events, so show it again here.
    if (touches.length > 0) {
      tracker.handleFrame({ t: performance.now(), kind: 'move', touches, changed: [] });
    }
    renderControls();
  }

  function setLiftGap(ms: number): void {
    liftGap = ms;
    tracker.setLiftGapMs(ms);
    save('liftGapMs', ms);
    renderControls();
  }

  function selectProfile(id: string): void {
    stopReplay();
    calibrator = null;
    cancelTest();
    if (recorder.recording) trace = finishRecording(); // while the old profile still applies
    profile = PROFILES[id] ?? v3;
    save('profile', profile.id);
    tracker.setProfile(profile);
    history.clear();
    applyScale();
    input.simulator?.setProfile(profile, performance.now());
  }

  // ---- recording and replay ----

  function finishRecording(): Trace {
    return recorder.finish({
      profile: profile.id, pxPerMm: scale.pxPerMm, liftGapMs: liftGap, device: navigator.userAgent,
    });
  }

  function stopReplay(): void {
    if (!player) return;
    player.dispose();
    player = null;
    touches = [];
    tracker.reset();
    tracker.setLiftGapMs(liftGap);
    tracker.setPxPerMm(scale.pxPerMm);
    renderControls();
  }

  function startReplay(source: Trace): void {
    const wanted = PROFILES[source.profile];
    if (!wanted) throw new Error(`Unknown profile ${source.profile}`);
    stopReplay();
    cancelTest();
    if (recorder.recording) recorder.finish({ ...source });
    if (wanted !== profile) {
      profileSelect.value = wanted.id;
      selectProfile(wanted.id);
    }
    calibrator = null;
    trace = source;
    replayEndedAt = null;
    tracker.setPxPerMm(source.pxPerMm);
    tracker.setLiftGapMs(source.liftGapMs);
    player = new TracePlayer(source);
    player.onFrame(handleFrame);
    renderControls();
  }

  // ---- labelled test ----

  function startTest(): void {
    stopReplay();
    calibrator = null;
    $('result').replaceChildren();
    // Every test is recorded, so a good one can be exported as a fixture.
    recorder.begin(performance.now(), touches);
    test = new LabelledTest((t, label) => recorder.mark(t, label));
    renderControls();
  }

  function cancelTest(): void {
    if (!test) return;
    test = null;
    trace = finishRecording();
    renderControls();
  }

  function finishTest(done: LabelledTest): void {
    const { trials } = done;
    test = null;
    trace = finishRecording();
    const suggestion = suggestLiftGap(trials, { min: LAB.liftGapMinMs, max: LAB.liftGapMaxMs });
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const right = (label: string) => {
      const of = trials.filter((t) => t.label === label);
      return `${of.filter((t) => isCorrect(t, liftGap)).length} of ${of.length}`;
    };
    const p = document.createElement('p');
    p.textContent = `Accuracy ${pct(accuracy(trials, liftGap))} at ${liftGap} ms: `
      + `releases ${right('release')}, lifts ${right('lift')}. `
      + `Suggested liftGapMs is ${suggestion.liftGapMs}, which gives ${pct(suggestion.accuracy)}.`;
    const use = document.createElement('button');
    use.textContent = `Use ${suggestion.liftGapMs} ms`;
    use.addEventListener('click', () => {
      setLiftGap(suggestion.liftGapMs);
      use.disabled = true;
    });
    $('result').replaceChildren(p, use);
    renderControls();
  }

  // ---- panel ----

  function renderControls(): void {
    profileSelect.value = profile.id;
    gapInput.value = String(liftGap);
    setText($('gapValue'), `${liftGap} ms`);
    setText($('calibrate'), calibrator ? 'Cancel' : 'Calibrate');
    setText($('test'), test ? 'Cancel test' : 'Start test');
    setText($('record'), recorder.recording ? 'Stop' : 'Record');
    setText($('replay'), player ? 'Stop replay' : 'Replay');
    setText($('scale'), `${scale.pxPerMm.toFixed(3)} px per mm, `
      + (scale.calibrated ? 'calibrated' : 'a guess until calibrated'));
    $<HTMLButtonElement>('record').disabled = test !== null || player !== null;
    $<HTMLButtonElement>('export').disabled = trace === null || recorder.recording;
    $<HTMLButtonElement>('replay').disabled = !player && (trace === null || recorder.recording);
    $<HTMLButtonElement>('clearScale').disabled = !scale.calibrated;
    $<HTMLButtonElement>('calibrate').disabled = player !== null;
  }

  function renderReadout(): void {
    const { state, debug } = tracker;
    setText($('status'), state.status);
    $('status').dataset.status = state.status;
    const match = debug.lastMatch;
    let fit = `${debug.fitErrorMm.toFixed(2)} mm`;
    if (state.status !== 'TRACKING') {
      // Explain why nothing is being tracked.
      fit = touches.length < 4 || !match?.best ? `needs 4 touches, has ${touches.length}`
        : `${match.best.fit.rms.toFixed(2)} mm, ${match.reason === 'ambiguous' ? 'ambiguous' : 'too large'}`;
    }
    const rows: [string, string][] = [
      ['Position', `${state.x.toFixed(1)}, ${state.y.toFixed(1)} mm`],
      ['Heading', `${((state.heading * 180) / Math.PI).toFixed(1)}°`],
      ['Fit error', fit],
      ['Confidence', state.confidence.toFixed(2)],
      ['Trigger', `${state.triggerDown ? 'DOWN' : 'up'}, ${presses} presses`],
      ['Touches', `${touches.length}, ${losses} losses`],
    ];
    const dl = $('readout');
    if (dl.children.length === 0) {
      for (const [name] of rows) {
        const dt = document.createElement('dt');
        dt.textContent = name;
        dl.append(dt, document.createElement('dd'));
      }
    }
    rows.forEach(([, value], i) => setText(dl.children[i * 2 + 1] as HTMLElement, value));
    const traceText = recorder.recording ? `Recording, ${recorder.frameCount} frames`
      : trace ? `${trace.frames.length} frames, ${trace.marks.length} labels` : 'Nothing recorded yet';
    setText($('trace'), traceText);
  }

  // ---- wiring ----

  const on = (id: string, type: string, run: () => void) => $(id).addEventListener(type, () => {
    run();
    // Give the keyboard back to the simulator.
    if (kind === 'sim' && type !== 'input') (document.activeElement as HTMLElement | null)?.blur();
  });
  on('back', 'click', () => { location.hash = ''; });
  on('profile', 'change', () => selectProfile(profileSelect.value));
  on('gap', 'input', () => setLiftGap(Number(gapInput.value)));
  on('calibrate', 'click', () => {
    cancelTest();
    calibrationError = null;
    calibrator = calibrator ? null : new Calibrator(profile, CONFIG.piece.calibration);
    renderControls();
  });
  on('clearScale', 'click', () => { clearScale(kind, profile); applyScale(); });
  on('test', 'click', () => { if (test) cancelTest(); else startTest(); });
  on('record', 'click', () => {
    if (recorder.recording) trace = finishRecording();
    else recorder.begin(performance.now(), touches);
    renderControls();
  });
  on('replay', 'click', () => { if (player) stopReplay(); else if (trace) startReplay(trace); });
  on('export', 'click', () => {
    if (!trace) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(trace)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `trace-${trace.profile}-${new Date().toISOString().slice(0, 19).replace(/:/g, '')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });
  on('file', 'change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    void file?.text().then((text) => {
      startReplay(parseTrace(text));
    }).catch(() => { alert('That file is not a Touch Lab trace.'); });
  });

  // ---- loop ----

  function updateCalibration(now: number): void {
    if (!calibrator) return;
    const status = calibrator.update(now, touches);
    if (status.phase === 'done') {
      saveScale(kind, profile, status.pxPerMm);
      calibrator = null;
      applyScale();
    } else if (status.phase === 'waiting' && status.message !== 'place') {
      calibrationError = CALIBRATION_HELP[status.message];
    }
  }

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    input.source.update(now);
    if (player) {
      player.update(now);
      if (player.finished) replayEndedAt ??= now;
      // Let the last decision play out first.
      if (replayEndedAt !== null && now - replayEndedAt > LAB.replayTailMs) stopReplay();
    }
    tracker.tick(now);
    history.update(now, tracker.debug.touchIds, profile.pads);
    updateCalibration(now);
    test?.update(now, tracker.state.status);

    const holding = calibrator?.status.phase === 'holding' ? calibrator.status.progress : null;
    const prompt = calibrator ? calibrationError ?? CALIBRATION_HELP.place
      : test ? test.prompt : player ? 'Replaying' : null;
    drawSurface(surface, {
      touches, tracker, profile, prompt, holdProgress: holding,
      pxPerMm: player && trace ? trace.pxPerMm : scale.pxPerMm,
    });
    history.draw(timeline, now, profile.pads);
    renderReadout();
  };

  if (input.simulator) {
    const { width, height } = surface.getBoundingClientRect();
    input.simulator.moveTo(width / 2 / input.simulator.pxPerMm, height / 2 / input.simulator.pxPerMm);
    input.simulator.setProfile(profile, performance.now());
  }
  renderControls();
  loop();

  return () => {
    cancelAnimationFrame(raf);
    input.dispose();
    player?.dispose();
  };
}
