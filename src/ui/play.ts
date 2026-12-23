// The website doesn't let pages build code from text, and this does without it.
import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import { CONFIG } from '../config';
import { Art } from '../game/art';
import { audio } from '../game/audio';
import { Flow } from '../game/flow';
import { level1 } from '../game/level1';
import { RocketScene } from '../game/scene';
import { World } from '../game/world';
import { FingerTracker, PieceTracker, slidestick } from '../piece';
import { CARE } from './care';
import { FINGER_HELP } from './fingerGuide';
import { createInput, inputKind, loadScale, saveScale } from './input';
import { Measurer } from './measure';
import { button, pauseButton } from './menuParts';
import { keepPortrait } from './portrait';
import {
  loadBest, loadControls, loadLiftGap, loadSettings, otherControls, saveBest, settingsButtons,
} from './settings';

const G = CONFIG.game;

export function mountPlay(root: HTMLElement): () => void {
  const kind = inputKind();
  root.innerHTML = `
    <div class="play">
      <canvas class="surface" aria-label="Game"></canvas>
      <section class="menu upper" hidden></section>
      <p class="notice" hidden></p>
      <p class="notice keys" hidden>Move with the mouse. Turn with Q and E or the wheel. Fire with Space or a click.</p>
    </div>`;
  const stage = root.querySelector<HTMLElement>('.play')!;
  const canvas = root.querySelector('canvas')!;
  const menu = root.querySelector<HTMLElement>('.menu')!;
  const notice = root.querySelector<HTMLElement>('.notice')!;
  const keys = root.querySelector<HTMLElement>('.keys')!;

  const upright = keepPortrait(stage);
  const profile = slidestick;
  // With a mouse there is no real size to match, so scale to a tablet's arena.
  const fitted = Math.max(
    canvas.clientWidth / G.simulatorArenaMm.width, canvas.clientHeight / G.simulatorArenaMm.height,
  );
  const input = createInput(kind, canvas, profile, fitted);
  let scale = input.simulator?.pxPerMm ?? loadScale(kind, profile).pxPerMm;
  const fingers = kind === 'touch' && loadControls() === 'fingers'
    ? new FingerTracker(CONFIG.piece.fingers, scale, { startHeading: -Math.PI / 2, keepHeading: true }) : null;
  const piece = fingers ? null : new PieceTracker(profile, {
    ...CONFIG.piece.tracker, liftGapMs: loadLiftGap(),
  }, scale);
  const tracker = fingers ?? piece!;
  const measurer = kind === 'touch' && piece ? new Measurer(profile) : null;
  const arena = () => ({ w: canvas.clientWidth / scale, h: canvas.clientHeight / scale });

  let world!: World;
  let flow!: Flow;
  const app = new Application();
  let scene: RocketScene | null = null; // until its pictures have been drawn
  let endAge = 0;
  let ended = false;
  let shown = '';
  let stopped = false; // with the pause button, so holding the piece doesn't start it again
  let placedAgain = false;
  let speed = 0;
  let last = performance.now();
  let lastPose = { x: 0, y: 0 };

  function restart(): void {
    const { w, h } = arena();
    flow = new Flow();
    world = new World(level1, w, h, (type, x, y, angle, size) => {
      scene?.handle(type, x, y, angle, size);
      audio.play(type, size);
    });
    scene?.reset(world);
    endAge = 0;
    ended = false;
    stopped = false;
    placedAgain = true;
    // Handy for tests and for looking at the game from the console.
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { rocketWorld: world });
  }

  input.source.onFrame((f) => { measurer?.handleFrame(f); tracker.handleFrame(f); });
  tracker.onEvent((e) => {
    // The piece may come down anywhere. Do not sweep it across the arena.
    if (e.type === 'acquired') placedAgain = true;
    if (e.type === 'triggerDown' && flow.phase === 'playing') world.pullTrigger();
  });

  // ---- menus ----

  function showMenu(id: string, title: string, lines: string[], buttons: HTMLElement[]): void {
    if (shown === id) return;
    shown = id;
    const h1 = document.createElement('h1');
    h1.textContent = title;
    menu.replaceChildren(h1, ...lines.map((text) => {
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    }), ...buttons);
    menu.hidden = false;
  }

  function setStopped(on: boolean): void {
    if (world.outcome !== 'playing') return;
    stopped = on;
    if (on) flow.pause();
    (document.activeElement as HTMLElement | null)?.blur(); // the keyboard goes back to the rocket
  }
  const pause = pauseButton(() => setStopped(true));
  pause.style.right = `${CONFIG.pause.edgePx}px`;
  stage.append(pause);

  function hideMenu(): void {
    if (shown === '') return;
    shown = '';
    menu.hidden = true;
  }

  const quit = () => button('Quit', () => { location.hash = ''; });
  const settings = () => settingsButtons((s) => { if (scene) scene.calm = s.reducedMotion; });

  function updateMenu(): void {
    if (world.outcome !== 'playing') {
      if (endAge < (world.outcome === 'won' ? G.flow.wonDelayS : G.flow.endDelayS) || shown === world.outcome) return;
      const again = button('Play again', restart, true);
      if (world.outcome === 'lost') {
        const reached = level1.waves[world.wave]?.name ?? '';
        showMenu('lost', 'Rocket destroyed', [
          `You reached ${reached === 'Mining station' ? 'the mining station' : reached.toLowerCase()}.`,
          `Score ${world.score.toLocaleString('en')}`,
        ], [again, quit()]);
        return;
      }
      const best = loadBest();
      if (!ended && world.score > best) saveBest(world.score);
      ended = true;
      const mins = Math.floor(world.time / 60), secs = Math.floor(world.time % 60);
      showMenu('won', 'Station destroyed', [
        `Score ${world.score.toLocaleString('en')}`,
        world.score > best ? 'A new best score' : `Best score ${best.toLocaleString('en')}`,
        `Time ${mins}:${String(secs).padStart(2, '0')}`,
        `Accuracy ${Math.round(world.accuracy * 100)}%`,
      ], [again, quit()]);
    } else if (stopped) {
      showMenu('stopped', 'Paused', [], [
        button('Resume', () => setStopped(false), true), button('Start again', restart), ...settings(), quit(),
      ]);
    } else if (scene && (flow.phase === 'placing' || flow.phase === 'paused')) {
      if (shown === 'paused') return;
      const help = kind === 'sim' ? 'Press L to put it back and carry on.'
        : fingers ? `${FINGER_HELP} Lift your hand to pause, or to get a better angle.`
          : 'Put it anywhere on the screen to carry on.';
      showMenu('paused', fingers ? 'Place your fingers' : 'Place your Slidestick', [help, ...(measurer ? [CARE] : [])], [...(kind === 'touch' ? [otherControls()] : []), ...settings(), quit()]);
    } else hideMenu();
  }

  // ---- loop ----

  function resize(): void {
    upright.fit();
    const { w, h } = arena();
    world.resize(w, h);
    if (scene) {
      app.renderer.resize(canvas.clientWidth, canvas.clientHeight);
      scene.resize(w, h);
    }
    pause.style.top = `${Math.max(CONFIG.pause.edgePx, 9 * scale - CONFIG.pause.sizePx / 2)}px`; // level with the score
    notice.hidden = Math.min(w, h) >= G.minArenaSideMm;
    notice.textContent = 'This screen is small for the rocket. A tablet works better.';
  }

  let usual = 1000 / 60, checked = 0, simpler = 0;
  /** Less detail, a step at a time, until the screen keeps up. */
  function simplify(now: number, ms: number): void {
    usual += (Math.min(100, ms) - usual) * 0.03;
    if (now - checked < 2000 || simpler >= 3 || usual < G.show.slowFrameMs) return;
    checked = now;
    scene!.detail = 1 - ++simpler * 0.22;
    app.renderer.resolution = Math.max(1, app.renderer.resolution * 0.78);
    resize();
  }

  /** The screen turned out to be another size, so everything is drawn again to match. */
  function rescale(size: number, now: number): void {
    saveScale(kind, profile, size);
    scale = size;
    piece!.setPxPerMm(size);
    if (world.time === 0) restart();
    resize();
    void build();
    // A piece held perfectly still sends nothing new, so show it again here.
    tracker.handleFrame({ t: now, kind: 'move', touches: [...measurer!.down], changed: [] });
  }

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(G.maxFrameMs, now - last) / 1000;
    if (scene) simplify(now, now - last);
    last = now;
    input.source.update(now);
    tracker.tick(now);
    const size = measurer?.update(now, scale, () => tracker.state.status === 'TRACKING');
    if (size) rescale(size, now);
    const { state } = tracker;
    const alive = world.outcome === 'playing';
    if (upright.sideways()) flow.pause();
    else if (alive && scene && !stopped) flow.update(dt, state.status); // nothing starts before it can be seen

    const pose = { x: state.x, y: state.y, heading: state.heading };
    if (state.status === 'ABSENT') Object.assign(pose, world.start);
    if (placedAgain || flow.timeScale === 0) {
      world.teleport(pose);
      lastPose = pose;
      placedAgain = false;
    }
    const moved = Math.hypot(pose.x - lastPose.x, pose.y - lastPose.y) / Math.max(dt, 0.001);
    speed += (moved - speed) * Math.min(1, dt * 10);
    lastPose = pose;

    const gameDt = dt * (alive ? flow.timeScale : 1);
    world.advance(gameDt, pose);
    if (!alive) endAge += dt;
    updateMenu();
    pause.hidden = !menu.hidden || !alive;
    keys.hidden = kind !== 'sim' || flow.phase !== 'countdown';

    scene?.update(gameDt, dt, world, { pose, speed, clock: now / 1000, phase: flow.phase, progress: flow.progress, fingers });
    // Read by the smoke test.
    const phase = alive ? flow.phase : world.outcome;
    if (stage.dataset.phase !== phase) stage.dataset.phase = phase;
    const score = String(world.score);
    if (stage.dataset.score !== score) stage.dataset.score = score;
  };

  const onHide = () => { if (document.hidden) flow.pause(); };
  document.addEventListener('visibilitychange', onHide);
  const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape' && !e.repeat) setStopped(!stopped); };
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', resize);

  restart();
  resize();
  if (input.simulator) {
    input.simulator.pose = { ...world.start };
    input.simulator.setProfile(profile, performance.now());
  }
  loop();

  let gone = false;
  let ready = false;
  async function draw(): Promise<void> {
    await app.init({
      canvas, preference: 'webgl', // the lens is only written for WebGL
      width: canvas.clientWidth, height: canvas.clientHeight, antialias: true, autoStart: false, sharedTicker: false,
      resolution: Math.min(G.show.maxPixelRatio, devicePixelRatio || 1), background: '#060914', powerPreference: 'high-performance',
    });
    app.ticker.stop();
    // Pixi listens to touches by default, which would get in the way of telling the pieces apart.
    app.renderer.events.setTargetElement(null as unknown as HTMLElement);
    ready = true;
    if (gone) app.destroy();
    else await build();
  }
  async function build(): Promise<void> {
    if (!ready) return; // it will be built at the right size once there is something to draw on
    const size = scale, art = await Art.load(size * app.renderer.resolution);
    if (gone || size !== scale) { art.destroy(); return; }
    scene?.destroy();
    scene = new RocketScene(app, art, scale);
    scene.calm = loadSettings().reducedMotion;
    scene.reset(world);
    checked = performance.now() + 2000; // the first few pictures are always slow
    resize();
  }
  draw().catch((e: unknown) => {
    console.error(e);
    notice.hidden = false;
    notice.textContent = 'Rocket Blaster needs WebGL, which this browser has turned off.';
  });

  return () => {
    gone = true;
    cancelAnimationFrame(raf);
    scene?.destroy();
    scene = null;
    if (ready) app.destroy();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', resize);
    upright.dispose();
    input.dispose();
  };
}
