// The website doesn't let pages build code from text, and this does without it.
import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import { CONFIG } from '../config';
import { DuelArt, picture } from '../duel/art';
import { DuelBot } from '../duel/bot';
import { SIDE_NAMES } from '../duel/look';
import { DuelScene } from '../duel/scene';
import { DuelWorld, forward, type DuelEventType, type Result, type Side } from '../duel/world';
import { audio } from '../game/audio';
import type { GameEventType } from '../game/world';
import { FingerPairTracker, PairTracker, slidestick } from '../piece';
import { CARE } from './care';
import { createDuelInput } from './duelInput';
import { FINGER_HELP } from './fingerGuide';
import { inputKind, loadScale, saveScale } from './input';
import { Measurer } from './measure';
import { keepPortrait } from './portrait';
import { button, choice, line, options, pauseButton } from './menuParts';
import { loadControls, loadLiftGap, loadSettings, otherControls, settingsButtons } from './settings';
import { save } from './storage';

const D = CONFIG.duel;
const SIDES = [0, 1] as const;

type Phase = 'menu' | 'waiting' | 'countdown' | 'playing' | 'paused' | 'over';
type Opponent = 'person' | 'computer';

const SOUNDS: Partial<Record<DuelEventType, GameEventType>> = {
  fire: 'fire', wall: 'hit', deflect: 'blocked', clash: 'shotDestroyed', expire: 'kill',
  goal: 'bossPhase', penalty: 'damage', unlock: 'shield', over: 'won', refused: 'warning',
};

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

  const upright = keepPortrait(stage);
  const OPPONENTS: readonly Opponent[] = ['person', 'computer'];
  let target = choice('duel.target', D.match.targets, D.match.target);
  let minutes = choice('duel.minutes', D.match.minuteOptions, D.match.minutes);
  // On a computer you are probably alone, so start against the machine.
  let opponent = choice<Opponent>(`duel.opponent.${kind}`, OPPONENTS, kind === 'sim' ? 'computer' : 'person');

  const arenaMm = CONFIG.game.simulatorArenaMm;
  let scale = kind === 'sim'
    ? Math.max(canvas.clientWidth / arenaMm.width, canvas.clientHeight / arenaMm.height)
    : loadScale(kind, slidestick).pxPerMm;
  const size = () => ({ w: canvas.clientWidth / scale, h: canvas.clientHeight / scale });

  const input = createDuelInput(kind, canvas, scale, () => opponent === 'person');
  const fingers = kind === 'touch' && loadControls() === 'fingers' ? new FingerPairTracker(
    CONFIG.piece.fingers, CONFIG.piece.fingerCrossMm, scale, () => canvas.clientHeight,
    [forward(0), forward(1)],
  ) : null;
  const pieces = fingers ? null : new PairTracker(slidestick, {
    ...CONFIG.piece.tracker, liftGapMs: loadLiftGap(),
  }, CONFIG.piece.pair, scale, () => canvas.clientHeight);
  const pair = fingers ?? pieces!;
  const measurer = kind === 'touch' && pieces ? new Measurer(slidestick, (all) => {
    const low = (p: { y: number }) => p.y > canvas.clientHeight / 2;
    return [all.filter(low), all.filter((p) => !low(p))]; // Blue's end, then Orange's
  }) : null;
  input.source.onFrame((f) => { measurer?.handleFrame(f); pair.handleFrame(f); });

  const app = new Application();
  let phase: Phase = 'menu';
  let scene: DuelScene | null = null; // until its pictures have been drawn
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
    scene?.event(type, x, y, side, world);
  }

  const isBot = (side: Side) => side === 1 && opponent === 'computer';
  const isHeld = (side: Side) => isBot(side) || pair.trackers[side].state.status === 'TRACKING';

  function go(next: Phase): void {
    phase = next;
    phaseAge = 0;
    absentFor = 0;
  }

  function startMatch(): void {
    world = newWorld();
    scene?.reset();
    bot = new DuelBot(world, 1);
    // Let the keyboard reach the pieces instead of the menu.
    (document.activeElement as HTMLElement | null)?.blur();
    go('waiting');
  }

  // ---- menus ----

  function showMenu(id: string, title: string | HTMLElement, parts: () => HTMLElement[], above?: HTMLElement): void {
    if (shown === id) return;
    shown = id;
    const h1 = document.createElement('h1');
    h1.append(title);
    menu.replaceChildren(...(above ? [above] : []), h1, ...parts());
    menu.hidden = false;
  }

  function togglePause(): void {
    if (phase === 'paused') go('waiting'); // and straight on to the countdown if both pieces are there
    else if (phase !== 'menu' && phase !== 'over') go('paused');
    (document.activeElement as HTMLElement | null)?.blur();
  }
  const pause = pauseButton(togglePause);
  stage.append(pause);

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
      showMenu('menu', picture('logo', 'Puck Duel'), () => [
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
    } else if (phase === 'paused') {
      showMenu('paused', 'Paused', () => [
        button('Resume', togglePause, true), button('Change match', () => go('menu')),
        ...settingsButtons((s) => { if (scene) scene.calm = s.reducedMotion; }), quit(),
      ]);
    } else if (phase === 'waiting') {
      const missing = SIDES.filter((s) => !isHeld(s)).map((s) => SIDE_NAMES[s]);
      if (missing.length === 0) return;
      const left = kind === 'sim' ? 'Blue presses L. Orange presses P.' : 'Blue plays at the bottom, Orange at the top.';
      showMenu(`waiting ${missing.join()}`, fingers ? 'Place your fingers' : 'Place your Slidesticks', () => [
        line(`Waiting for ${missing.join(' and ')}. ${left}`), ...(measurer ? [line(CARE)] : []), ...(kind === 'touch' ? [otherControls()] : []), ...settingsButtons((s) => {
          if (scene) scene.calm = s.reducedMotion;
        }), quit(),
      ]);
    } else if (phase === 'over' && phaseAge > D.goalPauseS && world.result) {
      if (shown === 'over') return;
      const { title, why } = describe(world.result), { winner } = world.result;
      const badge = winner === null ? undefined : picture(winner === 0 ? 'badge-blue' : 'badge-orange', '');
      if (badge) badge.className = 'badge';
      showMenu('over', title, () => [
        line(why), button('Play again', startMatch, true),
        button('Change match', () => go('menu')), quit(),
      ], badge);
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
    upright.fit();
    const { w, h } = size();
    world.resize(w, h);
    // It has to fit beside the clock, which is smaller on a smaller table.
    const { sizePx, minPx, edgePx } = CONFIG.pause, side = kind === 'touch' ? sizePx : Math.max(minPx, Math.min(sizePx, w * scale * CONFIG.pause.ofTable));
    pause.style.width = pause.style.height = `${side}px`;
    pause.style.left = `${(edgePx * side) / sizePx}px`;
    if (scene) {
      app.renderer.resize(canvas.clientWidth, canvas.clientHeight);
      scene.resize(w, h);
    }
    notice.hidden = Math.min(w, h) >= CONFIG.game.minArenaSideMm;
    notice.textContent = 'This screen is small for two players.';
  }

  /** The screen turned out to be another size, so everything is drawn again to match. */
  function rescale(size: number, now: number): void {
    saveScale(kind, slidestick, size);
    scale = size;
    pieces!.setPxPerMm(size);
    resize();
    void build();
    // A piece held perfectly still sends nothing new, so show it again here.
    pair.handleFrame({ t: now, kind: 'move', touches: [...measurer!.down], changed: [] });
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
    const found = measurer?.update(now, scale, (side) => pair.trackers[side as Side].state.status === 'TRACKING');
    if (found) rescale(found, now);
    phaseAge += dt;

    for (const side of SIDES) {
      const { state } = pair.trackers[side];
      world.setInput(side, isBot(side) ? bot.pose : isHeld(side) ? state : null);
    }
    const ready = isHeld(0) && isHeld(1) && !upright.sideways();
    if (upright.sideways() && phase === 'playing') go('waiting');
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
    updateMenu();
    pause.hidden = !menu.hidden || phase === 'over';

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
    scene?.update(dt, world, {
      banner, bannerSide, menu: phase === 'menu', live: phase === 'playing', fingers: fingers?.trackers ?? null, held: [isHeld(0), isHeld(1)],
    });
    if (stage.dataset.phase !== phase) stage.dataset.phase = phase;
    const score = world.players.map((p) => p.score).join('-');
    if (stage.dataset.score !== score) stage.dataset.score = score;
  };

  const onHide = () => {
    if (document.hidden && (phase === 'playing' || phase === 'countdown')) go('waiting');
  };
  document.addEventListener('visibilitychange', onHide);
  const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape' && !e.repeat) togglePause(); };
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', resize);

  resize();
  if (input.sims) {
    const { w, h } = size();
    input.sims[0].pose = { x: w / 2, y: h * 0.8, heading: forward(0) };
    input.sims[1].pose = { x: w / 2, y: h * 0.2, heading: forward(1) };
    for (const sim of input.sims) sim.setProfile(slidestick, performance.now());
  }
  loop();

  let gone = false;
  let drawable = false;
  async function draw(): Promise<void> {
    await app.init({
      canvas, preference: 'webgl', // the lens is only written for WebGL
      width: canvas.clientWidth, height: canvas.clientHeight, antialias: true, autoStart: false, sharedTicker: false,
      resolution: Math.min(CONFIG.clash.maxPixelRatio, devicePixelRatio || 1), background: '#081019', powerPreference: 'high-performance',
    });
    app.ticker.stop();
    // Pixi listens to touches by default, which would get in the way of telling the pieces apart.
    app.renderer.events.setTargetElement(null as unknown as HTMLElement);
    drawable = true;
    if (gone) app.destroy();
    else await build();
  }
  async function build(): Promise<void> {
    if (!drawable) return; // it will be built at the right size once there is something to draw on
    const size = scale, art = await DuelArt.load(size * app.renderer.resolution);
    if (gone || size !== scale) { art.destroy(); return; }
    scene?.destroy();
    scene = new DuelScene(app, art, scale);
    scene.calm = loadSettings().reducedMotion;
    resize();
    stage.dataset.drawn = '';
  }
  draw().catch((e: unknown) => {
    console.error(e);
    notice.hidden = false;
    notice.textContent = 'The table can’t be drawn in this browser. Puck Duel needs WebGL.';
  });

  return () => {
    gone = true;
    cancelAnimationFrame(raf);
    scene?.destroy();
    scene = null;
    if (drawable) app.destroy();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', resize);
    upright.dispose();
    input.dispose();
  };
}
