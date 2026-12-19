import { CONFIG } from '../config';
import {
  Calibrator, findContacts, PieceTracker, PROFILES, v4, type Contacts, type Mismatch, type PieceProfile, type TouchPoint,
} from '../piece';
import { CARE, SAFETY_PAGE } from './care';
import { createInput, inputKind, loadScale, saveScale } from './input';
import { drawContacts, drawSurface } from './labDraw';
import { loadGameProfile, loadLiftGap, markSetupDone, saveControls, saveGameProfile } from './settings';

type Step = 'piece' | 'care' | 'gestures' | 'calibrate' | 'try';
type Skill = 'move' | 'twist' | 'fire' | 'lift';

/** Which game to open when setup is finished. */
let nextScreen = '#play';
export function openSetup(then: string): void {
  nextScreen = then;
  location.hash = '#setup';
}

/** One line on what is touching and what is not. */
function describeContacts(c: Contacts): string {
  const extra = c.others.length > 0 && c.pads ? ' Something else is touching the glass too, shown in red.' : '';
  if (c.touching === 0) return 'Put the Slidestick on the glass and keep hold of it.';
  if (c.touching === c.needed) return `All ${c.needed} pads are touching. Hold it still.${extra}`;
  const count = `${c.touching} of ${c.needed} pads touching.`;
  if (!c.pads) return count;
  const outer = c.pads.filter((p) => !p.touching && p.id !== 'LIFT').length;
  const centre = c.pads.some((p) => !p.touching && p.id === 'LIFT');
  const missing = [centre ? 'the centre pad' : '', outer === 1 ? 'an outer pad' : outer > 1 ? `${outer} outer pads` : '']
    .filter(Boolean).join(' and ');
  return `${count} Missing ${missing}.${extra}`;
}

