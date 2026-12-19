import { CONFIG } from '../config';
import { DuelBot } from '../duel/bot';
import { drawDuel, SIDE_COLOURS, SIDE_NAMES } from '../duel/render';
import { DuelWorld, forward, type DuelEventType, type Result, type Side } from '../duel/world';
import { audio } from '../game/audio';
import { Effects } from '../game/effects';
import type { GameEventType } from '../game/world';
import { FingerPairTracker, PairTracker, slidestick } from '../piece';
import { createDuelInput } from './duelInput';
import { drawFingers, FINGER_HELP } from './fingerGuide';
import { inputKind, loadScale } from './input';
import { prepareCanvas } from './labDraw';
import { loadControls, loadLiftGap, loadSettings, settingsButtons } from './settings';
import { load, save } from './storage';

const D = CONFIG.duel;
const SIDES = [0, 1] as const;

type Phase = 'menu' | 'waiting' | 'countdown' | 'playing' | 'over';
type Opponent = 'person' | 'computer';

const SOUNDS: Partial<Record<DuelEventType, GameEventType>> = {
  fire: 'fire', wall: 'hit', deflect: 'blocked', clash: 'shotDestroyed', expire: 'kill',
  goal: 'bossPhase', penalty: 'damage', unlock: 'shield', over: 'won', refused: 'warning',
};

/** A saved choice, or the default if it is missing or no longer offered. */
function choice<T>(key: string, options: readonly T[], fallback: T): T {
  return load(key, (v): v is T => options.includes(v as T)) ?? fallback;
}

