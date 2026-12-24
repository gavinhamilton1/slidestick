// The website doesn't let pages build code from text, and this does without it.
import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import { CONFIG } from '../config';
import { slidestick, TouchSource } from '../piece';
import '../ui/style.css';
import '../ui/catalogue.css';
import { inputKind, loadScale } from '../ui/input';
import { button, choice, line, onTap, options, pauseButton } from '../ui/menuParts';
import { keepPortrait } from '../ui/portrait';
import { saveForOffline } from '../ui/pwa';
import { loadSettings, settingsButtons } from '../ui/settings';
import { save } from '../ui/storage';
import { showChooser } from './chooser';
import { keep } from './kept';
import './deck.css';
import { showEffects } from './effectChooser';
import { loadEffects, saveEffects, SLOTS, type Effect, type Slot } from './effects';
import { Mixer, tempoRate, type Where } from './mixer';
import { RECORD_BOX, type Track } from './music';
import { DeckReader, type PadName } from './reader';
import { DeckScene } from './scene';
import { DeckSound, side } from './sound';

const D = CONFIG.deck, M = D.mix, S = D.screen;
type Side = 0 | 1;
type Phase = 'start' | 'on' | 'paused';
const HANDS = ['fingers', 'deck'] as const;
const LETTERS = ['A', 'B'] as const, BOTH = [0, 1] as const;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** What is on the screen for one deck, over the drawing. */
function makePanel(name: string) {
  const el = document.createElement('section');
  el.className = 'record';
  el.dataset.side = name;
  el.setAttribute('aria-label', `Deck ${name}`);
  el.innerHTML = `
    <div class="info">
      <button type="button" class="letter" aria-label="Use deck ${name}" aria-pressed="false">${name}</button>
      <p><b></b><span></span></p>
      <button type="button" data-do="music">Music</button>
      <button type="button" data-do="sync" aria-pressed="false">Sync</button>
      <button type="button" data-do="reset">Reset</button>
    </div>
    <div class="scrub"><time>0:00</time><div class="whole" title="Drag to move through the track" data-empty><canvas width="1000" height="60"></canvas><i></i></div><time>0:00</time></div>`;
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => el.querySelector<T>(q)!;
  return { el, letter: $('.letter'), name: $('.info p'), title: $('b'), about: $('span'), music: $('[data-do=music]'), sync: $<HTMLButtonElement>('[data-do=sync]'), reset: $('[data-do=reset]'), whole: $('.whole'), canvas: $<HTMLCanvasElement>('canvas'), times: el.querySelectorAll('time') };
}

