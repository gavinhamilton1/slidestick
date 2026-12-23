// The website doesn't let pages build code from text, and this does without it.
import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import { CONFIG } from '../config';
import { slidestick, TouchSource } from '../piece';
import '../ui/style.css';
import '../ui/catalogue.css';
import { inputKind, loadScale } from '../ui/input';
import { button, choice, line, options, pauseButton } from '../ui/menuParts';
import { keepPortrait } from '../ui/portrait';
import { saveForOffline } from '../ui/pwa';
import { loadSettings, settingsButtons } from '../ui/settings';
import { isNonNegative, load, save } from '../ui/storage';
import { AutoPlayer } from './auto';
import { LEVELS, makeChart, type Level, type Note } from './chart';
import './deck.css';
import { Mixer, type Held } from './mixer';
import { DeckReader, SLIDES, TURNS, type PadName } from './reader';
import { DeckScene } from './scene';
import { beatS, mixBar, SETS, SONGS } from './songs';
import { DeckSound } from './sound';
import { DeckWorld, type Values } from './world';

const D = CONFIG.deck, G = D.game;
type Phase = 'menu' | 'loading' | 'playing' | 'paused' | 'over' | 'check';
const LEVEL_NAMES: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const HOW: Record<Level, string> = {
  easy: 'Hit the pads and scratch the record.',
  medium: 'Pads, record, volume and crossfader.',
  hard: 'The whole deck, knobs and all.',
};
const HANDS = ['fingers', 'deck'] as const;
const isDelay = (v: unknown): v is number => typeof v === 'number' && v >= G.check.minS && v <= G.check.maxS;