/** First run: choose the piece, calibrate, then try each action once. */
export function mountSetup(root: HTMLElement): () => void {
  const kind = inputKind();
  const apple = /iPad|Macintosh/.test(navigator.userAgent);
  // Mouse and keyboard have nothing to choose or calibrate.
  const steps: Step[] = kind === 'sim' ? ['try']
    : ['piece', 'care', ...(apple ? ['gestures' as const] : []), 'calibrate', 'try'];
  let index = 0;
  let withFingers = false;

  root.innerHTML = `
    <div class="lab">
      <canvas class="surface" aria-label="Touch surface"></canvas>
      <aside class="panel">
        <header><button data-back>Back</button><h1>Setup</h1></header>
        <div class="step" data-step></div>
      </aside>
    </div>`;
  const surface = root.querySelector<HTMLCanvasElement>('.surface')!;
  const body = root.querySelector<HTMLElement>('[data-step]')!;
  root.querySelector('[data-back]')!.addEventListener('click', () => {
    if (index === 0) location.hash = '';
    else if (withFingers) { withFingers = false; index = 0; showStep(); }
    else { index--; showStep(); }
  });

  let profile = kind === 'sim' ? v4 : loadGameProfile();
  let scale = loadScale(kind, profile).pxPerMm;
  const input = createInput(kind, surface, profile, kind === 'sim' ? scale : undefined);
  const tracker = new PieceTracker(profile, {
    ...CONFIG.piece.tracker, liftGapMs: loadLiftGap(CONFIG.piece.tracker.liftGapMs),
  }, input.simulator?.pxPerMm ?? scale);
  if (input.simulator) scale = input.simulator.pxPerMm;

  let touches: TouchPoint[] = [];
  let calibrator: Calibrator | null = null;
  let prompt: string | null = null;
  let shown: Mismatch | undefined;
  let start: { x: number; y: number } | null = null;
  let turned = 0;
  let lastHeading = 0;
  const done = new Set<Skill>();

  input.source.onFrame((f) => { touches = f.touches; tracker.handleFrame(f); });
  const onTry = () => steps[index] === 'try';
  tracker.onEvent((e) => {
    if (!onTry()) return;
    if (e.type === 'triggerDown') finish('fire');
    if (e.type === 'lifted') finish('lift');
    if (e.type === 'acquired') start = null;
  });

  function finish(skill: Skill): void {
    if (done.has(skill)) return;
    done.add(skill);
    showStep();
  }

  function next(): void {
    if (index < steps.length - 1) { index++; showStep(); return; }
    markSetupDone(kind);
    location.hash = nextScreen;
  }

  function button(text: string, run: () => void, primary = true): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = text;
    if (primary) b.className = 'primary';
    b.addEventListener('click', run);
    return b;
  }

  function choose(p: PieceProfile): void {
    withFingers = false;
    saveControls('slidestick');
    profile = p;
    saveGameProfile(p);
    tracker.setProfile(p);
    scale = loadScale(kind, p).pxPerMm;
    tracker.setPxPerMm(scale);
  }

  /** Say what the screen saw, and what to do about it. */
  function explain(m: Mismatch): void {
    const note = body.querySelector<HTMLElement>('[data-why]')!;
    const p = document.createElement('p');
    const fit = m.errorMm === null ? '' : `, and the closest fit was ${m.errorMm.toFixed(1)} mm out`;
    const seen = document.createElement('p');
    seen.textContent = `The screen saw ${m.touches} touches${fit}.`;
    note.replaceChildren(p, seen);
    const other = m.looksLike;
    if (other && nextScreen === '#duel' && other.id !== 'v4') {
      p.textContent = `This looks like a ${other.id}. Puck Duel needs a v4, because it has the button.`;
    } else if (other) {
      p.textContent = `This looks like a ${other.id}, and you chose ${profile.id}.`;
      note.append(button(`Use ${other.id}`, () => { choose(other); showStep(); }));
    } else if (m.centreMissing) {
      p.textContent = 'The outer pads fit but the centre pad is not touching. Check that it moves freely, and keep your other fingers off the glass.';
    } else {
      p.textContent = 'Keep your other fingers and your palm off the glass, and check that every pad is clean and touching.';
    }
  }

  function showStep(): void {
    const step = steps[index]!;
    shown = undefined;
    calibrator = null;
    prompt = null;
    if (step === 'piece') {
      body.innerHTML = '<h2>Which Slidestick do you have?</h2><p>v3 has no button, so it can fly in Rocket Blaster but cannot shoot, and it cannot play Puck Duel.</p>';
      for (const p of Object.values(PROFILES)) {
        if (nextScreen === '#duel' && p.id !== 'v4') continue;
        body.append(button(p.id === 'v4' ? 'v4, with a button' : 'v3, no button', () => {
          choose(p);
          next();
        }, p === profile));
      }
      // Bare hands need no calibration, only the iPad gestures turned off.
      body.append(button("I don't have one, use my fingers", () => {
        withFingers = true;
        saveControls('fingers');
        if (apple) { index = steps.indexOf('gestures'); showStep(); } else location.hash = nextScreen;
      }, false));
    } else if (step === 'care') {
      body.innerHTML = `<h2>Look after your screen</h2>
        <p>${CARE}</p>
        <p>Stop if it feels gritty, and never use it on a folding or soft plastic screen. You use it at your own risk.</p>
        <p><a href="${SAFETY_PAGE}">Read the safety notes</a></p>`;
      body.append(button('I understand', next));
    } else if (step === 'gestures') {
      body.innerHTML = `<h2>Turn off iPad gestures</h2>
        <p>The games use four or more touches at once, which iPadOS can take as a gesture to switch apps.</p>
        <p>In Settings, open Multitasking &amp; Gestures and turn off Four &amp; Five Finger Gestures.</p>`;
      body.append(button('Done', () => {
        if (withFingers) location.hash = nextScreen;
        else next();
      }));
    } else if (step === 'calibrate') {
      body.innerHTML = `<h2>Measure the screen</h2><p>Place your ${profile.id} Slidestick on the left and hold it still for a second.</p>
        <canvas class="contacts" aria-hidden="true"></canvas>
        <p class="contact-line" data-contacts role="status"></p>
        <div data-why role="status"></div>`;
      calibrator = new Calibrator(profile, CONFIG.piece.calibration);
      prompt = 'Hold the Slidestick still here';
      if (loadScale(kind, profile).calibrated) body.append(button('Keep the current setting', next, false));
    } else {
      const list: [Skill, string, string][] = [
        ['move', 'Slide it', 'Move the mouse'],
        ['twist', 'Twist it', 'Turn with Q and E, or the mouse wheel'],
        ['fire', 'Press the button', 'Fire with Space, or click'],
        ['lift', 'Lift it off, then put it back', 'Press L to lift, then L again to place it back'],
      ];
      const wanted = list.filter(([s]) => s !== 'fire' || profile.pads.some((p) => p.kind === 'trigger'));
      body.innerHTML = '<h2>Try the controls</h2><ul class="skills"></ul>';
      for (const [skill, real, sim] of wanted) {
        const li = document.createElement('li');
        li.textContent = kind === 'sim' ? sim : real;
        li.dataset.skill = skill;
        li.classList.toggle('done', done.has(skill));
        body.querySelector('ul')!.append(li);
      }
      const ready = wanted.every(([s]) => done.has(s));
      body.append(button(ready ? 'Play' : 'Skip and play', next, ready));
    }
  }

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    input.source.update(now);
    tracker.tick(now);
    const { state } = tracker;
    if (onTry() && state.status === 'TRACKING') {
      if (!start) { start = { x: state.x, y: state.y }; lastHeading = state.heading; turned = 0; }
      const step = state.heading - lastHeading;
      turned += step - 2 * Math.PI * Math.round(step / (2 * Math.PI));
      lastHeading = state.heading;
      if (Math.hypot(state.x - start.x, state.y - start.y) > 30) finish('move');
      if (Math.abs(turned) > Math.PI / 4) finish('twist');
    }
    let progress: number | null = null;
    let contacts: Contacts | null = null;
    if (calibrator) {
      contacts = findContacts(touches, profile, CONFIG.piece.calibration, scale);
      drawContacts(body.querySelector<HTMLCanvasElement>('.contacts')!, contacts, scale);
      const line = body.querySelector<HTMLElement>('[data-contacts]')!;
      const text = describeContacts(contacts);
      if (line.textContent !== text) line.textContent = text;
      line.classList.toggle('ok', contacts.touching === contacts.needed);
      const status = calibrator.update(now, touches);
      // A ring that fills looks like success, so it waits for every pad.
      if (status.phase === 'holding') progress = contacts.touching === contacts.needed ? status.progress : null;
      else if (status.phase === 'waiting' && status.message !== 'place') {
        prompt = `That did not match a ${profile.id} Slidestick`;
        if (status.mismatch && status.mismatch !== shown) { shown = status.mismatch; explain(shown); }
      } else if (status.phase === 'done') {
        saveScale(kind, profile, status.pxPerMm);
        scale = status.pxPerMm;
        tracker.setPxPerMm(scale);
        tracker.handleFrame({ t: now, kind: 'move', touches, changed: [] });
        next();
      }
    }
    drawSurface(surface, { touches, tracker, profile, pxPerMm: scale, prompt, holdProgress: progress, contacts });
  };

  if (input.simulator) {
    const sim = input.simulator;
    sim.moveTo(surface.clientWidth / 2 / sim.pxPerMm, surface.clientHeight / 2 / sim.pxPerMm);
    sim.setProfile(profile, performance.now());
  }
  showStep();
  loop();
  return () => { cancelAnimationFrame(raf); input.dispose(); };
}
