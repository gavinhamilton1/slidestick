import { slidestick, TouchSource } from '../piece';
import '../ui/style.css';
import '../ui/catalogue.css';
import { inputKind, loadScale } from '../ui/input';
import { button, choice, line, options, pauseButton } from '../ui/menuParts';
import { saveForOffline } from '../ui/pwa';
import { loadSettings, settingsButtons } from '../ui/settings';
import { save } from '../ui/storage';
import { makeCity } from './city';
import { DRIVE } from './config';
import { ControlsView } from './controls';
import './drive.css';
import { layoutFor } from './layout';
import { delivery, Mission, startOf } from './mission';
import { Driver, DriveReader, type Driving, type Gear } from './reader';
import { DriveScene } from './scene';
import { DriveSound } from './sound';
import { DriveWorld } from './world';

const S = DRIVE.screen, P = DRIVE.piece;
type Phase = 'start' | 'on' | 'paused' | 'done';
const HANDS = ['fingers', 'printed'] as const;
const MPH = 2.237;
const GEAR_KEYS: Readonly<Record<string, Gear>> = { arrowup: 1, w: 1, f: 1, n: 0, arrowdown: -1, s: -1, r: -1 };

async function start(root: HTMLElement): Promise<void> {
  root.innerHTML = `
    <div class="drive" data-phase="start">
      <div class="view"></div>
      <div class="hud">
        <div class="job"><svg viewBox="-12 -12 24 24" hidden aria-hidden="true"><path d="M0 -11L9 9L0 4L-9 9Z" fill="#ffe14a" stroke="#1a1433" stroke-width="1.5"/></svg><span role="status"></span></div>
        <div class="speed"><b>0</b> <small>mph</small><i></i><div class="hurt" role="meter" aria-label="Damage" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">Damage<i></i></div></div>
      </div>
      <div class="surface" aria-label="Street Shift"></div>
      <section class="menu center"></section>
    </div>`;
  const $ = <T extends Element = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const stage = $('.drive'), surface = $('.surface'), menu = $('.menu'), hud = $('.hud'), view = $('.view');
  const arrow = $<SVGElement>('.job svg'), tip = $('.job span'), speed = $('.speed'), mph = $('.speed b'), hurt = $('.hurt');
  const debug = new URLSearchParams(location.search).has('debug');
  const kind = inputKind(), scale = loadScale(kind, slidestick);
  const toGames = () => { location.href = '../'; };
  await document.fonts.load('italic 800 40px "Barlow Condensed"').catch(() => {});

  const city = makeCity(), world = new DriveWorld(city, startOf(city)), scene = new DriveScene(world), controls = new ControlsView(), driver = new Driver();
  view.append(scene.renderer.domElement);
  hud.before(controls.el);

  let phase: Phase = 'start', hands = choice('drive.hands', HANDS, 'fingers');
  let reader: DriveReader | null = null, mission: Mission | null = null, sound: DriveSound | null = null;
  let now: Driving = { holding: false, steer: 0, gear: 0, handbrake: 0 };
  const done = { drive: false, brake: false };
  const printed = () => kind === 'touch' && hands === 'printed';
  const go = (p: Phase) => { phase = p; stage.dataset.phase = p; menu.hidden = p === 'on'; };
  const heading = (text: string) => Object.assign(document.createElement('h1'), { textContent: text });
  const letGo = () => { driver.keys.clear(); reader?.letGo(performance.now()); };

  function resize(): void {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const l = layoutFor(w, h, printed() ? scale.pxPerMm : null), gear = reader?.gear ?? 0;
    letGo();
    reader = new DriveReader(l.places, l.pxPerMm, !printed());
    reader.setGear(gear);
    controls.place(l, w, h, printed());
    scene.resize(l.view.w, l.view.h);
    hud.style.height = `${l.view.h}px`;
    stage.toggleAttribute('data-printed', printed());
    stage.toggleAttribute('data-over', l.over);
    stage.style.setProperty('--room', `${l.view.h}px`);
    if (debug) Object.assign(window, { drive: { world, scene, reader, layout: l, driver, get now() { return now; }, get mission() { return mission; } } });
  }
  new ResizeObserver(resize).observe(stage);

  // ---- the menus ----

  function applySettings(): void {
    const s = loadSettings();
    if (sound) sound.muted = s.muted;
    scene.still = s.reducedMotion;
  }

  /** Browsers only allow sound after a tap, so this is called from one. */
  function begin(job: ReturnType<typeof delivery> | null): void {
    try { sound ??= new DriveSound(); } catch (e) { console.error(e); } // it plays without
    applySettings();
    letGo();
    mission = job && new Mission(job);
    world.put(job?.start ?? startOf(city));
    reader!.setGear(0); // so that it waits for them
    scene.goal(job?.goal ?? null);
    scene.clear();
    scene.repair();
    scene.jump();
    carryOn();
  }
  function carryOn(): void { sound?.resume(); go('on'); }

  function games(): HTMLElement[] {
    return [button('Special delivery', () => begin(delivery(city)), true), button('Free drive', () => begin(null))];
  }

  function handsChoice(): HTMLElement[] {
    const how = line('');
    const check = () => {
      resize();
      if (kind === 'sim') how.textContent = 'Steer with the left and right arrows. Up is forward, down is reverse, N is neutral and Space is the handbrake. You can drag the wheel and sliders with the mouse as well.';
      else if (!printed()) how.textContent = 'One hand steers, and the other works the gears and the handbrake.';
      else if (stage.clientWidth < P.needsMm * scale.pxPerMm || stage.clientHeight < stage.clientWidth) how.textContent = 'The printed wheel needs a tablet of about 10.5 inches or more, held upright.';
      else {
        const more = Object.assign(document.createElement('a'), { href: '../../safety/', textContent: 'Safety notes' });
        how.replaceChildren('Line it up with the outline at the bottom, push both clamps in and tighten the screws. It can scratch your screen, so fit a screen protector first. ', more);
      }
    };
    check();
    return [...(kind === 'touch' ? [options('Play with', HANDS, (h) => (h === 'printed' ? 'Printed wheel' : 'Fingers'), () => hands, (h) => { hands = h; save('drive.hands', h); check(); })] : []), how];
  }

  function setPaused(on: boolean): void {
    if (on ? phase !== 'on' : phase !== 'paused') return;
    letGo();
    if (!on) { carryOn(); return; }
    sound?.pause();
    go('paused');
    const row = document.createElement('div');
    row.className = 'row';
    row.append(...settingsButtons(applySettings));
    menu.replaceChildren(heading('Paused'), button('Carry on', () => setPaused(false), true), button('Start again', () => begin(mission?.job ?? null)), ...handsChoice(), row, button('Change game', title), button('Quit', toGames));
  }
  stage.append(pauseButton(() => setPaused(true)));

  function title(): void {
    go('start');
    menu.replaceChildren(heading('Street Shift'), line('Put it in F and the car sets off by itself. N lets it roll to a stop and R goes backwards. Pull the handbrake to slide round corners and to stop.'), ...handsChoice(), ...games(), button('Quit', toGames));
  }

  function finished(m: Mission): void {
    letGo();
    sound?.chime();
    sound?.update(0, 0, 0);
    go('done');
    menu.replaceChildren(heading(m.job.done), line('Nice driving. That is the only job so far, so have a look round the city or do it again.'), button('Free drive', () => { mission = null; scene.goal(null); reader?.setGear(0); carryOn(); }, true), button('Do it again', () => begin(m.job)), button('Quit', toGames));
  }

  function brokenDown(): void {
    letGo();
    sound?.update(0, 0, 0, 1);
    go('done');
    const fix = () => { world.repair(); scene.repair(); reader?.setGear(0); carryOn(); }, m = mission;
    menu.replaceChildren(heading('Broken down!'), line(m ? 'The car took too many knocks, so the parcel is going nowhere.' : 'The car took too many knocks. The handbrake slows you down before a corner.'),
      ...(m ? [button('Try again', () => begin(m.job), true)] : [button('Fix the car', fix, true), button('Start again', () => begin(null))]), button('Change game', title), button('Quit', toGames));
  }

  // ---- touches, the mouse and the keyboard ----

  const playing = () => phase === 'on';
  new TouchSource(surface).onFrame((f) => { if (playing()) reader?.handleFrame(f); });
  if (kind === 'sim') {
    let id = 0, down = false;
    const send = (e: PointerEvent) => {
      const box = surface.getBoundingClientRect();
      reader?.handleFrame({ t: e.timeStamp, kind: down ? 'move' : 'end', touches: down ? [{ id, x: e.clientX - box.left, y: e.clientY - box.top }] : [], changed: [id] });
    };
    surface.addEventListener('pointerdown', (e) => { if (!playing()) return; id++; down = true; surface.setPointerCapture(e.pointerId); send(e); });
    surface.addEventListener('pointermove', (e) => { if (down && playing()) send(e); });
    for (const type of ['pointerup', 'pointercancel'] as const) surface.addEventListener(type, (e) => { down = false; send(e); });
  }
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!e.repeat) setPaused(phase === 'on'); return; }
    if (!playing() || e.metaKey || e.ctrlKey) return;
    if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
    const k = e.key.toLowerCase(), gear = GEAR_KEYS[k];
    if (gear !== undefined) reader?.setGear(gear);
    else driver.keys.add(k);
  });
  addEventListener('keyup', (e) => driver.keys.delete(e.key.toLowerCase()));
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  // ---- every frame ----

  world.onCrash = (hard, at) => { scene.shake(hard); scene.dent(hard, at); sound?.crash(hard); };
  const show = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };

  /** One thing at a time to try, until they have tried them all, and then the job. */
  function tipNow(): string {
    const v = Math.abs(world.speed);
    if (v > 5) done.drive = true;
    if (now.handbrake > 0.5 && v > 2) done.brake = true;
    if (world.broken) return 'It has broken down';
    if (world.stuck > DRIVE.car.stuckS) return kind === 'sim' ? 'Stuck? Press down for reverse' : 'Stuck? Pull the gears down to R';
    if (now.gear === -1 && v > 1) return 'Reversing';
    const far = mission ? mission.distance(world) : Infinity;
    // In time to stop well inside the ring, if they are heading for it, with some room for being slow
    const stopM = v ** 2 / (2 * DRIVE.car.handbrake.slow), ahead = mission ? Math.cos(mission.bearing(world)) > 0.8 : false;
    if (far < Math.max(DRIVE.mission.ringM, ahead ? DRIVE.mission.ringM / 2 + stopM : 0)) return 'Handbrake on to stop';
    if (now.gear === 0 && v < 1) return kind === 'sim' ? 'Press up to set off' : 'Push the gears up to F to set off';
    if (mission) return `${mission.job.name} · ${Math.round(far)} m`;
    if (done.drive && !done.brake) return 'Pull the handbrake in a corner to slide';
    return '';
  }

  let last = performance.now(), owed = 0;
  const loop = () => {
    requestAnimationFrame(loop);
    if (!reader) return;
    const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    now = driver.update(reader, t, dt);
    if (playing()) {
      owed = Math.min(owed + dt, S.stepS * S.mostSteps);
      while (owed >= S.stepS) { world.step(S.stepS, now); mission?.update(world, S.stepS); owed -= S.stepS; }
      sound?.update(world.revs(now.gear), world.throttle, world.skidding ? Math.min(1, 0.35 + Math.abs(world.slide) / 9) : 0, world.damage);
      show(tip, tipNow());
      show(mph, String(Math.round(Math.abs(world.speed) * MPH)));
      speed.style.setProperty('--revs', `${Math.round(Math.min(1, world.revs(now.gear)) * 100)}%`);
      const worn = String(Math.round(world.damage * 100));
      if (hurt.ariaValueNow !== worn) { hurt.ariaValueNow = worn; hurt.style.setProperty('--hurt', `${worn}%`); }
      arrow.toggleAttribute('hidden', !mission || mission.done);
      if (mission) arrow.style.transform = `rotate(${mission.bearing(world).toFixed(2)}rad)`;
      if (mission?.done) finished(mission);
      else if (world.brokenS > DRIVE.car.damage.stopS) brokenDown();
    }
    controls.draw(reader, now);
    scene.draw(now, playing() ? dt : 0, t / 1000);
  };

  title();
  applySettings();
  loop();
  stage.toggleAttribute('data-drawn', true);
}

saveForOffline('../../');
const root = document.querySelector<HTMLElement>('#app')!;
start(root).catch((e: unknown) => {
  console.error(e);
  root.innerHTML = '<div class="drive"><section class="menu center"><p>Street Shift could not start. It needs a browser with WebGL.</p><a class="button" href="../">Back to the games</a></section></div>';
});