export function mountDuel(root: HTMLElement): () => void {
  const kind = inputKind();
  root.innerHTML = `
    <div class="play duel">
      <canvas class="surface" aria-label="Puck Duel table"></canvas>
      <section class="menu center" hidden></section>
      <p class="notice" hidden></p>
    </div>`;
  const stage = root.querySelector<HTMLElement>('.play')!;
  const canvas = root.querySelector('canvas')!;
  const menu = root.querySelector<HTMLElement>('.menu')!;
  const notice = root.querySelector<HTMLElement>('.notice')!;

  const OPPONENTS: readonly Opponent[] = ['person', 'computer'];
  let target = choice('duel.target', D.match.targets, D.match.target);
  let minutes = choice('duel.minutes', D.match.minuteOptions, D.match.minutes);
  // On a computer you are probably alone, so start against the machine.
  let opponent = choice<Opponent>(`duel.opponent.${kind}`, OPPONENTS, kind === 'sim' ? 'computer' : 'person');

  const arenaMm = CONFIG.game.simulatorArenaMm;
  const scale = kind === 'sim'
    ? Math.max(canvas.clientWidth / arenaMm.width, canvas.clientHeight / arenaMm.height)
    : loadScale(kind, slidestick).pxPerMm;
  const size = () => ({ w: canvas.clientWidth / scale, h: canvas.clientHeight / scale });

  const input = createDuelInput(kind, canvas, scale, () => opponent === 'person');
  const fingers = kind === 'touch' && loadControls() === 'fingers' ? new FingerPairTracker(
    CONFIG.piece.fingers, CONFIG.piece.fingerCrossMm, scale, () => canvas.clientWidth,
    [forward(0), forward(1)],
  ) : null;
  const pair = fingers ?? new PairTracker(slidestick, {
    ...CONFIG.piece.tracker, liftGapMs: loadLiftGap(CONFIG.piece.tracker.liftGapMs),
  }, CONFIG.piece.pair, scale, () => canvas.clientWidth);
  input.source.onFrame((f) => pair.handleFrame(f));

  let phase: Phase = 'menu';
  let fx = new Effects(loadSettings().reducedMotion);
  let world = newWorld();
  let bot = new DuelBot(world, 1);
  let phaseAge = 0;
  let absentFor = 0;
  let shown = '';

  for (const side of SIDES) {
    pair.trackers[side].onEvent((e) => {
      if (e.type === 'triggerDown' && phase === 'playing') world.fire(side);
    });
  }

  function newWorld(): DuelWorld {
    const { w, h } = size();
    const made = new DuelWorld({ target, seconds: minutes * 60 }, w, h, onEvent);
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { duelWorld: made });
    return made;
  }

  function onEvent(type: DuelEventType, x: number, y: number, side: Side): void {
    const sound = SOUNDS[type];
    if (sound) audio.play(sound, 4);
    const colour = SIDE_COLOURS[side], all = Math.PI * 2;
    if (type === 'fire') fx.burst(x, y, 8, world.players[side].heading, 1, 60, 0.25, '#ffffff');
    if (type === 'wall') fx.burst(x, y, 5, 0, all, 35, 0.25, colour);
    if (type === 'deflect' || type === 'clash') fx.burst(x, y, 10, 0, all, 60, 0.3, '#ffffff');
    if (type === 'expire') {
      fx.burst(x, y, 26, 0, all, 70, 0.5, colour);
      fx.ring(x, y, 4, 14, 0.4, colour);
    }
    if (type === 'goal') {
      fx.burst(x, y, 70, 0, all, 120, 1, colour);
      fx.ring(x, y, 10, 70, 1, colour);
      fx.shake = 3;
    }
    if (type === 'penalty') fx.ring(x, y, 40, 27, 0.5, '#dcecff');
  }

  const isBot = (side: Side) => side === 1 && opponent === 'computer';
  const isHeld = (side: Side) => isBot(side) || pair.trackers[side].state.status === 'TRACKING';

  function go(next: Phase): void {
    phase = next;
    phaseAge = 0;
    absentFor = 0;
  }

  function startMatch(): void {
    fx = new Effects(loadSettings().reducedMotion);
    world = newWorld();
    bot = new DuelBot(world, 1);
    // Let the keyboard reach the pieces instead of the menu.
    (document.activeElement as HTMLElement | null)?.blur();
    go('waiting');
  }

  // ---- menus ----

  function button(text: string, run: () => void, primary = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    if (primary) b.className = 'primary';
    b.addEventListener('click', run);
    return b;
  }

  function line(text: string): HTMLParagraphElement {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  }

  function options<T extends string | number>(
    title: string, values: readonly T[], label: (v: T) => string, get: () => T, set: (v: T) => void,
  ): HTMLFieldSetElement {
    const box = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = title;
    const buttons = values.map((v) => {
      const b = button(label(v), () => { set(v); refresh(); });
      return { v, b };
    });
    const refresh = () => {
      for (const { v, b } of buttons) b.setAttribute('aria-pressed', String(v === get()));
    };
    refresh();
    const row = document.createElement('div');
    row.className = 'row';
    row.append(...buttons.map(({ b }) => b));
    box.append(legend, row);
    return box;
  }

  function showMenu(id: string, title: string, parts: () => HTMLElement[]): void {
    if (shown === id) return;
    shown = id;
    const h1 = document.createElement('h1');
    h1.textContent = title;
    menu.replaceChildren(h1, ...parts());
    menu.hidden = false;
  }

  const quit = () => button('Quit', () => { location.hash = ''; });

  function describe(r: Result): { title: string; why: string } {
    const [a, b] = world.players;
    const score = `${SIDE_NAMES[0]} ${a.score}, ${SIDE_NAMES[1]} ${b.score}`;
    if (r.winner === null) return { title: 'A draw', why: `${score}, and both faced forward for the same time.` };
    const title = `${SIDE_NAMES[r.winner]} wins`;
    if (r.by !== 'exposure') return { title, why: `${score}.` };
    const won = world.players[r.winner].exposure, lost = world.players[r.winner === 0 ? 1 : 0].exposure;
    return { title, why: `${score}. Tie-break: faced forward for ${won.toFixed(1)} s against ${lost.toFixed(1)} s.` };
  }

  function updateMenu(): void {
    if (phase === 'menu') {
      showMenu('menu', 'Puck Duel', () => [
        line('Fire a puck into the other goal. Let go or lift off and you freeze for 3 seconds.'),
        line('If the scores are level at the end, whoever faced forward for longer wins.'),
        options('Opponent', OPPONENTS, (v) => (v === 'person' ? 'Person' : 'Computer'),
          () => opponent, (v) => { opponent = v; save(`duel.opponent.${kind}`, v); showKeys(); }),
        options('First to', D.match.targets, String, () => target,
          (v) => { target = v; save('duel.target', v); }),
        options('Minutes', D.match.minuteOptions, String, () => minutes,
          (v) => { minutes = v; save('duel.minutes', v); }),
        ...(fingers ? [line(FINGER_HELP)] : []),
        keys,
        button('Start', startMatch, true),
        quit(),
      ]);
    } else if (phase === 'waiting') {
      const missing = SIDES.filter((s) => !isHeld(s)).map((s) => SIDE_NAMES[s]);
      if (missing.length === 0) return;
      const left = kind === 'sim' ? 'Blue presses L. Orange presses P.' : 'Blue plays on the left, Orange on the right.';
      showMenu(`waiting ${missing.join()}`, fingers ? 'Place your fingers' : 'Place your Slidesticks', () => [
        line(`Waiting for ${missing.join(' and ')}. ${left}`), ...settingsButtons((s) => {
          fx.reducedMotion = s.reducedMotion;
        }), quit(),
      ]);
    } else if (phase === 'over' && phaseAge > D.goalPauseS && world.result) {
      const { title, why } = describe(world.result);
      showMenu('over', title, () => [
        line(why), button('Play again', startMatch, true),
        button('Change match', () => go('menu')), quit(),
      ]);
    } else if (shown !== '') {
      shown = '';
      menu.hidden = true;
    }
  }

  const keys = document.createElement('div');
  keys.className = 'keys';
  function showKeys(): void {
    if (kind !== 'sim') return;
    keys.replaceChildren(
      line('Blue: mouse to move, Q and E or the wheel to turn, Space or click to fire, L to lift.'),
      ...(opponent === 'person'
        ? [line('Orange: arrows to move, comma and full stop to turn, Enter to fire, P to lift.')] : []),
    );
  }
  showKeys();

  // ---- loop ----

  function resize(): void {
    const { w, h } = size();
    world.resize(w, h);
    notice.hidden = h >= CONFIG.game.minArenaSideMm && w >= h;
    notice.textContent = w < h ? 'Turn the screen to landscape.' : 'This screen is small for two players.';
  }

  let last = performance.now();
  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(CONFIG.game.maxFrameMs, now - last) / 1000;
    last = now;
    if (phase !== 'menu') input.update(dt);
    input.source.update(now);
    pair.tick(now);
    phaseAge += dt;

    for (const side of SIDES) {
      const { state } = pair.trackers[side];
      world.setInput(side, isBot(side) ? bot.pose : isHeld(side) ? state : null);
    }
    const ready = isHeld(0) && isHeld(1);
    if (phase === 'waiting' && ready) go('countdown');
    if (phase === 'countdown') {
      if (!ready) go('waiting');
      else if (phaseAge >= D.countdownS) go('playing');
    }
    // Before play, the rings simply follow the pieces and the clock waits.
    if (phase === 'waiting' || phase === 'countdown') world.placeAll();
    if (phase === 'playing') {
      if (opponent === 'computer' && bot.update(dt)) world.fire(1);
      world.advance(dt);
      if (world.phase === 'over') go('over');
      // With nobody holding a piece, stop rather than play on alone.
      const anyone = isHeld(0) || (opponent === 'person' && isHeld(1));
      absentFor = anyone ? 0 : absentFor + dt;
      if (phase === 'playing' && absentFor >= D.abandonedS) go('waiting');
    }
    if (phase !== 'waiting') fx.update(dt);
    updateMenu();

    let banner: string | null = null;
    let bannerSide: Side | null = null;
    if (phase === 'countdown') banner = String(Math.ceil(D.countdownS - phaseAge));
    else if (phase === 'playing' && world.phase === 'goal') {
      banner = 'Goal';
      bannerSide = world.lastScorer;
    } else if (phase === 'over' && menu.hidden) {
      banner = world.result?.by === 'goals' ? 'Goal' : 'Time';
      bannerSide = world.result?.winner ?? null;
    }
    const { ctx } = prepareCanvas(canvas);
    drawDuel(ctx, scale, world, fx, {
      clock: now / 1000, banner, bannerSide, menu: phase === 'menu', fingers: fingers !== null, held: [isHeld(0), isHeld(1)],
    });
    if (fingers) for (const s of SIDES) drawFingers(ctx, scale, fingers.trackers[s], SIDE_COLOURS[s]);
    if (stage.dataset.phase !== phase) stage.dataset.phase = phase;
    const score = world.players.map((p) => p.score).join('-');
    if (stage.dataset.score !== score) stage.dataset.score = score;
  };

  const onHide = () => {
    if (document.hidden && (phase === 'playing' || phase === 'countdown')) go('waiting');
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('resize', resize);

  resize();
  if (input.sims) {
    const { w, h } = size();
    input.sims[0].pose = { x: w * 0.2, y: h / 2, heading: 0 };
    input.sims[1].pose = { x: w * 0.8, y: h / 2, heading: Math.PI };
    for (const sim of input.sims) sim.setProfile(slidestick, performance.now());
  }
  loop();

  return () => {
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('resize', resize);
    input.dispose();
  };
}
