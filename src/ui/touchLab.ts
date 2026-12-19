import { CONFIG } from '../config';
import {
  accuracy, Calibrator, DepartureWatcher, findContacts, isLift, parseTrace, PieceTracker, slidestick,
  spreadAccuracy, suggestLiftGap, suggestSpread, TracePlayer, TraceRecorder, type Departure,
  type DepartureTrial, type LossReport, type PadId, type TouchFrame, type TouchPoint, type Trace,
  type Trial,
} from '../piece';
import { clearScale, createInput, inputKind, loadScale, saveScale } from './input';
import { drawDeparture, drawSurface, drawTrials, PadHistory } from './labDraw';
import { GuessTest, LabelledTest } from './labTest';
import { isNonNegative, load, save } from './storage';

const LAB = CONFIG.lab;

const CALIBRATION_HELP = {
  place: 'Place the Slidestick and hold it still',
  'poor-fit': 'Those touches do not match the Slidestick. Try again',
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
          <h2>Lift or release</h2>
          <p class="verdict" data-id="verdict" role="status">Hold the Slidestick on the screen, then lift it or let go</p>
          <p data-id="verdictWhy"></p>
          <div class="row" data-id="mark" hidden>
            <button data-id="right">Right</button>
            <button data-id="wrong">Wrong</button>
          </div>
          <p data-id="score" hidden></p>
          <canvas class="departure" data-id="departure" aria-label="When each pad left the glass" hidden></canvas>
          <label>Pads this far apart count as a lift <output data-id="spreadValue"></output>
            <input data-id="spread" type="range" step="1" min="${LAB.spreadMinMs}" max="${LAB.spreadMaxMs}" />
          </label>
          <div class="row">
            <button data-id="test"></button>
            <button data-id="guess"></button>
          </div>
          <canvas class="trials" data-id="trials" aria-label="How far apart the pads left in each try" hidden></canvas>
          <div data-id="result" aria-live="polite"></div>
        </section>

        <section>
          <div class="row">
            <button data-id="calibrate">Calibrate</button>
            <button data-id="clearScale">Clear</button>
          </div>
          <p data-id="scale"></p>
          <label>Centre pad gap that counts as a lift <output data-id="gapValue"></output>
            <input data-id="gap" type="range" step="1" min="${LAB.liftGapMinMs}" max="${LAB.liftGapMaxMs}" />
          </label>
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
  const gapInput = $<HTMLInputElement>('gap');
  const spreadInput = $<HTMLInputElement>('spread');
  const fileInput = $<HTMLInputElement>('file');
  const setText = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };

  const profile = slidestick;
  let scale = loadScale(kind, profile);
  let liftGap = load('liftGapMs', isNonNegative) ?? CONFIG.piece.tracker.liftGapMs;

  let spread = load('spreadMs', isNonNegative) ?? LAB.spreadMs;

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
  let guess: GuessTest | null = null;
  let trace: Trace | null = null;
  let player: TracePlayer | null = null;
  let replayEndedAt: number | null = null;
  let lastDeparture: Departure | null = null;
  let lastReport: LossReport | null = null; // what the tracker made of the same loss
  let results: DepartureTrial[] = [];
  let presses = 0;
  let losses = 0;

  const watcher = new DepartureWatcher(LAB.departure, (d) => {
    // An older report belongs to something else.
    const report = lastReport && lastReport.t >= d.order[0]!.t ? lastReport : null;
    lastReport = null;
    if (guess?.pending) return; // keep the last guess up until it is marked
    lastDeparture = d;
    test?.add(d, report);
    guess?.add(isLift(d, spread) ? 'lift' : 'release', d, report);
    renderDeparture();
    if (guess) renderControls();
    if (test?.finished) finishTest(test);
  }, () => {
    lastReport = null;
    if (guess?.pending) return;
    lastDeparture = null;
    renderDeparture();
    setText($('verdict'), 'Cancelled');
    setText($('verdictWhy'), 'The tablet took over those touches, so that one doesn\u2019t count. '
      + 'On an iPad, turn off Four & Five Finger Gestures.');
  });

  /** Tell the watcher which pad is which, guessing if the piece isn't tracked. */
  function namePads(): void {
    if (tracker.state.status === 'TRACKING') {
      watcher.name(tracker.debug.touchIds);
      return;
    }
    if (watcher.departing || touches.length < LAB.departure.minPads) return;
    const { pads } = findContacts(touches, profile, CONFIG.piece.calibration, scale.pxPerMm);
    const ids = new Map<PadId, number>();
    for (const p of pads ?? []) {
      const touch = p.touching && touches.find((q) => q.x === p.x && q.y === p.y);
      if (touch) ids.set(p.id, touch.id);
    }
    watcher.name(ids);
  }

  const handleFrame = (frame: TouchFrame) => {
    touches = frame.touches;
    recorder.add(frame);
    tracker.handleFrame(frame);
    watcher.handleFrame(frame); // after the tracker, so its report is already in
    namePads();
    history.update(frame.t, tracker.debug.touchIds, profile.pads);
  };
  input.source.onFrame((f) => { if (!player) handleFrame(f); });

  tracker.onEvent((e) => {
    if (e.type === 'triggerDown') presses++;
    if (e.type === 'acquired') lastReport = null;
  });
  tracker.onLoss((report) => {
    losses++;
    lastReport = report;
    logLoss(report);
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

  function setSpread(ms: number): void {
    spread = ms;
    save('spreadMs', ms);
    renderControls();
    renderDeparture();
  }

  // ---- lift or release ----

  function renderDeparture(): void {
    const d = lastDeparture;
    $('departure').hidden = d === null;
    if (!d) return;
    const lifted = isLift(d, spread);
    setText($('verdict'), lifted ? 'Lifted' : 'Released');
    $('verdict').dataset.status = lifted ? 'LIFTED' : 'RELEASED';
    const ms = Math.round(d.spreadMs);
    setText($('verdictWhy'), !d.complete ? `Some pads were still touching after ${ms} ms`
      : ms === 0 ? `All ${d.order.length} pads left together`
        : `The ${d.order.length} pads left over ${ms} ms`);
    drawDeparture($<HTMLCanvasElement>('departure'), d, spread);
  }

  function renderResults(): void {
    $('trials').hidden = results.length === 0;
    if (results.length === 0) return;
    drawTrials($<HTMLCanvasElement>('trials'), results, spread);
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const both = new Set(results.map((t) => t.label)).size === 2;
    const range = (label: string) => {
      const all = results.filter((t) => t.label === label).map((t) => Math.round(t.departure.spreadMs));
      const lo = Math.min(...all), hi = Math.max(...all);
      return lo === hi ? `${lo} ms` : `${lo} to ${hi} ms`;
    };
    if (!both) {
      const p = document.createElement('p');
      p.textContent = 'Try some lifts and some releases to see whether they can be told apart.';
      $('result').replaceChildren(p);
      return;
    }
    const line = (text: string) => {
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    };
    const use = (text: string, run: () => void) => {
      const b = document.createElement('button');
      b.textContent = text;
      b.addEventListener('click', run);
      return b;
    };

    const all = suggestSpread(results, { min: LAB.spreadMinMs, max: LAB.spreadMaxMs });
    const out: HTMLElement[] = [
      line(`Pads left over ${range('release')} when you let go and ${range('lift')} when you lifted.`),
      line(`Timing every pad: ${pct(spreadAccuracy(results, spread))} right at ${spread} ms. `
        + `The best setting is ${all.thresholdMs} ms, which gets ${pct(all.accuracy)}.`),
    ];
    if (all.thresholdMs !== spread) {
      out.push(use(`Use ${all.thresholdMs} ms`, () => setSpread(all.thresholdMs)));
    }

    // The games use only the centre pad, so show how that did on the same tries.
    const centre = results.filter((t): t is DepartureTrial & Trial => t.report !== null);
    if (centre.length < results.length) {
      out.push(line(`Timing the centre pad only: it could judge ${centre.length} of ${results.length}, `
        + 'because the Slidestick has to be fully tracked first.'));
    } else {
      const best = suggestLiftGap(centre, { min: LAB.liftGapMinMs, max: LAB.liftGapMaxMs });
      out.push(line(`Timing the centre pad only: ${pct(accuracy(centre, liftGap))} right at ${liftGap} ms. `
        + `The best setting is ${best.liftGapMs} ms, which gets ${pct(best.accuracy)}.`));
      if (best.liftGapMs !== liftGap) {
        out.push(use(`Use ${best.liftGapMs} ms for the centre pad`, () => setLiftGap(best.liftGapMs)));
      }
    }
    $('result').replaceChildren(...out);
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
    watcher.reset();
    tracker.setLiftGapMs(liftGap);
    tracker.setPxPerMm(scale.pxPerMm);
    renderControls();
  }

  function startReplay(source: Trace): void {
    if (source.profile !== profile.id) throw new Error(`Unknown profile ${source.profile}`);
    stopReplay();
    cancelTest();
    stopGuessing();
    if (recorder.recording) recorder.finish({ ...source });
    calibrator = null;
    trace = source;
    replayEndedAt = null;
    watcher.reset();
    tracker.setPxPerMm(source.pxPerMm);
    tracker.setLiftGapMs(source.liftGapMs);
    player = new TracePlayer(source);
    player.onFrame(handleFrame);
    renderControls();
  }

  // ---- labelled test ----

  function startTest(): void {
    stopReplay();
    stopGuessing();
    calibrator = null;
    clearResults();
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

  // ---- guessing ----

  function clearResults(): void {
    results = [];
    $('result').replaceChildren();
    $('score').hidden = true;
  }

  function startGuessing(): void {
    stopReplay();
    cancelTest();
    calibrator = null;
    clearResults();
    recorder.begin(performance.now(), touches);
    guess = new GuessTest();
    renderControls();
  }

  function stopGuessing(): void {
    if (!guess) return;
    results = guess.trials;
    guess = null;
    trace = finishRecording();
    renderControls();
  }

  function markGuess(right: boolean): void {
    const trial = guess?.mark(right);
    // We only know what it was now, so date the label from just before it happened.
    if (trial) recorder.mark(trial.departure.order[0]!.t - 1, trial.label);
    renderControls();
  }

  function finishTest(done: LabelledTest): void {
    results = done.trials;
    test = null;
    trace = finishRecording();
    renderControls();
  }

  // ---- panel ----

  function renderControls(): void {
    gapInput.value = String(liftGap);
    setText($('gapValue'), `${liftGap} ms`);
    spreadInput.value = String(spread);
    setText($('spreadValue'), `${spread} ms`);
    renderResults();
    setText($('calibrate'), calibrator ? 'Cancel' : 'Calibrate');
    setText($('test'), test ? 'Cancel test' : 'Start test');
    setText($('guess'), guess ? 'Stop guessing' : 'Guess mine');
    $('mark').hidden = !guess?.pending;
    if (guess) {
      $('score').hidden = false;
      setText($('score'), guess.score);
    }
    spreadInput.disabled = guess !== null; // so every guess is made the same way
    setText($('record'), recorder.recording ? 'Stop' : 'Record');
    setText($('replay'), player ? 'Stop replay' : 'Replay');
    setText($('scale'), `${scale.pxPerMm.toFixed(3)} px per mm, `
      + (scale.calibrated ? 'calibrated' : 'a guess until calibrated'));
    $<HTMLButtonElement>('record').disabled = test !== null || guess !== null || player !== null;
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
  on('gap', 'input', () => setLiftGap(Number(gapInput.value)));
  on('spread', 'input', () => setSpread(Number(spreadInput.value)));
  on('calibrate', 'click', () => {
    cancelTest();
    stopGuessing();
    calibrationError = null;
    calibrator = calibrator ? null : new Calibrator(profile, CONFIG.piece.calibration);
    renderControls();
  });
  on('clearScale', 'click', () => { clearScale(kind, profile); applyScale(); });
  on('test', 'click', () => { if (test) cancelTest(); else startTest(); });
  on('guess', 'click', () => { if (guess) stopGuessing(); else startGuessing(); });
  on('right', 'click', () => markGuess(true));
  on('wrong', 'click', () => markGuess(false));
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
    watcher.tick(now);
    namePads();
    test?.update(now, watcher.ready(now));

    const holding = calibrator?.status.phase === 'holding' ? calibrator.status.progress : null;
    const prompt = calibrator ? calibrationError ?? CALIBRATION_HELP.place
      : test ? test.prompt : guess ? guess.prompt : player ? 'Replaying' : null;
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
