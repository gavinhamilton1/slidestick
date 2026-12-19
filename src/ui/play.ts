import { CONFIG } from '../config';
import { audio } from '../game/audio';
import { Effects } from '../game/effects';
import { Flow } from '../game/flow';
import { level1 } from '../game/level1';
import { drawGame } from '../game/render';
import { World } from '../game/world';
import { FingerTracker, PieceTracker, v4 } from '../piece';
import { drawFingers, FINGER_HELP } from './fingerGuide';
import { createInput, inputKind, loadScale } from './input';
import { prepareCanvas } from './labDraw';
import {
  loadBest, loadControls, loadGameProfile, loadLiftGap, loadSettings, saveBest, settingsButtons,
} from './settings';

const G = CONFIG.game;

export function mountPlay(root: HTMLElement): () => void {
  const kind = inputKind();
  root.innerHTML = `
    <div class="play">
      <canvas class="surface" aria-label="Game"></canvas>
      <section class="menu" hidden></section>
      <p class="notice" hidden></p>
    </div>`;
  const stage = root.querySelector<HTMLElement>('.play')!;
  const canvas = root.querySelector('canvas')!;
  const menu = root.querySelector<HTMLElement>('.menu')!;
  const notice = root.querySelector<HTMLElement>('.notice')!;

  const profile = kind === 'sim' ? v4 : loadGameProfile();
  // With a mouse there is no real size to match, so scale to a tablet's arena.
  const fitted = Math.max(
    canvas.clientWidth / G.simulatorArenaMm.width, canvas.clientHeight / G.simulatorArenaMm.height,
  );
  const input = createInput(kind, canvas, profile, fitted);
  const scale = input.simulator?.pxPerMm ?? loadScale(kind, profile).pxPerMm;
  const fingers = loadControls(kind) === 'fingers'
    ? new FingerTracker(CONFIG.piece.fingers, scale, { startHeading: 0, keepHeading: true }) : null;
  const tracker = fingers ?? new PieceTracker(profile, {
    ...CONFIG.piece.tracker, liftGapMs: loadLiftGap(CONFIG.piece.tracker.liftGapMs),
  }, scale);
  const arena = () => ({ w: canvas.clientWidth / scale, h: canvas.clientHeight / scale });

  let world!: World;
  let flow!: Flow;
  let fx!: Effects;
  let bannerAge = Infinity;
  let endAge = 0;
  let ended = false;
  let shown = '';
  let placedAgain = false;
  let speed = 0;
  let last = performance.now();
  let lastPose = { x: 0, y: 0 };

  function restart(): void {
    const { w, h } = arena();
    fx = new Effects(loadSettings().reducedMotion);
    flow = new Flow();
    world = new World(level1, w, h, (type, x, y, angle, size) => {
      fx.handle(type, x, y, angle, size);
      audio.play(type, size);
      if (type === 'wave') bannerAge = 0;
    });
    bannerAge = Infinity;
    endAge = 0;
    ended = false;
    placedAgain = true;
    // Handy for tests and for looking at the game from the console.
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { rocketWorld: world });
  }

  input.source.onFrame((f) => tracker.handleFrame(f));
  tracker.onEvent((e) => {
    // The piece may come down anywhere. Do not sweep it across the arena.
    if (e.type === 'acquired') placedAgain = true;
    if (e.type === 'triggerDown' && flow.phase === 'playing') world.pullTrigger();
  });

  // ---- menus ----

  function button(text: string, run: () => void, primary = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    if (primary) b.className = 'primary';
    b.addEventListener('click', run);
    return b;
  }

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
    // Keep clear of the piece, which may still be on the glass.
    menu.classList.toggle('left', tracker.state.x > arena().w / 2);
    menu.hidden = false;
  }

  function hideMenu(): void {
    if (shown === '') return;
    shown = '';
    menu.hidden = true;
  }

  const quit = () => button('Quit', () => { location.hash = ''; });
  const settings = () => settingsButtons((s) => { fx.reducedMotion = s.reducedMotion; });

  function updateMenu(): void {
    if (world.outcome !== 'playing') {
      if (endAge < G.flow.endDelayS || shown === world.outcome) return;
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
    } else if (flow.phase === 'placing' || flow.phase === 'paused') {
      if (shown === 'paused') return;
      const help = kind === 'sim' ? 'Press L to put it back and carry on.'
        : fingers ? `${FINGER_HELP} Lift your hand to pause, or to get a better angle.`
          : 'Put it anywhere on the screen to carry on.';
      showMenu('paused', fingers ? 'Place your fingers' : 'Place your Slidestick', [help], [...settings(), quit()]);
    } else hideMenu();
  }

  // ---- loop ----

  function resize(): void {
    const { w, h } = arena();
    world.resize(w, h);
    notice.hidden = Math.min(w, h) >= G.minArenaSideMm;
    notice.textContent = canvas.clientWidth < canvas.clientHeight
      ? 'Turn the screen to landscape for more room.'
      : 'This screen is small for the rocket. A tablet works better.';
  }

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(G.maxFrameMs, now - last) / 1000;
    last = now;
    input.source.update(now);
    tracker.tick(now);
    const { state } = tracker;
    const alive = world.outcome === 'playing';
    if (alive) flow.update(dt, state.status);

    const pose = { x: state.x, y: state.y, heading: state.heading };
    if (state.status === 'ABSENT') Object.assign(pose, { x: world.width / 2, y: world.height / 2 });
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
    fx.update(gameDt);
    bannerAge += gameDt;
    if (!alive) endAge += dt;
    updateMenu();

    const { ctx } = prepareCanvas(canvas);
    drawGame(ctx, scale, world, fx, {
      pose, speed, bannerAge, clock: now / 1000, phase: flow.phase, progress: flow.progress,
    });
    if (fingers) drawFingers(ctx, scale, fingers, '#5fd4ff');
    // Read by the smoke test, and lets CSS hide the cursor during play.
    const phase = alive ? flow.phase : world.outcome;
    if (stage.dataset.phase !== phase) stage.dataset.phase = phase;
    const score = String(world.score);
    if (stage.dataset.score !== score) stage.dataset.score = score;
  };

  const onHide = () => { if (document.hidden) flow.pause(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('resize', resize);

  restart();
  resize();
  if (input.simulator) {
    input.simulator.moveTo(arena().w / 2, arena().h / 2);
    input.simulator.setProfile(profile, performance.now());
  }
  loop();

  return () => {
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('resize', resize);
    input.dispose();
  };
}