async function start(root: HTMLElement): Promise<void> {
  root.innerHTML = `
    <div class="beat" data-phase="menu">
      <div class="surface" aria-label="Beat Deck"></div>
      <div class="hud">
        <p class="score"><b>0</b><span></span></p>
        <div class="track"><p></p><i class="hype" role="meter" aria-label="Crowd"><i></i></i><i class="far"><i></i></i></div>
      </div>
      <section class="menu center"></section>
    </div>`;
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const stage = $('.beat'), surface = $('.surface'), menu = $('.menu');
  const params = new URLSearchParams(location.search), debug = params.has('debug'), auto = params.has('auto') ? new AutoPlayer() : null;
  const kind = inputKind(), scale = loadScale(kind, slidestick);
  const toGames = () => { location.href = '../'; };
  const portrait = keepPortrait(stage, toGames);
  menu.append(line('Setting up the deck…'));

  const app = new Application();
  await Promise.all([
    app.init({
      preference: 'webgl', resizeTo: surface, autoDensity: true, antialias: true, autoStart: false, sharedTicker: false,
      resolution: Math.min(G.maxPixelRatio, devicePixelRatio || 1), background: '#0a0b2a', powerPreference: 'high-performance',
    }),
    // The lettering is drawn as pictures, so it has to be here first.
    document.fonts.load('italic 800 40px "Barlow Condensed"').catch(() => {}),
  ]);
  app.ticker.stop();
  app.renderer.events.setTargetElement(null as unknown as HTMLElement);
  surface.append(app.canvas);
  const scene = new DeckScene(app);

  let phase: Phase = 'menu';
  let set = SETS.find((s) => s.id === choice('deck.set', SETS.map((s) => s.id), SETS[0]!.id))!;
  let level = choice<Level>('deck.level', LEVELS, 'easy');
  let hands = choice('deck.hands', HANDS, 'fingers');
  let sound: DeckSound | null = null;
  let notes: Note[] = [], world: DeckWorld | null = null, mixer = new Mixer();
  let reader: DeckReader;
  let pxPerMm = 1, spin = 0, scratchKey = 1, turn = 0;
  const wantsPrinted = () => kind === 'touch' && hands === 'deck';
  const best = () => load(`deck.best.${set.id}.${level}`, isNonNegative) ?? 0;
  const go = (p: Phase) => { phase = p; stage.dataset.phase = p; menu.hidden = p === 'playing'; };
  const heading = (text: string) => Object.assign(document.createElement('h1'), { textContent: text });
  /** Browsers only allow sound after a tap, so this is called from one. */
  const wake = () => {
    sound ??= new DeckSound(loadSettings().muted);
    sound.delay = load('deck.delay', isDelay) ?? 0;
    void sound.resume();
    return sound;
  };

  // ---- the size of everything ----

  function resize(): void {
    portrait.fit();
    app.resize();
    const w = surface.clientWidth, h = surface.clientHeight;
    if (!w || !h) return;
    const printed = wantsPrinted(), room = D.frame.w + G.roomMm * 2;
    pxPerMm = printed ? scale.pxPerMm : Math.min(w / room, (h * G.deckShare) / (D.frame.h + G.roomMm * 2));
    const origin = { x: w / 2, y: h - ((printed ? D.edgeMm : G.roomMm) + D.frame.h / 2) * pxPerMm };
    const before = reader as DeckReader | undefined;
    reader = new DeckReader(origin, pxPerMm, !printed);
    reader.slides.cross.level = before?.slides.cross.level ?? 0;
    reader.slides.volume.level = before?.slides.volume.level ?? 1;
    for (const k of TURNS) reader.turns[k].turned = before?.turns[k].turned ?? 0;
    reader.onPad = hit;
    scene.resize(w, h, { origin, pxPerMm, printed });
    // The menu keeps clear of a real deck, or it would press the buttons.
    stage.toggleAttribute('data-printed', printed);
    stage.style.setProperty('--room', `${Math.round(origin.y - (D.frame.h / 2) * pxPerMm)}px`);
    if (debug) Object.assign(window, { beat: { reader, origin, pxPerMm, deck: D, get world() { return world; }, get sound() { return sound; }, get time() { return sound?.time(performance.now()); } } });
  }
  new ResizeObserver(resize).observe(surface);
  addEventListener('resize', resize);

  // ---- playing ----

  let eventAt = 0; // when the touch happened, which is a little before we hear of it
  function hit(pad: PadName): void {
    if (phase !== 'playing' || !world || !sound) return;
    sound.drum(pad);
    scene.hit(pad);
    world.pad(pad, sound.time(eventAt));
  }

  async function play(): Promise<void> {
    const s = wake();
    save('deck.set', set.id); save('deck.level', level); save('deck.hands', hands);
    go('loading');
    menu.classList.add('small');
    menu.replaceChildren(line('Getting the records out…'));
    try {
      await s.load(set);
    } catch (e) {
      console.error(e);
      menu.replaceChildren(line('The music did not load. Check your internet and try again.'), button('Try again', () => { void play(); }, true), button('Back', showMenu));
      return;
    }
    if ((phase as Phase) !== 'loading') return;
    notes = makeChart(set, level);
    const from = debug ? Number(params.get('from')) || 0 : 0;
    notes = notes.filter((n) => n.at >= from * 4);
    mixer = new Mixer();
    if (from * 4 >= mixBar(set) * 4 + G.mixBars * 2) mixer.handOver();
    scene.clear();
    if (!wantsPrinted()) { reader.slides.cross.level = 0; reader.slides.volume.level = 1; }
    world = new DeckWorld(notes, level, beatS(set), (n, g) => {
      s.missed(g === 'miss');
      scene.graded(n, g);
      if (n.kind === 'slide') {
        mixer.finished(n);
        const slide = reader.slides[n.control as 'cross'];
        if (!wantsPrinted() && !slide.held) slide.level = n.dir > 0 ? 1 : 0; // ready for the next one
      }
      if (world!.combo > 0 && world!.combo % G.comboStep === 0) scene.shout(`${world!.combo} IN A ROW`);
    });
    counted = -Infinity;
    s.start(notes, G.readyS + G.countInBeats * beatS(set), from);
    go('playing');
  }

  function setPaused(on: boolean): void {
    if (on === (phase === 'paused') || (phase !== 'playing' && phase !== 'paused')) return;
    keys.clear();
    if (!on) { void sound!.resume(); go('playing'); return; }
    void sound!.pause();
    go('paused');
    const row = document.createElement('div');
    row.className = 'row';
    row.append(...settingsButtons(applySettings));
    menu.classList.add('small');
    menu.replaceChildren(heading('Paused'), button('Resume', () => setPaused(false), true), button('Start again', () => { void play(); }), button('Change music', showMenu), row, button('Quit', toGames));
  }
  stage.append(pauseButton(() => setPaused(true)));

  function applySettings(): void {
    const s = loadSettings();
    if (sound) sound.muted = s.muted;
    scene.still = s.reducedMotion;
  }

  function finish(): void {
    go('over');
    const w = world!, old = best(), record = w.score > old;
    if (record) save(`deck.best.${set.id}.${level}`, w.score);
    if (w.stars >= 3) sound!.cheer();
    const stars = document.createElement('p'), score = document.createElement('p');
    stars.className = 'stars';
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', `${w.stars} out of ${G.stars.length} stars`);
    stars.innerHTML = G.stars.map((_, i) => `<i ${i < w.stars ? 'data-on' : ''}>★</i>`).join('');
    score.className = 'total';
    score.textContent = w.score.toLocaleString('en');
    menu.classList.remove('small');
    menu.replaceChildren(
      heading(['Keep practising', 'Good start', 'Nice mixing', 'Great set', 'Brilliant set', 'Superstar DJ'][w.stars]!), stars, score,
      line(record ? 'That is your best score yet' : `Your best is ${old.toLocaleString('en')}`),
      line(`${w.counts.perfect} perfect, ${w.counts.good} good, ${w.counts.miss} missed. The longest run was ${w.bestCombo}.`),
      button('Play again', () => { void play(); }, true), button('Change music', showMenu), button('Quit', toGames),
    );
  }

  // ---- the menu ----

  function showMenu(): void {
    sound?.stop();
    void sound?.resume();
    world = null;
    scene.clear();
    go('menu');
    menu.classList.remove('small');
    const about = line(''), record = line(''), row = document.createElement('div');
    const fresh = () => {
      about.textContent = HOW[level];
      const top = best();
      record.textContent = `${set.songs.map((s) => SONGS[s].name).join(' into ')}${top ? `. Your best is ${top.toLocaleString('en')}` : ''}`;
    };
    fresh();
    const size = line('');
    const checkSize = () => {
      resize();
      size.hidden = kind === 'touch' && !wantsPrinted();
      size.textContent = kind === 'sim' ? 'F and J hit the pads, and the arrow keys do the rest. You can also drag everything with the mouse.'
        : surface.clientWidth < D.frame.w * pxPerMm ? 'The printed deck is wider than this screen. It needs a 10 to 11 inch tablet.' : 'Stand your deck on the outline at the bottom.';
    };
    row.className = 'row';
    row.append(button('Sound check', check), ...settingsButtons(applySettings));
    menu.replaceChildren(
      heading('Beat Deck'),
      Object.assign(line('Notes run down to the deck. Play each one as it reaches the line.'), { className: 'intro' }),
      options('Music', SETS.map((s) => s.id), (id) => SETS.find((s) => s.id === id)!.name, () => set.id, (id) => { set = SETS.find((s) => s.id === id)!; fresh(); }),
      record,
      options('Level', LEVELS, (l) => LEVEL_NAMES[l], () => level, (l) => { level = l; fresh(); }),
      about,
      ...(kind === 'touch' ? [options('Play with', HANDS, (h) => (h === 'deck' ? 'Printed deck' : 'Fingers'), () => hands, (h) => { hands = h; checkSize(); })] : []),
      size,
      button('Play', () => { void play(); }, true), row, button('Quit', toGames),
    );
    checkSize();
  }

  /** Wireless headphones and speakers play everything late, so this measures by how much. */
  function check(): void {
    const s = wake(), C = G.check;
    s.delay = 0;
    go('check');
    menu.classList.remove('small');
    const offs: number[] = [], note = line('Tap the big button in time with the clicks. This finds out how late your sound is, which matters with wireless headphones and speakers.');
    const tap = document.createElement('button'), clicks = s.check(C.clicks, C.everyS);
    tap.type = 'button'; tap.className = 'tap'; tap.textContent = 'Tap';
    const on = (e: Event) => { e.preventDefault(); offs.push(clicks.off(e.timeStamp)); tap.textContent = String(offs.length); };
    tap.addEventListener('touchstart', on, { passive: false });
    tap.addEventListener('mousedown', on);
    tap.addEventListener('keydown', (e) => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) on(e); });
    menu.replaceChildren(heading('Sound check'), note, tap, button('Back', showMenu));
    tap.focus();
    const wait = setInterval(() => {
      if (phase !== 'check' || !tap.isConnected) { clearInterval(wait); return; }
      if (!clicks.done(performance.now())) return;
      clearInterval(wait);
      const good = offs.slice(C.ignore).sort((a, b) => a - b), late = good[Math.floor(good.length / 2)]!;
      const again = button('Try again', check);
      if (good.length < C.needed) { menu.replaceChildren(heading('Sound check'), line('There were not enough taps to be sure. Tap along with every click.'), again, button('Back', showMenu)); return; }
      const delay = Math.min(C.maxS, Math.max(C.minS, late));
      save('deck.delay', delay);
      menu.replaceChildren(heading('Sound check'), line(`Your taps were ${Math.abs(Math.round(delay * 1000))} ms ${delay < 0 ? 'early' : 'late'}, and the notes now allow for that.`), button('Done', showMenu, true), again);
    }, 100);
  }

  // ---- touches, the mouse and the keyboard ----

  new TouchSource(surface).onFrame((f) => { eventAt = f.t; feed(f); });
  const feed: DeckReader['handleFrame'] = (f) => {
    const first = SLIDES.filter((k) => reader.slides[k].presses === 0);
    reader.handleFrame(f);
    // A printed slider could have been anywhere until it was touched.
    if (wantsPrinted()) for (const k of first) if (reader.slides[k].held) world?.found(k, reader.slides[k].level);
  };
  if (kind === 'sim') {
    let id = 0, down = false;
    const send = (e: PointerEvent) => {
      const box = surface.getBoundingClientRect();
      eventAt = e.timeStamp;
      feed({ t: e.timeStamp, kind: down ? 'move' : 'end', touches: down ? [{ id, x: e.clientX - box.left, y: e.clientY - box.top }] : [], changed: [id] });
    };
    surface.addEventListener('pointerdown', (e) => { id++; down = true; surface.setPointerCapture(e.pointerId); send(e); });
    surface.addEventListener('pointermove', (e) => { if (down) send(e); });
    for (const type of ['pointerup', 'pointercancel'] as const) surface.addEventListener(type, (e) => { down = false; send(e); });
  }
  const keys = new Set<string>();
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !e.repeat) { setPaused(phase !== 'paused'); return; }
    if (phase !== 'playing' || e.metaKey || e.ctrlKey) return;
    if (e.code.startsWith('Arrow')) { e.preventDefault(); keys.add(e.code); }
    if (e.repeat) return;
    eventAt = e.timeStamp;
    if (e.code === 'KeyF') hit('pad1');
    if (e.code === 'KeyJ') hit('pad2');
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); });

  /** The arrow keys work whichever control is needed at the moment, and the record otherwise. */
  function useKeys(dt: number, held: Held): void {
    if (keys.size === 0) return;
    const on = (k: string) => (keys.has(k) ? 1 : 0), across = on('ArrowRight') - on('ArrowLeft'), up = on('ArrowUp') - on('ArrowDown');
    const now = world?.notes.find((n) => n.state === 'active')?.control ?? 'platter';
    if (now === 'cross' || now === 'volume') {
      const s = reader.slides[now];
      s.level = Math.min(1, Math.max(0, s.level + (now === 'cross' ? across : up) * G.key.slidePerS * dt));
      held[now] = true;
    } else if (now === 'gain' || now === 'filter') {
      reader.turns[now].turned += (across || up) * G.key.turnDegPerS * dt;
      held[now] = true;
    } else {
      // Held down it goes back and forth by itself, or it would only be a spin.
      turn += dt;
      if (turn > 0.16) { turn = 0; scratchKey = -scratchKey; }
      reader.turns.platter.turned += scratchKey * G.key.scratchDegPerS * dt;
      held.platter = true;
    }
  }

  // ---- every frame ----

  const show = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
  const [scoreEl, comboEl, trackEl, hypeEl, farEl] = [$('.score b'), $('.score span'), $('.track p'), $('.hype i'), $('.far i')];
  let last = performance.now(), counted = -Infinity;
  function frame(dt: number, now: number): void {
    const time = phase === 'menu' || phase === 'loading' || phase === 'check' || !sound ? now / 1000 : sound.time(now), beat = beatS(set);
    const held = Object.fromEntries([...TURNS.map((k) => [k, reader.turns[k].held]), ...SLIDES.map((k) => [k, reader.slides[k].held])]) as Held;
    if (phase === 'playing' && world && sound) {
      useKeys(dt, held);
      if (auto) {
        auto.update(dt, time, world, (p) => { eventAt = now; hit(p); });
        Object.assign(held, auto.held);
        for (const k of TURNS) reader.turns[k].turned = auto.values[k];
        for (const k of SLIDES) reader.slides[k].level = auto.values[k];
      }
      const values = { ...Object.fromEntries(TURNS.map((k) => [k, reader.turns[k].turned])), ...Object.fromEntries(SLIDES.map((k) => [k, reader.slides[k].level])) } as Values;
      world.update(time, values, held);
      const bar = Math.floor(time / (beat * 4));
      if (bar >= mixBar(set) + G.mixBars / 2) mixer.handOver();
      mixer.update(dt, values, held);
      sound.mix(mixer, held.platter);
      const first = (notes[0]?.at ?? 0) * beat - (notes[0]?.at ?? 0) % 4 * beat, left = Math.ceil((first - time) / beat);
      if (left !== counted && left >= 0 && left <= G.countInBeats) scene.count(left ? String(left) : 'PLAY!');
      counted = left;
      show(scoreEl, world.score.toLocaleString('en'));
      show(comboEl, world.combo > 1 ? `${world.combo} in a row${world.multiplier > 1 ? `, score x${world.multiplier}` : ''}` : '');
      show(trackEl, SONGS[set.songs[mixer.mix > 0.5 ? 1 : 0]].name);
      hypeEl.style.width = `${world.hype * 100}%`;
      const end = world.endS(world.notes.at(-1)!);
      farEl.style.width = `${Math.min(1, Math.max(0, time / end)) * 100}%`;
      if (world.over && time > end + G.endS) finish();
    }
    if (!held.platter && phase !== 'paused') spin = (spin + dt * G.scratchDegPerS) % 360;
    const levels = sound?.running && phase !== 'menu' ? sound.levels(28) : Array.from({ length: 28 }, (_, i) => 0.3 + 0.2 * Math.sin(now / 600 + i * 0.7));
    scene.draw(dt, time, world, reader, levels, beat, G.levels[level].seeS, scene.still ? 0 : spin);
  }
  const loop = () => {
    requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (portrait.sideways()) setPaused(true);
    frame(phase === 'paused' ? 0 : dt, now);
    app.render();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
  resize();
  applySettings();
  showMenu();
  loop();
  stage.toggleAttribute('data-drawn', true);
}

saveForOffline('../../');
const root = document.querySelector<HTMLElement>('#app')!;
start(root).catch((e: unknown) => {
  console.error(e);
  root.innerHTML = '<div class="beat"><section class="menu center"><p>Beat Deck could not start. It needs a browser with WebGL.</p><a class="button" href="../">Back to the games</a></section></div>';
});
