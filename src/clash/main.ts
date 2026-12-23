// The website doesn't let pages build code from text, and this does without it.
import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import { CONFIG } from '../config';
import { audio } from '../game/audio';
import { slidestick } from '../piece';
import type { Level } from './bot';
import { other, ROSTER, seeded, SIDE_NAMES, teamOf, type Pick, type Side } from './pieces';
import { inputKind, loadScale } from '../ui/input';
import { button, choice, line, options, pauseButton } from '../ui/menuParts';
import { saveForOffline } from '../ui/pwa';
import { loadSettings, settingsButtons } from '../ui/settings';
import { HoldInput } from './input';
import { save } from '../ui/storage';
import '../ui/style.css';
import { choose } from './bot';
import { TeamCards } from './cards';
import { FIGURES, SETS, type SetName } from './cast';
import { Charge } from './charge';
import './clash.css';
import { introCard, overText, type Hands } from './intro';
import { Look } from './look';
import { pictureUrl, Pictures } from './pictures';
import { ClashScene, type Spot } from './scene';
import { ClashSound } from './sound';
import { ClashWorld, CRYSTAL, type Round } from './world';

const C = CONFIG.clash;
const SIDES = [0, 1] as const;
const LEVEL_NAMES: Record<Level, string> = { easy: 'Easy', normal: 'Medium', hard: 'Hard' };
type Phase = 'menu' | 'pick' | 'clash' | 'letgo';
type Pair<T> = [T, T];
const HANDS = ['figures', 'fingers'] as const;
type Hand = (typeof HANDS)[number];