async function start(root: HTMLElement): Promise<void> {
  root.innerHTML = `
    <div class="beat" data-phase="start">
      <div class="surface" aria-label="Beat Deck"></div>
      <div class="above-deck"><p class="tip" role="status"></p><div class="waves" aria-hidden="true"><i></i><i></i></div></div>
      <section class="menu center"></section>
    </div>`;
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const stage = $('.beat'), surface = $('.surface'), menu = $('.menu'), top = $('.above-deck'), tip = $('.tip'), waves = $('.waves');
  const panels = [makePanel('A'), makePanel('B')] as const;
  waves.before(panels[0].el);
  waves.after(panels[1].el);
  const debug = new URLSearchParams(location.search).has('debug');
  const kind = inputKind(), scale = loadScale(kind, slidestick);
  const toGames = () => { location.href = '../'; };
  const portrait = keepPortrait(stage, toGames);
  menu.append(line('Setting up the deck…'));

  const app = new Application();
  await Promise.all([
    app.init({
      preference: 'webgl', resizeTo: surface, autoDensity: true, antialias: true, autoStart: false, sharedTicker: false,
      resolution: Math.min(S.maxPixelRatio, devicePixelRatio || 1), background: '#0a0b2a', powerPreference: 'high-performance',
    }),
    // The lettering is drawn as pictures, so it has to be here first.
    document.fonts.load('italic 800 40px "Barlow Condensed"').catch(() => {}),
  ]);
  app.ticker.stop();
  app.renderer.events.setTargetElement(null as unknown as HTMLElement);
  surface.append(app.canvas);
  const scene = new DeckScene(app), mixer = new Mixer();

  let phase: Phase = 'start';
  let hands = choice('deck.hands', HANDS, 'fingers');
  let sound: DeckSound | null = null;
  let reader: DeckReader;
  const tracks: [Track | null, Track | null] = [null, null];
  const loading: [symbol | null, symbol | null] = [null, null];
  const wrong: [string, string] = ['', ''];
  const wantsPrinted = () => kind === 'touch' && hands === 'deck';
  const go = (p: Phase) => { phase = p; stage.dataset.phase = p; menu.hidden = p === 'on'; };
  const heading = (text: string) => Object.assign(document.createElement('h1'), { textContent: text });
  const state = (d: Side, at = performance.now()) => sound!.state(d, at);

  // ---- the size of everything ----

  function resize(): void {
    portrait.fit();
    app.resize();
    const w = surface.clientWidth, h = surface.clientHeight;
    if (!w || !h) return;
    const printed = wantsPrinted(), pxPerMm = printed ? scale.pxPerMm : Math.min(w / (D.frame.w + S.roomMm * 2), (h * S.deckShare) / (D.frame.h + S.roomMm * 2));
    const origin = { x: w / 2, y: h - ((printed ? D.edgeMm : S.roomMm) + D.frame.h / 2) * pxPerMm };
    const cross = (reader as DeckReader | undefined)?.slides.cross.level ?? 0.5;
    letGo();
    reader = new DeckReader(origin, pxPerMm, !printed);
    reader.slides.cross.level = cross;
    reader.onPad = press;
    showSettings();
    // The menus and buttons keep clear of a real deck, or it would press them.
    stage.toggleAttribute('data-printed', printed);
    stage.style.setProperty('--room', `${Math.round(origin.y - (D.frame.h / 2 + S.roomMm) * pxPerMm)}px`);
    scene.resize(w, h, { origin, pxPerMm, printed, clubH: panels[0].el.offsetTop, waves: { top: waves.offsetTop, height: waves.offsetHeight } });
    if (debug) Object.assign(window, { beat: { reader, origin, pxPerMm, deck: D, mixer, assigned, get sound() { return sound; }, state } });
  }
  new ResizeObserver(resize).observe(surface);
  new ResizeObserver(resize).observe(waves);
  addEventListener('resize', resize);

  /** The sliders on a drawn deck go to where the chosen track has them. */
  function showSettings(): void {
    const now = mixer.decks[mixer.active];
    if (!wantsPrinted()) for (const k of ['tempo', 'volume'] as const) if (!reader.slides[k].held) reader.slides[k].level = now[k];
  }

  // ---- what the controls do ----

  const done = { play: false, choose: false, cross: false, sync: false };
  let holding: Side | null = null; // the deck whose record is being held
  let lag = 0, turnedAt = 0;
  const cueing: Side[] = []; // so that letting go always reaches the deck it was pressed for

  const assigned = loadEffects(), using: Partial<Record<Slot, { stop(): void; effect: Effect }>> = {};
  function effect(slot: Slot, down: boolean): void {
    using[slot]?.stop();
    delete using[slot];
    const e = assigned[slot], d = mixer.active;
    if (!down || phase !== 'on' || !sound || (e.group === 'record' && !sound.records[d])) return;
    void sound.resume();
    using[slot] = { stop: sound.effect(slot, d, e), effect: e };
  }

  function press(pad: PadName, down: boolean): void {
    if (pad === 'fx1' || pad === 'fx2') { effect(pad, down); return; }
    if (pad === 'ab') { if (down && phase === 'on') choose((1 - mixer.active) as Side); return; }
    const d = mixer.active;
    if (!down) { if (pad === 'cue') for (const c of cueing.splice(0)) sound?.tell(c, 'cueUp'); return; }
    if (phase !== 'on' || !sound || !sound.records[d]) return;
    void sound.resume(); // a phone call can stop it
    if (pad === 'play') { sound.tell(d, 'play'); done.play = true; } else { cueing.push(d); sound.tell(d, 'cueDown'); }
  }
  /** Lets go of everything, or of all that belongs to the record that the deck is moving away from. */
  function letGo(all = true): void {
    if (holding !== null) sound?.tell(holding, 'held', false);
    holding = null; lag = 0;
    press('cue', false);
    for (const k of SLOTS) if (all || using[k]?.effect.group === 'record') press(k, false);
  }

  function choose(d: Side): void {
    if (d === mixer.active) return;
    letGo(false); // a drum beat carries on
    mixer.choose(d);
    showSettings();
    if (d === 1) done.choose = true;
  }

  /** Keeps going at the speed that sync gave it. */
  function keepSpeed(d: Side): void {
    mixer.decks[d].tempo = Math.min(1, Math.max(0, 0.5 + (state(d).rate - 1) / (2 * M.tempoRange)));
    sound!.tell(d, 'tempo', tempoRate(mixer.decks[d].tempo));
    showSettings();
  }
  function setSync(d: Side, on: boolean): void {
    if (!sound) return;
    const other = (1 - d) as Side;
    if (on && state(other).sync) keepSpeed(other);
    if (!on) keepSpeed(d);
    sound.tell(d, 'sync', on);
    if (on) done.sync = true;
  }
  function reset(d: Side): void {
    mixer.reset(d);
    sound?.tell(d, 'sync', false);
    sound?.tell(d, 'tempo', 1);
    showSettings();
  }

  /** The knobs, sliders and jog wheel, once a frame. */
  function useDeck(dt: number): void {
    const s = sound!, d = mixer.active, { turns, slides } = reader, wheel = turns.platter;
    const where: Where = {
      tempo: { held: slides.tempo.held, at: slides.tempo.level }, volume: { held: slides.volume.held, at: slides.volume.level },
      treble: { held: turns.treble.held, at: turns.treble.turned }, bass: { held: turns.bass.held, at: turns.bass.turned }, filter: { held: turns.filter.held, at: turns.filter.turned },
    };
    if (mixer.update(where).includes('tempo')) {
      if (state(d).sync) s.tell(d, 'sync', false);
      s.tell(d, 'tempo', tempoRate(mixer.decks[d].tempo));
    }
    showSettings();
    // The wheel moves the record as far as it turns, spread over a few moments because touches come in steps.
    const nudge = keys.has('.') ? 1 : keys.has(',') ? -1 : 0, held = (wheel.held || nudge !== 0) && s.records[d] !== null;
    if (held && holding === null) { holding = d; lag = 0; turnedAt = wheel.turned; s.tell(d, 'held', true); }
    if (!held && holding !== null) { s.tell(holding, 'held', false); holding = null; }
    if (holding !== null) {
      if (wheel.held) lag += wheel.turned - turnedAt;
      turnedAt = wheel.turned;
      const go = lag * (1 - Math.exp(-dt / M.speedS)), speed = nudge ? (nudge * D.key.nudgeDegPerS) / M.degPerS : go / Math.max(dt, 0.001) / M.degPerS;
      lag -= go;
      s.tell(holding, 'speed', Math.max(-M.maxSpeed, Math.min(M.maxSpeed, speed)));
    }
    const on = (k: string) => (keys.has(k) ? 1 : 0), clamp = (v: number) => Math.min(1, Math.max(0, v));
    slides.cross.level = clamp(slides.cross.level + (on('ArrowRight') - on('ArrowLeft')) * D.key.crossPerS * dt);
    mixer.decks[d].volume = clamp(mixer.decks[d].volume + (on('ArrowUp') - on('ArrowDown')) * D.key.volumePerS * dt);
    if (Math.abs(slides.cross.level - 0.5) > 0.3) done.cross = true;
    s.mix(mixer.decks, slides.cross.level);
  }

  // ---- the records ----

  async function put(d: Side, track: Track): Promise<void> {
    const me = (loading[d] = Symbol(track.title)), s = sound!;
    wrong[d] = '';
    try {
      const bytes = await track.open();
      if (loading[d] !== me) return;
      const copy = track.id ? bytes.slice(0) : null; // because opening it uses it up
      if (!(await s.load(d, bytes, track.bpm, track.skipS, () => loading[d] === me))) return;
      tracks[d] = track;
      // It still plays if there is no room to keep it.
      if (copy) void keep({ ...track, id: track.id! }, copy).catch(console.error);
      if (holding === d) letGo();
      reset(d);
      drawWhole(d);
    } catch (e) {
      if (loading[d] !== me) return;
      console.error(e);
      wrong[d] = !navigator.onLine ? 'There is no internet, so that did not load.'
        : e instanceof DOMException && e.name === 'EncodingError' ? 'This browser can\'t play that file.'
          : e instanceof TypeError ? 'That did not load. Check your internet and try again.' : (e as Error).message;
    }
    loading[d] = null;
  }

  function drawWhole(d: Side): void {
    const { canvas } = panels[d], ctx = canvas.getContext('2d')!, r = sound!.records[d]!, { width: w, height: h } = canvas;
    ctx.clearRect(0, 0, w, h);
    for (const [data, colour, size] of [[r.low, d ? '#f5306f' : '#5fd4ff', 1], [r.high, 'rgba(255,255,255,.55)', 0.55]] as const) {
      ctx.fillStyle = colour;
      for (let x = 0; x < w; x += 4) {
        let v = 0;
        for (let i = Math.floor((x / w) * data.length); i < ((x + 4) / w) * data.length; i++) v = Math.max(v, data[i] ?? 0);
        const tall = Math.max(2, (v / 255) * h * size);
        ctx.fillRect(x, (h - tall) / 2, 3, tall);
      }
    }
  }

  panels.forEach((p, i) => {
    const d = i as Side;
    // Its letter, its name and its half of the waves all choose it.
    for (const part of [p.letter, p.name, waves.children[d] as HTMLElement]) onTap(part, () => { if (phase === 'on') choose(d); });
    onTap(p.music, () => chooseMusic(d));
    onTap(p.sync, () => setSync(d, !state(d).sync));
    onTap(p.reset, () => reset(d));
    const seek = (e: PointerEvent) => {
      const r = sound?.records[d], box = p.whole.getBoundingClientRect();
      if (phase === 'on' && r) sound!.tell(d, 'seek', Math.min(0.999, Math.max(0, (e.clientX - box.left) / box.width)) * r.length);
    };
    p.whole.addEventListener('pointerdown', (e) => { p.whole.setPointerCapture(e.pointerId); if (phase === 'on') choose(d); seek(e); });
    p.whole.addEventListener('pointermove', (e) => { if (e.buttons) seek(e); });
  });
  // Space is for playing, so a button that was clicked doesn't keep it.
  top.addEventListener('click', (e) => { if (e.detail) (document.activeElement as HTMLElement | null)?.blur(); });

  // ---- the menus ----

  function closeMenu(): void {
    clearTimeout(trying);
    letGo();
    menu.className = 'menu center';
    go('on');
  }

  /** The music carries on behind it, so that you can hear each one on what you are playing. */
  let trying = 0;
  function chooseEffects(): void {
    letGo();
    keys.clear();
    void sound!.resume();
    go('on');
    menu.className = 'menu center music';
    menu.hidden = false;
    showEffects(menu, assigned, (slot, e) => {
      assigned[slot] = e;
      saveEffects(assigned);
      scene.label(assigned);
      clearTimeout(trying);
      letGo();
      press(slot, true);
      trying = window.setTimeout(() => press(slot, false), D.effects.tryS * 1000);
    }, closeMenu);
  }

  function chooseMusic(d: Side): void {
    letGo();
    keys.clear();
    menu.className = 'menu center music';
    menu.hidden = false;
    showChooser(menu, LETTERS[d], (t) => { closeMenu(); void put(d, t); }, closeMenu);
  }

  function setPaused(on: boolean): void {
    if (phase === 'start' || on === (phase === 'paused')) return;
    keys.clear();
    letGo();
    if (!on) { void sound!.resume(); closeMenu(); return; }
    void sound!.pause();
    go('paused');
    menu.className = 'menu center';
    const row = document.createElement('div');
    row.className = 'row';
    row.append(...settingsButtons(applySettings));
    menu.replaceChildren(heading('Paused'), button('Carry on', () => setPaused(false), true), button('Effects buttons', chooseEffects), ...handsChoice(), row, button('Quit', toGames));
  }
  const effectsButton = button('Effects', () => { if (phase === 'on' && !menu.hidden && menu.querySelector('.effects')) closeMenu(); else chooseEffects(); });
  effectsButton.classList.add('to-effects');
  effectsButton.addEventListener('click', (e) => { if (e.detail) effectsButton.blur(); }); // so that Space still plays
  stage.append(effectsButton, pauseButton(() => setPaused(true)));

  function applySettings(): void {
    const s = loadSettings();
    if (sound) sound.muted = s.muted;
    scene.still = s.reducedMotion;
  }

  function handsChoice(): HTMLElement[] {
    const size = line('');
    const check = () => {
      resize();
      size.textContent = kind === 'sim' ? 'Drag everything with the mouse. Space plays, C is the cue, A and B choose the record, S is sync, and the arrow keys work the crossfader and volume.'
        : !wantsPrinted() ? 'Touch the deck on the screen with your fingers.'
          : surface.clientWidth < D.needsMm * scale.pxPerMm ? 'This screen is too narrow for the Deckbit. It needs a tablet of about 10.5 inches or more, held upright.' : 'Line your Deckbit up with the outline at the bottom, push both clamps in and tighten the screws.';
    };
    check();
    return [...(kind === 'touch' ? [options('Play with', HANDS, (h) => (h === 'deck' ? 'Deckbit' : 'Fingers'), () => hands, (h) => { hands = h; save('deck.hands', h); check(); })] : []), size];
  }

  /** Browsers only allow sound after a tap, so this is called from one. */
  async function begin(): Promise<void> {
    sound ??= new DeckSound(loadSettings().muted);
    void sound.resume();
    applySettings();
    try {
      await sound.ready;
    } catch (e) {
      console.error(e);
      menu.replaceChildren(heading('Beat Deck'), line('The decks could not start. They need an up to date browser, and an address that starts with https.'), button('Quit', toGames));
      return;
    }
    closeMenu();
    for (const d of BOTH) if (!tracks[d]) void put(d, RECORD_BOX[d]!);
  }

  // ---- touches, the mouse and the keyboard ----

  new TouchSource(surface).onFrame((f) => { if (phase === 'on' && menu.hidden) reader.handleFrame(f); });
  if (kind === 'sim') {
    let id = 0, down = false;
    const send = (e: PointerEvent) => {
      const box = surface.getBoundingClientRect();
      reader.handleFrame({ t: e.timeStamp, kind: down ? 'move' : 'end', touches: down ? [{ id, x: e.clientX - box.left, y: e.clientY - box.top }] : [], changed: [id] });
    };
    surface.addEventListener('pointerdown', (e) => { if (phase !== 'on' || !menu.hidden) return; id++; down = true; surface.setPointerCapture(e.pointerId); send(e); });
    surface.addEventListener('pointermove', (e) => { if (down) send(e); });
    for (const type of ['pointerup', 'pointercancel'] as const) surface.addEventListener(type, (e) => { down = false; send(e); });
  }
  const keys = new Set<string>();
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.repeat) { if (phase === 'on' && !menu.hidden) closeMenu(); else setPaused(phase !== 'paused'); return; }
    const onButton = !!(e.target as HTMLElement).closest?.('button, a, input');
    if (phase !== 'on' || !menu.hidden || e.metaKey || e.ctrlKey || (onButton && e.key === ' ')) return;
    if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === ' ') press('play', true);
    else if (k === 'c') press('cue', true);
    else if (k === 'e') press('fx1', true);
    else if (k === 'r') press('fx2', true);
    else if (k === 'a' || k === 'b') choose(k === 'a' ? 0 : 1);
    else if (k === 's' && canSync()) setSync(mixer.active, !state(mixer.active).sync);
    else keys.add(e.key);
  });
  addEventListener('keyup', (e) => { keys.delete(e.key); const k = e.key.toLowerCase(); if (k === 'c') press('cue', false); else if (k === 'e') press('fx1', false); else if (k === 'r') press('fx2', false); });
  addEventListener('blur', () => { keys.clear(); letGo(); });

  // ---- every frame ----

  const canSync = () => BOTH.every((d) => sound?.records[d]?.beat);
  const show = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };

  function showPanel(d: Side, now: number): void {
    const p = panels[d], r = sound?.records[d] ?? null, t = tracks[d], s = r ? state(d, now) : null;
    p.el.toggleAttribute('data-active', d === mixer.active);
    p.letter.setAttribute('aria-pressed', String(d === mixer.active));
    show(p.title, loading[d] ? 'Getting it ready…' : t?.title ?? 'No music yet');
    const change = s ? Math.round((s.rate - 1) * 1000) / 10 : 0;
    show(p.about, wrong[d] || (r && s && t ? [t.artist, r.bpm ? `${(Math.round(r.bpm * s.rate * 10) / 10).toFixed(1)} BPM` : 'No steady beat', change ? `${change > 0 ? '+' : ''}${change.toFixed(1)}%` : '', `${clock((r.length - s.at) / r.rate)} left`].filter(Boolean).join(' · ') : ''));
    p.el.toggleAttribute('data-wrong', wrong[d] !== '');
    p.sync.disabled = !canSync();
    p.sync.setAttribute('aria-pressed', String(s?.sync ?? false));
    p.whole.toggleAttribute('data-empty', !r);
    p.whole.style.setProperty('--at', `${r && s ? (s.at / r.length) * 100 : 0}%`);
    show(p.times[0]!, clock(r && s ? s.at / r.rate : 0));
    show(p.times[1]!, clock(r ? r.length / r.rate : 0));
  }

  /** One thing at a time to try, until they have tried them all. */
  function tipNow(playing: readonly boolean[]): string {
    if (phase !== 'on' || BOTH.some((d) => loading[d])) return '';
    if (!done.play) return 'Press play on the deck';
    if (!done.choose) return 'Press A/B, and the deck works the other record';
    if (!playing[0] || !playing[1]) return done.cross ? '' : 'Play both records together';
    if (!done.sync) return 'Tap Sync to line up the beats';
    if (!done.cross) return 'Slide the crossfader from one to the other';
    return '';
  }

  let last = performance.now(), hype = 0.2, dance = 0;
  function frame(dt: number, now: number): void {
    if (phase === 'on' && sound) useDeck(dt);
    for (const d of BOTH) showPanel(d, now);
    const idle = { at: 0, v: 0, playing: false, preview: false, rate: 1, cue: 0, sync: false };
    const states = [sound ? state(0, now) : idle, sound ? state(1, now) : idle] as const, records = sound?.records ?? ([null, null] as const);
    const cross = reader.slides.cross.level, loud = BOTH.map((d) => (states[d].playing ? side(d ? 1 - cross : cross) * mixer.decks[d].volume : 0));
    show(tip, tipNow(states.map((s) => s.playing)));
    // Everybody dances to the louder one.
    const lead: Side = loud[1]! > loud[0]! ? 1 : 0, r = records[lead];
    if (loud[lead]! > 0.05 && r?.beat) dance = (states[lead].at - r.first) / r.beat; else dance += dt * 0.8;
    const levels = sound?.running ? sound.levels(28) : Array.from({ length: 28 }, (_, i) => 0.25 + 0.15 * Math.sin(now / 600 + i * 0.7));
    const wants = Math.min(1, 0.15 + 0.6 * Math.max(...loud) + 0.25 * Math.min(...loud));
    hype += (wants - hype) * Math.min(1, dt * 1.5);
    const settings = { ...mixer.decks[mixer.active] };
    if (states[mixer.active].sync) settings.tempo = Math.min(1, Math.max(0, 0.5 + (states[mixer.active].rate - 1) / (2 * M.tempoRange)));
    scene.draw({ records, states, active: mixer.active, settings, cross, levels, beat: dance, hype, using }, reader, now / 1000);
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

  scene.label(assigned);
  resize();
  applySettings();
  menu.replaceChildren(
    heading('Beat Deck'),
    line('Put a record on each deck, play them together and mix from one to the other. There is no score and nothing to get wrong.'),
    ...handsChoice(), button('Start', () => { void begin(); }, true), button('Quit', toGames),
  );
  loop();
  stage.toggleAttribute('data-drawn', true);
}

saveForOffline('../../');
const root = document.querySelector<HTMLElement>('#app')!;
start(root).catch((e: unknown) => {
  console.error(e);
  root.innerHTML = '<div class="beat"><section class="menu center"><p>Beat Deck could not start. It needs a browser with WebGL.</p><a class="button" href="../">Back to the games</a></section></div>';
});
