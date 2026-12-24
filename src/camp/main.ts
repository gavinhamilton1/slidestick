import { slidestick, TouchSource, type TouchFrame } from '../piece';
import '../ui/style.css';
import '../ui/catalogue.css';
import { inputKind, loadScale } from '../ui/input';
import { button, choice, line, options, pauseButton } from '../ui/menuParts';
import { saveForOffline } from '../ui/pwa';
import { loadSettings, settingsButtons } from '../ui/settings';
import { isNonNegative, load, save } from '../ui/storage';
import './camp.css';
import { CAMP } from './config';
import { RockerReader, SwipeReader, type Orders } from './reader';
import { CampScene } from './scene';
import { CampSound } from './sound';
import { CampWorld } from './world';

const P = CAMP.piece, S = CAMP.screen, R = CAMP.runner;
type Phase = 'start' | 'on' | 'paused' | 'done';
const HANDS = ['fingers', 'printed'] as const;
const metres = (m: number) => `${Math.floor(m).toLocaleString('en')} m`;

async function start(root: HTMLElement): Promise<void> {
  root.innerHTML = `
    <div class="camp" data-phase="start">
      <div class="view"></div>
      <svg class="strip" aria-hidden="true"></svg>
      <div class="hud">
        <div class="chances" role="img"></div>
        <div class="far"><b>0 m</b><span class="tags">0</span></div>
        <p class="say" role="status"></p>
      </div>
      <div class="surface" aria-label="Boot Camp"></div>
      <section class="menu center"></section>
    </div>`;
  const $ = <T extends Element = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const stage = $('.camp'), surface = $('.surface'), menu = $('.menu'), view = $('.view'), strip = $<SVGElement>('.strip'), hud = $('.hud');
  const chances = $('.chances'), far = $('.far b'), tags = $('.tags'), say = $('.say');
  const query = new URLSearchParams(location.search), debug = query.has('debug');
  const kind = inputKind(), scale = loadScale(kind, slidestick);
  const toGames = () => { location.href = '../'; };
  await document.fonts.load('italic 800 40px "Barlow Condensed"').catch(() => {});

  // `?course=5` always gives the same course.
  const seed = () => Number(query.get('course')) || Math.floor(Math.random() * 1e9);
  let world = new CampWorld(seed());
  const scene = new CampScene(world);
  view.append(scene.renderer.domElement);

  let phase: Phase = 'start', hands = choice('camp.hands', HANDS, 'fingers');
  let reader: RockerReader | SwipeReader, sound: CampSound | null = null;
  let shout = '', shoutFor = 0;
  const printed = () => kind === 'touch' && hands === 'printed';
  const go = (p: Phase) => { phase = p; stage.dataset.phase = p; menu.hidden = p === 'on'; };
  const heading = (text: string) => Object.assign(document.createElement('h1'), { textContent: text });
  const playing = () => phase === 'on';
  const orders: Orders = {
    lane: (n) => world.goTo(n),
    side: (by) => { if (playing()) world.side(by); },
    jump: () => { if (playing()) world.jump(); },
    duck: (on) => { if (playing() || !on) world.duck(on); },
  };

  function resize(): void {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const s = scale.pxPerMm, tall = printed() ? Math.round(Math.min(P.stripMm * s, h * 0.5)) : 0;
    world.duck(false);
    reader = printed() ? new RockerReader(orders, w / s / 2, s) : new SwipeReader(orders, s);
    stage.toggleAttribute('data-printed', printed());
    stage.style.setProperty('--room', `${h - tall}px`);
    scene.resize(w, h - tall);
    strip.style.height = `${tall}px`;
    if (tall) {
      const mm = w / s, y = tall / s - P.edgeMm, mid = mm / 2;
      strip.setAttribute('viewBox', `0 0 ${mm} ${tall / s}`);
      strip.innerHTML = [0, 1, 2].map((l) => `<rect data-lane="${l}" x="${mid + (l - 1.5) * P.laneMm + 1}" y="2" width="${P.laneMm - 2}" height="${tall / s - 4}" rx="4"/>`).join('')
        + `<path class="piece" d="M${mid - P.cornerMm} ${y}l${P.cornerMm} ${-P.cornerMm} ${P.cornerMm} ${P.cornerMm} ${-P.cornerMm} ${P.cornerMm}z"/>`
        + `<text x="${mid - P.laneMm * 1.5 - 4}" y="${y}" transform="rotate(-90 ${mid - P.laneMm * 1.5 - 4} ${y})">Tilt or slide</text>`;
    }
    if (debug) Object.assign(window, { camp: { get world() { return world; }, get reader() { return reader; }, scene, step: (t: number) => tick(t), pxPerMm: s } });
  }
  new ResizeObserver(resize).observe(stage);

  // ---- the menus ----

  function applySettings(): void {
    const s = loadSettings();
    if (sound) sound.muted = s.muted;
    scene.still = s.reducedMotion;
  }

  /** Browsers only allow sound after a tap, so this is called from one. */
  function begin(): void {
    try { sound ??= new CampSound(); } catch (e) { console.error(e); } // it plays without
    world = new CampWorld(seed());
    world.on = (what) => {
      sound?.play(what);
      if (what === 'knock') { scene.knock(); if (!world.out) call('Oof!'); }
      if (what === 'chance') call('Another chance!');
      if (what === 'flag') call(metres(world.z) + '!');
      if (what === 'bounce') call('Boing!');
    };
    shoutFor = 0;
    scene.show(world);
    resize();
    applySettings();
    carryOn();
  }
  function call(text: string): void { shout = text; shoutFor = 1.1; }
  function carryOn(): void { sound?.resume(); go('on'); }

  function handsChoice(): HTMLElement[] {
    const how = line('');
    const check = () => {
      resize();
      if (kind === 'sim') how.textContent = 'Left and right change lane, up jumps and down ducks, so hold it down to stay low. You can swipe with the mouse as well.';
      else if (!printed()) how.textContent = 'Swipe left and right to change lane, up to jump and down to duck. Keep your finger down to stay low.';
      else if (stage.clientWidth < P.screenMm * scale.pxPerMm) how.textContent = 'This screen is too narrow for the rocker, so play with your fingers.';
      else {
        const more = Object.assign(document.createElement('a'), { href: '../../safety/', textContent: 'Safety notes' });
        how.replaceChildren('Stand the rocker on the middle lane at the bottom. Tilt it left or right to change lane, forward to jump and back to duck, or slide it from lane to lane. It can scratch your screen, so fit a screen protector first. ', more);
      }
    };
    check();
    return [...(kind === 'touch' ? [options('Play with', HANDS, (h) => (h === 'printed' ? 'Rocker' : 'Fingers'), () => hands, (h) => { hands = h; save('camp.hands', h); check(); })] : []), how];
  }

  function setPaused(on: boolean): void {
    if (on ? phase !== 'on' : phase !== 'paused') return;
    if (!on) { carryOn(); return; }
    world.duck(false);
    sound?.pause();
    go('paused');
    const row = document.createElement('div');
    row.className = 'row';
    row.append(...settingsButtons(applySettings));
    menu.replaceChildren(heading('At ease'), button('Carry on', () => setPaused(false), true), button('Start again', begin), ...handsChoice(), row, button('Quit', toGames));
  }
  stage.append(pauseButton(() => setPaused(true)));

  function title(): void {
    go('start');
    const best = load('camp.best', isNonNegative) ?? 0;
    menu.replaceChildren(heading('Boot Camp'), line('Run the assault course and see how far you can get. Three knocks and you are out, but every 25 tags gives you one back.'),
      ...(best ? [line(`Your best is ${metres(best)}.`)] : []), ...handsChoice(), button('Go go go!', begin, true), button('Quit', toGames));
  }

  function finished(): void {
    sound?.pause();
    const best = load('camp.best', isNonNegative) ?? 0, beaten = world.z > best;
    if (beaten) save('camp.best', Math.floor(world.z));
    go('done');
    const next = CAMP.ranks.find(([m]) => m > world.z);
    menu.replaceChildren(heading(`${world.rank}!`), line(`You ran ${metres(world.z)} and picked up ${world.tags} ${world.tags === 1 ? 'tag' : 'tags'}.${beaten && best ? ' That is your best yet.' : ''}`),
      ...(next ? [line(`Get to ${metres(next[0])} to make ${next[1]}.`)] : []), button('Go again', begin, true), button('Quit', toGames));
  }

  // ---- touches, the mouse and the keyboard ----

  const feed = (f: TouchFrame) => { if (playing()) reader.handleFrame(f); };
  if (kind === 'touch') new TouchSource(surface).onFrame(feed);
  else {
    let id = 0, down = false;
    const send = (e: PointerEvent, k: 'start' | 'move' | 'end') => { const b = surface.getBoundingClientRect(); feed({ t: e.timeStamp, kind: k, touches: down ? [{ id, x: e.clientX - b.left, y: e.clientY - b.top }] : [], changed: [id] }); };
    surface.addEventListener('pointerdown', (e) => { if (!playing()) return; id++; down = true; surface.setPointerCapture(e.pointerId); send(e, 'start'); });
    surface.addEventListener('pointermove', (e) => { if (down) send(e, 'move'); });
    for (const type of ['pointerup', 'pointercancel'] as const) surface.addEventListener(type, (e) => { if (!down) return; down = false; send(e, 'end'); });
  }
  const DUCK = ['arrowdown', 's'];
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!e.repeat) setPaused(phase === 'on'); return; }
    if (!playing() || e.metaKey || e.ctrlKey) return;
    if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') world.side(-1);
    else if (k === 'arrowright' || k === 'd') world.side(1);
    else if (k === 'arrowup' || k === 'w' || k === ' ') world.jump();
    else if (DUCK.includes(k)) world.duck(true);
  });
  addEventListener('keyup', (e) => { if (DUCK.includes(e.key.toLowerCase())) world.duck(false); });
  addEventListener('blur', () => world.duck(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  // ---- every frame ----

  const show = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
  /** The first three rows are a wall to go round, a log and a gun to duck under. */
  function tip(): string {
    const row = world.course.rows[0];
    if (reader instanceof RockerReader && reader.away) return 'Put the rocker down';
    if (!row || world.z > 110 || row.z - world.z > 24) return '';
    const t = world.course.things.find((k) => k.z >= world.z - 1);
    const [round, over, under] = kind === 'sim' ? ['Left or right to go round', 'Up to jump', 'Hold down to duck'] : printed() ? ['Tilt or slide to go round', 'Tilt forward to jump', 'Tilt back to duck'] : ['Swipe sideways to go round', 'Swipe up to jump', 'Swipe down to duck'];
    return t?.kind === 'log' ? over! : t?.kind === 'tank' ? under! : t?.kind === 'wall' ? round! : '';
  }

  let owed = 0, hearts = -1;
  function tick(dt: number): void {
    if (playing()) {
      if (reader instanceof RockerReader) reader.update(performance.now());
      // It waits for the rocker to be on the screen, in the same way that lifting the Slidebit is a pause.
      if (!(reader instanceof RockerReader && reader.away)) {
        owed = Math.min(owed + dt, S.stepS * S.mostSteps);
        while (owed >= S.stepS && !world.out) { world.step(S.stepS); owed -= S.stepS; }
        sound?.march(world.speed / R.start);
      }
      shoutFor -= dt;
      show(say, shoutFor > 0 ? shout : tip());
      if (world.out && shoutFor < -0.9) finished();
    }
    show(far, metres(world.z));
    show(tags, String(world.tags));
    if (hearts !== world.chances) {
      hearts = world.chances;
      chances.setAttribute('aria-label', `${hearts} ${hearts === 1 ? 'chance' : 'chances'} left`);
      chances.innerHTML = Array.from({ length: R.chances }, (_, i) => `<svg viewBox="-12 -12 24 24"${i < hearts ? '' : ' class="gone"'}><path d="M-9 1a9 9 0 0 1 18 0l2 2.5H-11z"/><path class="band" d="M-9 1H9"/></svg>`).join('');
    }
    if (printed()) strip.querySelectorAll('[data-lane]').forEach((r, i) => r.toggleAttribute('data-on', i === world.lane));
  }

  let last = performance.now();
  const loop = () => {
    requestAnimationFrame(loop);
    const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (!query.has('step')) tick(dt); // `?step` leaves it to the tests
    scene.draw(playing() ? dt : 0, t / 1000);
  };

  resize();
  title();
  applySettings();
  loop();
  hud.toggleAttribute('data-ready', true);
  stage.toggleAttribute('data-drawn', true);
}

saveForOffline('../../');
void start(document.querySelector('#app')!).catch((e: unknown) => {
  console.error(e);
  document.querySelector('#app')!.textContent = 'Boot Camp needs a browser that can draw in 3D, and this one can\'t at the moment.';
});
