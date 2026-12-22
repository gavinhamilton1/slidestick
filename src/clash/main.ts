// The website doesn't let pages build code from text, and this does without it.
import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import { CONFIG } from '../config';
import { audio } from '../game/audio';
import { slidestick } from '../piece';
import type { Level } from '../showdown/bot';
import { other, seeded, SIDE_NAMES, sideOf, type Pick, type Side } from '../showdown/world';
import { inputKind, loadScale } from '../ui/input';
import { button, choice, line, options } from '../ui/menuParts';
import { loadSettings, settingsButtons } from '../ui/settings';
import { ShowdownInput } from '../ui/showdownInput';
import { save } from '../ui/storage';
import '../ui/style.css';
import { choose } from './bot';
import { TeamCards } from './cards';
import { CAST } from './cast';
import { Charge } from './charge';
import './clash.css';
import { introCard, overText } from './intro';
import { pictureUrl, Pictures } from './pictures';
import { ClashScene } from './scene';
import { ClashSound } from './sound';
import { ClashWorld } from './world';

const C = CONFIG.clash, S = CONFIG.showdown;
const SIDES = [0, 1] as const;
const LEVEL_NAMES: Record<Level, string> = { easy: 'Easy', normal: 'Medium', hard: 'Hard' };
type Phase = 'menu' | 'pick' | 'clash' | 'letgo';
type Pair<T> = [T, T];