async function start(root: HTMLElement): Promise<void> {
  root.innerHTML = `
    <div class="clash" data-phase="menu">
      <div class="field"><div class="surface" aria-label="Portal Clash board"></div><p class="says" aria-live="polite"></p><p class="says-far" aria-live="polite"></p></div>
      <div class="teams"></div>
      <section class="menu center small"></section>
    </div>`;
  const stage = root.querySelector<HTMLElement>('.clash')!, surface = root.querySelector<HTMLElement>('.surface')!;
  const field = root.querySelector<HTMLElement>('.field')!, says = root.querySelector<HTMLElement>('.says')!, saysFar = root.querySelector<HTMLElement>('.says-far')!, menu = root.querySelector<HTMLElement>('.menu')!;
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
  const look = new Look(pictures);
  const scene = new ClashScene(app, pictures, sound, look, touch ? C.pieceMm * pxPerMm : 170);
  const touches = touch ? new HoldInput(surface, pxPerMm) : null;
  const charge = new Charge();
  let world = new ClashWorld(random);
  let known = world; // what the screen shows, which only learns the result once the shots have landed
  let shown: Round | null = null; // being played out
  scene.onLand = (side) => {
    const them = other(side), id = shown!.picks[them].id;
    known.state.pieces[id]!.defence = shown!.after[them];
  };
  let phase: Phase = 'menu';
  let paused = false;
  let opponent = choice('clash.opponent', ['person', 'computer'] as const, 'computer');
  let level = choice<Level>('clash.level', ['easy', 'normal', 'hard'], 'easy');
  let length = choice('clash.length', ['one', 'three'] as const, 'three');
  // What each seat plays with on a touchscreen: printed pieces, or fingers and the cards.
  const hands: Pair<Hand> = [choice<Hand>('clash.hands0', HANDS, 'figures'), choice<Hand>('clash.hands1', HANDS, 'figures')];
  // Against the computer the first set is yours, and with two people it is Teal's.
  for (const side of SIDES) look.sets[side] = choice<SetName>(`clash.set${side}`, SETS, look.sets[side]);
  let colour = choice<Side>('clash.colour', SIDES, 0); // yours, against the computer
  let wins: Pair<number> = [0, 0]; // battles in this match
  let rounds = 0; // in the whole match
  let chosen: Pair<number | null> = [null, null]; // from the cards, for a finger or the mouse
  let locked: Pair<Pick | null> = [null, null]; // charged with the mouse, which can only hold one box at a time
  let printed: Pair<Spot | null> = [null, null]; // where each side's printed piece is, or was when it was charged
  let bot: Pick | null = null;
  let botWait = 0;
  let mouse: { side: Side; box: number } | null = null; // what the mouse is holding
  let news: Pair<string> = ['', '']; // for each side
  const newsFor: Pair<number> = [0, 0];
  // Whose each printed base is, for when it's on the crystal and not in anybody's box: 1 to 4 and 5 to 8, until one of them turns up in a box.
  const owners = ROSTER.map(({ side }) => side);
  let game = 0; // so an old round can't carry on into a new game

  const cards = SIDES.map((side) => new TeamCards(side, look, (id) => pickCard(side, id)));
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
  /** Two people with the tablet between them, one at each end. */
  const table = () => opponent === 'person' && touch;
  const fingers = (side: Side) => touch && hands[side] === 'fingers';
  function playing(): Hands {
    if (!touch) return 'mouse';
    return opponent === 'computer' || hands[0] === hands[1] ? hands[0] : 'both';
  }

  function go(next: Phase): void {
    phase = next;
    paused = false;
    stage.removeAttribute('data-paused');
    stage.dataset.phase = next;
    menu.hidden = next !== 'menu';
  }

  function newRound(): void {
    known = world;
    charge.clear();
    locked = [null, null];
    mouse = null;
    printed = [null, null];
    news = ['', ''];
    for (const side of SIDES) {
      const can = world.choices(side);
      // With only one piece to play there is nothing to choose.
      chosen[side] = can.length === 1 ? can[0]! : null;
    }
    bot = opponent === 'computer' && !world.state.over ? choose(world, 1, level, random) : null;
    botWait = C.botWaitS[0] + random() * (C.botWaitS[1] - C.botWaitS[0]);
  }

  async function begin(): Promise<void> {
    sound.unlock(); // which only works straight from a tap
    await applyLook();
    if (phase === 'menu') newGame();
  }

  /** Another battle, in the same match unless somebody has won it. */
  function newGame(): void {
    game++;
    if (matchWon()) { wins = [0, 0]; rounds = 0; }
    if (rounds === 0) { met.clear(); ROSTER.forEach(({ side }, id) => { owners[id] = side; }); }
    showScore();
    world = new ClashWorld(random);
    scene.reset();
    newRound();
    sound.unlock();
    go('pick');
    resize();
  }

  let dressing = 0;
  /** Brings on the chosen figures in their colours, once their pictures are here. */
  async function applyLook(): Promise<void> {
    const mine = ++dressing;
    look.swapped = opponent === 'computer' && colour === 1; // two people can both have any figures, so Teal is always side 0
    await look.load();
    if (mine !== dressing) return; // something else has been chosen since
    sound.voices([look.figures(0).from === 'factory', look.figures(1).from === 'factory']);
    for (const side of SIDES) cards[side]!.dress();
    scene.dress();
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
    logo.alt = 'Portal Clash';
    logo.className = 'logo';
    menu.classList.toggle('small', over !== null);
    menu.replaceChildren(logo);
    if (over) {
      const { title, text } = overText(over, look, done, needed()), h = document.createElement('h1');
      h.textContent = title;
      menu.append(h, line(text));
      if (table()) {
        // The same again for the player at the other end.
        const far = document.createElement('div');
        far.className = 'far';
        far.setAttribute('aria-hidden', 'true');
        far.innerHTML = '<strong></strong><span></span>';
        far.querySelector('strong')!.textContent = title;
        far.querySelector('span')!.textContent = text;
        menu.prepend(far);
      }
      if (needed() > 1) {
        const score = document.createElement('div');
        score.className = 'score';
        score.append(...SIDES.map((side) => {
          const box = document.createElement('div'), gems = document.createElement('span');
          box.dataset.colour = look.ink(side).key;
          gems.className = 'won';
          gems.innerHTML = Array.from({ length: needed() }, (_, i) => `<i data-won="${i < wins[side]!}"></i>`).join('');
          box.append(`${look.name(side)} ${wins[side]}`, gems);
          return box;
        }));
        menu.append(score);
        if (done) menu.append(line(`That took ${rounds} rounds.`));
      }
    } else menu.append(...introCard(look, playing()));
    if (over && !done) {
      // Only the next battle matters in the middle of a match.
      menu.append(button('Next battle', () => { void begin(); }, true), button('Leave the match', quit));
      menu.scrollTop = 0;
      go('menu');
      return;
    }
    const box = document.createElement('div');
    box.className = 'choices';
    const levels = options('Computer', ['easy', 'normal', 'hard'] as const, (v) => LEVEL_NAMES[v], () => level, (v) => { level = v; save('clash.level', v); });
    const sets = SIDES.map((side) => {
      const set = options<SetName>('Figures', SETS, (v) => FIGURES[v].name, () => look.sets[side], (v) => { look.sets[side] = v; save(`clash.set${side}`, v); void redress(); });
      set.classList.add('sets');
      return set;
    });
    const mine = options<Side>('Your colour', SIDES, (v) => SIDE_NAMES[v], () => colour, (v) => { colour = v; save('clash.colour', v); void redress(); });
    const held = touch ? SIDES.map((seat) => options<Hand>('Play with', HANDS, (v) => (v === 'figures' ? 'Figures' : 'Fingers'), () => hands[seat]!,
      (v) => { hands[seat] = v; save(`clash.hands${seat}`, v); void redress(); })) : [];
    const only = () => {
      const alone = opponent === 'computer';
      levels.disabled = mine.disabled = !alone;
      const title = (set: HTMLElement, text: string) => { set.querySelector('legend')!.textContent = text; };
      sets.forEach((set, side) => {
        title(set, alone ? (side === 0 ? 'You play' : 'The computer plays') : `${SIDE_NAMES[side as Side]} plays`);
        // The leader of each set, in the colour it would have.
        const key = (alone ? colour === 1 : false) === (side === 0) ? 'orange' : 'teal';
        set.querySelectorAll('button').forEach((b, i) => {
          const { name, cast } = FIGURES[SETS[i]!];
          b.innerHTML = `<img data-colour="${key}" src="${pictures.url(`face-${cast.dragon.art}`, key)}" alt="" />${name}`;
        });
      });
      held.forEach((set, seat) => {
        set.hidden = seat === 1 && alone;
        title(set, alone ? 'Play with' : `${SIDE_NAMES[seat as Side]} plays with`);
      });
    };
    const redress = async () => {
      only();
      await applyLook();
      if (phase !== 'menu' || over) return;
      // The pictures on the card change too, but the buttons stay, so the keyboard keeps its place.
      for (const el of menu.querySelectorAll('.how, .cast, .rest-note')) el.remove();
      logo.after(...introCard(look, playing()));
    };
    only();
    const settings = document.createElement('div');
    settings.className = 'row';
    settings.append(...settingsButtons(applySettings));
    box.append(options('Opponent', ['person', 'computer'] as const, (v) => (v === 'person' ? 'Person' : 'Computer'), () => opponent,
      (v) => { opponent = v; save('clash.opponent', v); void redress(); }), levels, ...sets, mine, ...held,
      options('Length', ['one', 'three'] as const, (v) => (v === 'one' ? '1 battle' : 'Best of 3'), () => length, (v) => { length = v; save('clash.length', v); }), settings);
    menu.append(box, button(over ? 'Play again' : 'Start', () => { void begin(); }, true));
    if (over) menu.append(button('How to play', quit));
    const back = document.createElement('a');
    back.href = '../';
    back.textContent = 'All games';
    back.className = 'back';
    menu.append(back);
    menu.scrollTop = 0;
    go('menu');
  }

  /** Everything stops, even in the middle of a shot, and carries on from there. */
  function setPaused(on: boolean): void {
    if (phase === 'menu') return;
    paused = on;
    stage.toggleAttribute('data-paused', on);
    menu.hidden = !on;
    mouse = null;
    (document.activeElement as HTMLElement | null)?.blur();
    if (!on) return;
    sound.charge([0, 0]);
    const h = document.createElement('h1'), settings = document.createElement('div');
    h.textContent = 'Paused';
    settings.className = 'row';
    settings.append(...settingsButtons(applySettings));
    menu.classList.add('small');
    menu.replaceChildren(h, button('Resume', () => setPaused(false), true), button('Change match', quit), settings, button('Quit', () => { location.href = '../'; }));
  }
  field.append(pauseButton(() => setPaused(true)));
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && !e.repeat) setPaused(!paused); });

  // ---- choosing and holding ----

  function whyNot(id: number): string {
    const { name } = look.champion(id), left = world.state.rest[id]!;
    switch (world.whyNot(id)) {
      case 'out': return `The ${name} is out.`;
      case 'resting': return `The ${name} is ${look.rest(ROSTER[id]!.side).toLowerCase()} for ${left === 1 ? 'this round' : `${left} rounds`}.`;
      default: return '';
    }
  }
  const blockedBox = 'That box is blocked!';
  /** Why a side can't put a piece on the crystal now, or nothing if it can. */
  function notCrystal(side: Side, id: number): string {
    if (onCrystal(other(side))) return `${look.name(other(side))} is on the crystal!`;
    if (world.hasCrystal(id)) return '';
    const { name } = look.champion(id), { dragon, hero } = look.figures(side).cast;
    return world.state.used[id] ? `The ${name} has had its crystal shot!` : `Only the ${dragon.name} and the ${hero.name} can use the crystal!`;
  }
  /** There is only room for one, so whoever gets there first has it. The computer chooses before you do. */
  function onCrystal(side: Side): boolean {
    return [charge.who[side], locked[side], isBot(side) ? bot : null].some((p) => p?.box === CRYSTAL);
  }
  /** Tells a player something, or everyone if they share one end. */
  function tell(side: Side, text: string): void {
    for (const s of table() ? [side] : SIDES) { news[s] = text; newsFor[s] = 2.5; }
  }

  function pickCard(side: Side, id: number): void {
    if (phase !== 'pick' || isBot(side) || locked[side]) return;
    if (!world.canPick(side, id)) { tell(side, whyNot(id)); return; }
    chosen[side] = id;
    if (table()) news[side] = '';
    else news = ['', ''];
  }

  if (!touches) {
    surface.addEventListener('pointerdown', (e) => {
      const r = surface.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const at = scene.boxAt(x, y) ?? (scene.onCrystal(x, y) ? { side: (locked[0] ? 1 : 0) as Side, box: CRYSTAL } : null);
      if (!at || phase !== 'pick' || isBot(at.side) || locked[at.side]) return;
      if (world.state.blocked[at.side] === at.box) { tell(at.side, blockedBox); return; }
      if (chosen[at.side] === null) { tell(at.side, `${look.name(at.side)}, choose one of your cards first.`); return; }
      const no = at.box === CRYSTAL ? notCrystal(at.side, chosen[at.side]!) : '';
      if (no) { tell(at.side, no); return; }
      mouse = at;
      surface.setPointerCapture(e.pointerId);
    });
    for (const type of ['pointerup', 'pointercancel'] as const) surface.addEventListener(type, () => { mouse = null; });
    addEventListener('blur', () => { mouse = null; });
  }

  /** A base in somebody's box is theirs, and so is the rest of its half. The other half is the other player's. Any that have been seen stay as they were. */
  const met = new Set<number>();
  function learn(id: number, side: Side): void {
    met.add(id);
    owners.forEach((_, n) => { if (n === id || !met.has(n)) owners[n] = ROSTER[n]!.side === ROSTER[id]!.side ? side : other(side); });
  }

  /** What each side has down in its boxes or on the crystal, and whether anything is down at all. */
  function held(now: number): { picks: Pair<Pick | null>; any: boolean; pieces: Pair<Spot | null> } {
    const picks: Pair<Pick | null> = [locked[0], locked[1]];
    const pieces: Pair<Spot | null> = [null, null];
    let any = false;
    if (mouse && chosen[mouse.side] !== null) picks[mouse.side] = { id: chosen[mouse.side]!, box: mouse.box };
    const people = SIDES.filter((side) => !isBot(side));
    const bare = (x: number, y: number) => {
      const at = scene.boxAt(x, y);
      return at ? fingers(at.side) : scene.onCrystal(x, y) && people.every(fingers);
    };
    /** Who is holding something on the crystal. */
    const whose = (id: number | null, x: number, y: number): Side | null => {
      if (people.length === 1) return people[0]!;
      if (id !== null) return hands[0] === hands[1] ? owners[id]! : hands[0] === 'figures' ? 0 : 1;
      const free = people.filter((side) => !picks[side] && chosen[side] !== null), already = free.find((side) => charge.who[side]?.box === CRYSTAL);
      if (already !== undefined) return already;
      const can = free.filter((side) => world.hasCrystal(chosen[side]!)), maybe = can.length ? can : free;
      // If it could be either of them, it's whoever is nearer.
      return maybe.length > 1 ? scene.nearer(x, y) : maybe[0] ?? null;
    };
    const down = (touches?.holds(now, bare) ?? []).map((h) => ({ h, box: scene.boxAt(h.x, h.y) }));
    down.sort((a, b) => Number(!a.box) - Number(!b.box)); // the crystal last, once we know who is in their boxes
    for (const { h, box } of down) {
      const middle = !box && scene.onCrystal(h.x, h.y), side = middle ? whose(h.id, h.x, h.y) : null;
      if (middle) any = true;
      if (middle && side === null) {
        if (phase === 'pick') for (const s of people) if (!picks[s]) tell(s, fingers(s) ? 'Tap a card first!' : 'Tap a card first, or hold a printed piece here.');
        continue;
      }
      const at = box ?? (side === null ? null : { side, box: CRYSTAL });
      if (!at || isBot(at.side)) continue;
      any = true;
      if (box && h.id !== null) learn(h.id, at.side);
      if (h.id !== null) pieces[at.side] = { x: h.x, y: h.y };
      if (picks[at.side] || phase !== 'pick') continue;
      if (world.state.blocked[at.side] === at.box) { tell(at.side, blockedBox); continue; }
      // Every set can be printed on any base, so a piece is known by its job and belongs to the box it's in.
      const id = h.id === null ? chosen[at.side] : teamOf(at.side).find((n) => ROSTER[n]!.kind === ROSTER[h.id!]!.kind)!;
      if (id === null) { tell(at.side, fingers(at.side) ? 'Tap a card first!' : `${look.name(at.side)}, tap a card first, or hold a printed piece in a box.`); continue; }
      if (!world.canPick(at.side, id)) { tell(at.side, whyNot(id)); continue; }
      const no = at.box === CRYSTAL ? notCrystal(at.side, id) : '';
      if (no) { tell(at.side, no); continue; }
      chosen[at.side] = id;
      picks[at.side] = { id, box: at.box };
    }
    return { picks, any, pieces };
  }

  /** Reminds a side that the piece it has chosen could go on the crystal. */
  function orCrystal(side: Side, or: string): string {
    return canCrystal(side) ? `${or} the crystal` : '';
  }
  function canCrystal(side: Side): boolean {
    const id = chosen[side]!;
    return id !== null && !onCrystal(other(side)) && world.canPick(side, id) && world.hasCrystal(id);
  }

  /** What a side needs to do next. If they share one end, both sides get the same. */
  function message(reader: Side): string {
    if (news[reader]) return news[reader];
    const busy = SIDES.map((side) => charge.who[side] !== null || locked[side] !== null);
    if (touch) {
      if (busy[reader]) return '';
      if (!fingers(reader)) return 'Hold a piece in a box!';
      return chosen[reader] === null ? 'Tap a card!' : `Hold a finger in a box${orCrystal(reader, ', or on')}!`;
    }
    const side: Side = locked[0] ? 1 : 0;
    if (busy[side]) return '';
    const who = opponent === 'person' ? `${look.name(side)}: ` : '';
    return chosen[side] === null ? `${who}${who ? 'c' : 'C'}hoose a card!` : `${who}${who ? 'p' : 'P'}ress and hold a box${orCrystal(side, ' or')}!`;
  }

  function picking(dt: number, now: number): void {
    const { picks, pieces } = held(now), me = 0;
    // A piece that flickers out for a moment is still there as long as its charge is.
    for (const side of SIDES) if (pieces[side] || !charge.who[side] || (picks[side] && !pieces[side])) printed[side] = pieces[side];
    if (bot) {
      // It starts charging a moment after you do.
      if (charge.who[me]) botWait -= dt;
      if (botWait <= 0 && charge.who[me]) picks[1] = bot;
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
    shown = round;
    void scene.play(round).then(() => {
      if (mine !== game) return;
      known = world;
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
  const sized = new Map<HTMLElement, string>();
  /** Instructions are as big as they can be in the space between the boxes. */
  const write = (says: HTMLElement, text: string) => {
    const { w, h, size } = scene.room, now = `${text} ${w} ${h}`;
    if (now === sized.get(says)) return;
    sized.set(says, now);
    if (text) {
      says.style.width = `${w}px`;
      says.style.fontSize = `${Math.max(CONFIG.clash.saysMinPx, Math.min(size * CONFIG.clash.saysSize, Math.sqrt((w * h) / text.length) * 0.95))}px`;
    }
    if (says.textContent === text) return;
    says.textContent = text;
    says.classList.remove('pop');
    void says.offsetWidth; // so that the animation starts again
    says.classList.toggle('pop', !scene.still);
  };
  const say = (text: (reader: Side) => string) => {
    write(says, text(0));
    write(saysFar, table() ? text(1) : '');
  };

  /** A pick that the other person at the same mouse shouldn't see, or the computer's. */
  const secret = (side: Side) => isBot(side) || (!touch && opponent === 'person' && locked[side] !== null && locked[other(side)] === null);

  // ---- the loop ----

  function resize(): void {
    const { clientWidth: w, clientHeight: h } = stage;
    scene.table = table();
    stage.toggleAttribute('data-people', table());
    stage.toggleAttribute('data-ends', table() || h > w * 1.2);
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
    for (const side of SIDES) if (newsFor[side] > 0 && (newsFor[side] -= dt) <= 0) news[side] = '';
    if (phase === 'letgo') {
      // Whatever is still down from the last round doesn't count until it's let go.
      say((reader) => (fingers(reader) ? 'Lift your finger!' : 'Remove your pieces!'));
      if (!held(now).any) go('pick');
    } else if (phase === 'pick') {
      picking(dt, now);
      say(message);
    }
    for (const side of SIDES) cards[side]!.ask(phase === 'pick' && fingers(side) && !isBot(side) && chosen[side] === null, scene.still);
    for (const side of SIDES) cards[side]!.update(known, secret(side) ? null : phase === 'clash' ? null : chosen[side], isBot(side));
    // The computer has made up its mind before you start.
    const who: Pair<Pick | null> = [charge.who[0], charge.who[1]];
    if (bot && phase === 'pick') who[1] ??= bot;
    scene.update(dt, { charge: charge.level, who, hidden: [secret(0), secret(1)], printed, world: known, offer: phase === 'pick' ? SIDES.find((side) => !isBot(side) && !locked[side] && !charge.who[side] && canCrystal(side)) ?? null : null });
    app.render();
  }
  const loop = () => {
    requestAnimationFrame(loop);
    if (stepped) return;
    const now = performance.now(), ms = now - last;
    last = now;
    if (document.hidden) return;
    if (paused) { app.render(); return; } // in case the screen has changed size
    simplify(now, ms);
    frame((Math.min(CONFIG.game.maxFrameMs, ms) / 1000) * speed, now);
    if (rate) rate.textContent = `${(1000 / usual).toFixed(0)} frames/s  ${scene.particles.count} particles  detail ${3 - simpler}/3  ${app.renderer.resolution.toFixed(1)}x`;
  };
  document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) sound.charge([0, 0]); });
  resize();
  await applyLook();
  quit();
  loop();
  if (debug) {
    Object.assign(window, { clash: {
      scene, charge, look, again: newRound, world: () => world, phase: () => phase,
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

saveForOffline('../../');
const root = document.querySelector<HTMLElement>('#app')!;
start(root).catch((e: unknown) => {
  console.error(e);
  root.innerHTML = '<main class="title"><p>This screen couldn’t start the graphics for Portal Clash. The other games still work.</p></main>';
});