async function start(root: HTMLElement): Promise<void> {
  root.innerHTML = `
    <div class="clash" data-phase="menu">
      <div class="field"><div class="surface" aria-label="Portal Clash board"></div><p class="says" aria-live="polite"></p></div>
      <div class="teams"></div>
      <section class="menu center small"></section>
    </div>`;
  const stage = root.querySelector<HTMLElement>('.clash')!, surface = root.querySelector<HTMLElement>('.surface')!;
  const field = root.querySelector<HTMLElement>('.field')!, says = root.querySelector<HTMLElement>('.says')!, menu = root.querySelector<HTMLElement>('.menu')!;
  menu.append(line('Getting the battlefield ready…'));

  const params = new URLSearchParams(location.search), debug = params.has('debug');
  const speed = params.has('fast') ? 12 : 1; // tests don't wait to watch
  const seed = Number(params.get('seed'));
  const random = seed ? seeded(seed) : Math.random;
  const kind = inputKind(), touch = kind === 'touch', { pxPerMm } = loadScale(kind, slidestick);

  const app = new Application();
  const [pictures] = await Promise.all([Pictures.load(), app.init({
    preference: 'webgl', // the lens is only written for WebGL
    resizeTo: surface, autoDensity: true, antialias: true, autoStart: false, sharedTicker: false,
    resolution: Math.min(C.maxPixelRatio, devicePixelRatio || 1), background: '#070b16', powerPreference: 'high-performance',
  })]);
  app.ticker.stop();
  // Pixi listens to touches by default, which would get in the way of telling the pieces apart.
  app.renderer.events.setTargetElement(null as unknown as HTMLElement);
  surface.append(app.canvas);

  const sound = new ClashSound();
  const scene = new ClashScene(app, pictures, sound, touch ? S.pieceMm * pxPerMm : 170);
  const touches = touch ? new ShowdownInput(surface, pxPerMm) : null;
  const charge = new Charge();
  let world = new ClashWorld(random);
  let known = world; // what the screen shows, which only learns the result once the shots have landed
  scene.onLand = () => { known = world; };
  let phase: Phase = 'menu';
  let opponent = choice('clash.opponent', ['person', 'computer'] as const, 'computer');
  let level = choice<Level>('clash.level', ['easy', 'normal', 'hard'], 'easy');
  let length = choice('clash.length', ['one', 'three'] as const, 'three');
  let wins: Pair<number> = [0, 0]; // battles in this match
  let rounds = 0; // in the whole match
  let chosen: Pair<number | null> = [null, null]; // from the cards, for a finger or the mouse
  let locked: Pair<Pick | null> = [null, null]; // charged with the mouse, which can only hold one box at a time
  let bot: Pick | null = null;
  let botWait = 0;
  let mouse: { side: Side; box: number } | null = null; // what the mouse is holding
  let news = '', newsFor = 0;
  let game = 0; // so an old round can't carry on into a new game

  const cards = SIDES.map((side) => new TeamCards(side, (id) => pickCard(side, id)));
  stage.querySelector('.teams')!.append(...cards.map((c) => c.el));

  const applySettings = () => {
    const s = loadSettings();
    sound.muted = audio.muted = s.muted;
    scene.calm = s.reducedMotion;
  };
  applySettings();
  const needed = () => (length === 'three' ? C.battles : 1);
  const matchWon = () => wins.some((n) => n >= needed());
  const isBot = (side: Side) => side === 1 && opponent === 'computer';

  function go(next: Phase): void {
    phase = next;
    stage.dataset.phase = next;
    menu.hidden = next !== 'menu';
  }

  function newRound(): void {
    known = world;
    charge.clear();
    locked = [null, null];
    mouse = null;
    news = '';
    for (const side of SIDES) {
      const can = world.choices(side);
      // With only one piece to play there is nothing to choose.
      chosen[side] = can.length === 1 ? can[0]! : null;
    }
    bot = opponent === 'computer' && !world.state.over ? choose(world, 1, level, random) : null;
    botWait = C.botWaitS[0] + random() * (C.botWaitS[1] - C.botWaitS[0]);
  }

  /** Another battle, in the same match unless somebody has won it. */
  function newGame(): void {
    game++;
    if (matchWon()) { wins = [0, 0]; rounds = 0; }
    showScore();
    world = new ClashWorld(random);
    scene.reset();
    newRound();
    sound.unlock();
    stage.toggleAttribute('data-people', opponent === 'person' && touch);
    go('pick');
    resize();
  }

  function showScore(): void {
    for (const side of SIDES) cards[side]!.score(wins[side]!, needed());
  }

  /** Leaves the match and goes back to the start. */
  function quit(): void {
    wins = [0, 0];
    rounds = 0;
    known = world = new ClashWorld(random);
    showScore();
    showMenu();
  }

  // ---- the menu ----

  function showMenu(): void {
    game++;
    const { over } = world.state, done = matchWon();
    scene.reset();
    charge.clear();
    sound.charge([0, 0]);
    const logo = new Image();
    logo.src = pictureUrl('logo');
    logo.alt = 'Showdown: Portal Clash';
    logo.className = 'logo';
    menu.classList.toggle('small', over !== null);
    menu.replaceChildren(logo);
    if (over) {
      const { title, text } = overText(over, done, needed()), h = document.createElement('h1');
      h.textContent = title;
      menu.append(h, line(text));
      if (needed() > 1) {
        const score = document.createElement('div');
        score.className = 'score';
        score.append(...SIDES.map((side) => {
          const box = document.createElement('div'), gems = document.createElement('span');
          gems.className = 'won';
          gems.innerHTML = Array.from({ length: needed() }, (_, i) => `<i data-won="${i < wins[side]!}"></i>`).join('');
          box.append(`${SIDE_NAMES[side]} ${wins[side]}`, gems);
          return box;
        }));
        menu.append(score);
        if (done) menu.append(line(`That took ${rounds} rounds.`));
      }
    } else menu.append(...introCard(touch));
    if (over && !done) {
      // Only the next battle matters in the middle of a match.
      menu.append(button('Next battle', newGame, true), button('Leave the match', quit));
      menu.scrollTop = 0;
      go('menu');
      return;
    }
    const box = document.createElement('div');
    box.className = 'choices';
    const levels = options('Computer', ['easy', 'normal', 'hard'] as const, (v) => LEVEL_NAMES[v], () => level, (v) => { level = v; save('clash.level', v); });
    levels.disabled = opponent !== 'computer';
    const settings = document.createElement('div');
    settings.className = 'row';
    settings.append(...settingsButtons(applySettings));
    box.append(options('Opponent', ['person', 'computer'] as const, (v) => (v === 'person' ? 'Person' : 'Computer'), () => opponent,
      (v) => { opponent = v; save('clash.opponent', v); levels.disabled = v !== 'computer'; }), levels,
      options('Length', ['one', 'three'] as const, (v) => (v === 'one' ? '1 battle' : 'Best of 3'), () => length, (v) => { length = v; save('clash.length', v); }), settings);
    menu.append(box, button(over ? 'Play again' : 'Start', newGame, true));
    if (over) menu.append(button('How to play', quit));
    const back = document.createElement('a');
    back.href = '../';
    back.textContent = 'All games';
    back.className = 'back';
    menu.append(back);
    menu.scrollTop = 0;
    go('menu');
  }
  const open = button('Menu', quit);
  open.classList.add('open');
  field.append(open);

  // ---- choosing and holding ----

  function whyNot(id: number): string {
    const { name } = CAST[id]!, side = sideOf(id);
    switch (world.whyNot(id)) {
      case 'out': return `The ${name} is out.`;
      case 'resting': return `The ${name} is resting this round.`;
      case 'home': return `The ${name} stays with the vault while the others can fight.`;
      case 'fight': return `The ${CAST[side === 0 ? 1 : 5]!.name} has to defend the crystal now.`;
      default: return '';
    }
  }
  function tell(text: string): void { news = text; newsFor = 2.5; }

  function pickCard(side: Side, id: number): void {
    if (phase !== 'pick' || isBot(side) || locked[side]) return;
    if (!world.canPick(side, id)) { tell(whyNot(id)); return; }
    chosen[side] = id;
    news = '';
  }

  if (!touches) {
    surface.addEventListener('pointerdown', (e) => {
      const r = surface.getBoundingClientRect(), at = scene.layout.anyBoxAt(e.clientX - r.left, e.clientY - r.top);
      if (!at || phase !== 'pick' || isBot(at.side) || locked[at.side]) return;
      if (chosen[at.side] === null) { tell(`${SIDE_NAMES[at.side]}, choose one of your cards first.`); return; }
      mouse = at;
      surface.setPointerCapture(e.pointerId);
    });
    for (const type of ['pointerup', 'pointercancel'] as const) surface.addEventListener(type, () => { mouse = null; });
    addEventListener('blur', () => { mouse = null; });
  }

  /** What each side has down in its boxes, and whether anything is down at all. */
  function held(now: number): { picks: Pair<Pick | null>; any: boolean } {
    const picks: Pair<Pick | null> = [locked[0], locked[1]];
    let any = false;
    if (mouse && chosen[mouse.side] !== null) picks[mouse.side] = { id: chosen[mouse.side]!, box: mouse.box };
    for (const h of touches?.holds(now) ?? []) {
      const at = scene.layout.anyBoxAt(h.x, h.y);
      if (!at || isBot(at.side)) continue;
      any = true;
      if (picks[at.side] || phase !== 'pick') continue;
      if (h.id !== null && sideOf(h.id) !== at.side) {
        const side = sideOf(h.id);
        tell(`The ${CAST[h.id]!.name} goes in one of ${SIDE_NAMES[side]}’s boxes.`);
        continue;
      }
      const id = h.id ?? chosen[at.side];
      if (id === null) { tell(`${SIDE_NAMES[at.side]}, tap a card first, or hold a printed piece in a box.`); continue; }
      if (!world.canPick(at.side, id)) { tell(whyNot(id)); continue; }
      chosen[at.side] = id;
      picks[at.side] = { id, box: at.box };
    }
    return { picks, any };
  }

  function message(): string {
    if (news) return news;
    const { fight } = world.state, busy = SIDES.map((side) => charge.who[side] !== null || locked[side] !== null);
    if (touch) {
      if (opponent === 'person') {
        if (busy[0] !== busy[1]) return `Waiting for ${SIDE_NAMES[busy[0] ? 1 : 0]}.`;
        return busy[0] ? '' : fight !== null ? `${SIDE_NAMES[fight]} attacks the ${CAST[fight === 0 ? 5 : 1]!.name}. Both hold a piece.` : 'Both hold a piece in one of your boxes.';
      }
      return busy[0] ? '' : fight === 0 ? 'Attack the Blocker! Hold a piece in one of your boxes.' : fight === 1 ? 'Defend the crystal! Hold your Guard in a box.' : 'Hold a piece in one of your boxes.';
    }
    const side: Side = locked[0] ? 1 : 0;
    if (busy[side]) return '';
    const who = opponent === 'person' ? `${SIDE_NAMES[side]}: ` : '';
    return chosen[side] === null ? `${who}${who ? 'c' : 'C'}hoose one of your cards.` : `${who}${who ? 'p' : 'P'}ress and hold one of your boxes.`;
  }

  function picking(dt: number, now: number): void {
    const { picks } = held(now);
    if (bot) {
      // It starts charging a moment after you do.
      if (charge.who[0]) botWait -= dt;
      if (botWait <= 0 && charge.who[0]) picks[1] = bot;
    }
    const ready = charge.hold(dt, picks);
    if (!touches) for (const side of SIDES) {
      if (isBot(side) || locked[side] || !charge.full(side)) continue;
      locked[side] = charge.who[side];
      mouse = null;
    }
    sound.charge(charge.level);
    if (!ready) return;
    known = world.clone();
    const round = world.play([charge.who[0]!, charge.who[1]!]), mine = game;
    rounds++;
    go('clash');
    void scene.play(round).then(() => {
      if (mine !== game) return;
      if (round.over) {
        if (round.over.winner !== null) wins[round.over.winner]++;
        showScore();
        showMenu();
        return;
      }
      newRound();
      go(touch ? 'letgo' : 'pick');
    });
  }
  const say = (text: string) => { if (says.textContent !== text) says.textContent = text; };

  /** A pick that the other person at the same mouse shouldn't see, or the computer's. */
  const secret = (side: Side) => isBot(side) || (!touch && opponent === 'person' && locked[side] !== null && locked[other(side)] === null);

  // ---- the loop ----

  function resize(): void {
    const { clientWidth: w, clientHeight: h } = stage;
    stage.toggleAttribute('data-ends', h > w * 1.2);
    app.resize();
    if (surface.clientWidth > 0 && surface.clientHeight > 0) {
      scene.resize(surface.clientWidth, surface.clientHeight);
      stage.toggleAttribute('data-facing', scene.layout.facing);
    }
  }
  new ResizeObserver(resize).observe(surface);

  const rate = debug ? field.appendChild(Object.assign(document.createElement('div'), { className: 'rate' })) : null;
  let last = performance.now(), usual = 1000 / 60, checked = last, simpler = 0, stepped = false;
  /** Less detail, a step at a time, until the screen keeps up. */
  function simplify(now: number, ms: number): void {
    usual += (Math.min(100, ms) - usual) * 0.03;
    if (now - checked < 2000 || simpler >= 3 || usual < C.slowFrameMs) return;
    checked = now;
    simpler++;
    scene.detail = 1 - simpler * 0.22;
    app.renderer.resolution = Math.max(1, app.renderer.resolution * 0.78);
    resize();
  }
  function frame(dt: number, now: number): void {
    if (newsFor > 0 && (newsFor -= dt) <= 0) news = '';
    if (phase === 'letgo') {
      // Whatever is still down from the last round doesn't count until it's let go.
      say('Now let go.');
      if (!held(now).any) go('pick');
    } else if (phase === 'pick') {
      picking(dt, now);
      say(message());
    }
    for (const side of SIDES) cards[side]!.update(known, secret(side) ? null : phase === 'clash' ? null : chosen[side], isBot(side));
    // The computer has made up its mind before you start.
    const who: Pair<Pick | null> = [charge.who[0], charge.who[1] ?? (phase === 'pick' ? bot : null)];
    scene.update(dt, { charge: charge.level, who, hidden: [secret(0), secret(1)], world: known });
    app.render();
  }
  const loop = () => {
    requestAnimationFrame(loop);
    if (stepped) return;
    const now = performance.now(), ms = now - last;
    last = now;
    if (document.hidden) return;
    simplify(now, ms);
    frame((Math.min(CONFIG.game.maxFrameMs, ms) / 1000) * speed, now);
    if (rate) rate.textContent = `${(1000 / usual).toFixed(0)} frames/s  ${scene.particles.count} particles  detail ${3 - simpler}/3  ${app.renderer.resolution.toFixed(1)}x`;
  };
  document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) sound.charge([0, 0]); });
  resize();
  quit();
  loop();
  if (debug) {
    Object.assign(window, { clash: {
      scene, charge, again: newRound, world: () => world, phase: () => phase,
      /** Stops the clock and moves it on by hand, to look at one moment. */
      step: async (s: number) => {
        stepped = true;
        for (let t = 0; t < s - 1e-6; t += 1 / 60) {
          frame(1 / 60, performance.now());
          await new Promise((r) => setTimeout(r)); // lets one part of the show hand over to the next
        }
      },
    } });
  }
}

const root = document.querySelector<HTMLElement>('#app')!;
start(root).catch((e: unknown) => {
  console.error(e);
  root.innerHTML = '<main class="title"><p>This screen couldn’t start the graphics for Portal Clash. The other games still work.</p></main>';
});
