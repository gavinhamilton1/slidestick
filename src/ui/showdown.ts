import { CONFIG } from '../config';
import { SIDE_COLOURS } from '../ember/render';
import { audio } from '../game/audio';
import { Effects } from '../game/effects';
import type { GameEventType } from '../game/world';
import { slidestick } from '../piece';
import { campScore, draftPick, planTurn, type Level, type Plan, type Step } from '../showdown/bot';
import { drawShowdown, ShowdownLayout, type Floating, type Mark, type Spot } from '../showdown/render';
import {
  BENCH, KIND_NAMES, LASTING, OUT, POWER_HELP, POWER_NAMES, POWERS, ROSTER, ShowdownWorld, SIDE_NAMES,
  other, type Action, type Hit, type Power, type ShowdownEvent, type Side,
} from '../showdown/world';
import { BedrockInput } from './bedrockInput';
import { inputKind, loadScale } from './input';
import { prepareCanvas } from './labDraw';
import { button, choice, line, options } from './menuParts';
import { loadSettings, settingsButtons } from './settings';
import { save } from './storage';

const S = CONFIG.showdown;
const OPPONENTS = ['person', 'computer'] as const;
type Opponent = (typeof OPPONENTS)[number];
const LEVELS: readonly Level[] = ['easy', 'normal', 'hard'];
const LEVEL_NAMES: Record<Level, string> = { easy: 'Easy', normal: 'Medium', hard: 'Hard' };
type Phase = 'menu' | 'ready' | 'camp' | 'draft' | 'open' | 'playing' | 'paused' | 'over';

const SOUNDS: Partial<Record<ShowdownEvent, GameEventType>> = {
  chose: 'shield', swap: 'shield', hit: 'damage', shield: 'blocked', out: 'kill', heal: 'shield',
  power: 'fire', jump: 'hit', lightning: 'bossPhase', crumble: 'kill', won: 'won',
};

const RULES = [
  'Four against four. One fighter from each side is on the board, and the rest wait on the bench.',
  'On your turn you get one move and one action, in either order. A move is a walk, or a swap with someone from the bench. An action is an attack or a power card.',
  `A hit takes the attack away from the defence, with ${S.strongBonus} more if you are strong against them. Hills add attack, forests add defence and springs give life back. Dashed squares change at the end of the round.`,
  `Knock out all four to win, or have the most life left after ${S.rounds} rounds.`,
];

const pieceName = (id: number) => `${SIDE_NAMES[ROSTER[id]!.side]} ${KIND_NAMES[ROSTER[id]!.kind]}`;
const kindName = (id: number) => KIND_NAMES[ROSTER[id]!.kind];

interface Star { x: number; y: number; age: number }

export function mountShowdown(root: HTMLElement): () => void {
  root.innerHTML = `
    <div class="play ember showdown" data-turn="0">
      <header class="turn-bar">
        <strong></strong><p aria-live="polite"></p>
      </header>
      <canvas class="surface" aria-label="Showdown board"></canvas>
      <footer class="turn-bar team"></footer>
      <section class="menu center" hidden></section>
    </div>`;
  const stage = root.querySelector<HTMLElement>('.play')!;
  const canvas = root.querySelector('canvas')!;
  const menu = root.querySelector<HTMLElement>('.menu')!;
  const bar = root.querySelector<HTMLElement>('header')!;
  const teamBar = root.querySelector<HTMLElement>('footer')!;
  const who = bar.querySelector('strong')!, says = bar.querySelector('p')!;
  const abort = new AbortController();
  const params = new URLSearchParams(location.search);

  let opponent: Opponent = choice<Opponent>('showdown.opponent', OPPONENTS, 'computer');
  let level: Level = choice<Level>('showdown.level', LEVELS, 'easy');
  const kind = inputKind();
  const { pxPerMm, calibrated } = loadScale(kind, slidestick);
  let phase: Phase = 'menu';
  let phaseAge = 0;
  let resume: Phase = 'playing'; // where Carry on goes back to

  let world: ShowdownWorld;
  let layout = new ShowdownLayout(1, 1, S.columns, S.rows);
  let fx: Effects;
  let shown: Spot[] = [];
  let floating: Floating[] = [];
  let news = '';
  let plan: Plan | null = null;
  let botWait = 0;
  let doneFor = 0;
  let jumping: number | null = null; // the holder of a Pounce card being played
  let confirm: { action: Action; hit: Hit } | null = null;
  // The training camp and the cards.
  let stars: Star[] = [];
  let caught: [number, number] = [0, 0];
  let campSide: Side = 0;
  let campLeft = 0;
  let starClock = 0;
  let pool: Power[] = [];
  let picks: Side[] = [];
  let picked: Power | null = null;
  let draftNews: string[] = [];
  let openers: [number | null, number | null] = [null, null];

  const isBot = (side: Side) => opponent === 'computer' && side === 1;
  const isBotTurn = () => isBot(world.state.turn);
  const canPlay = () => phase === 'playing' && !isBotTurn() && !world.state.over && confirm === null;

  function newGame(): void {
    fx = new Effects(loadSettings().reducedMotion);
    const seed = Number(params.get('seed')) || Math.floor(Math.random() * 2 ** 31);
    world = new ShowdownWorld({ seed }, onEvent);
    shown = world.state.pieces.map(() => ({ x: 0, y: 0 }));
    floating = [];
    news = '';
    plan = null;
    jumping = null;
    confirm = null;
    caught = [0, 0];
    campSide = 0;
    stars = [];
    pool = [...POWERS];
    picks = [];
    picked = null;
    draftNews = [];
    openers = [null, null];
    resize();
    if (params.has('debug')) Object.assign(window, { showdownWorld: () => world, showdownLayout: () => layout, showdownStars: () => stars });
  }

  function go(next: Phase): void {
    phase = next;
    phaseAge = 0;
  }

  function onEvent(type: ShowdownEvent, cell: number, side: Side, piece?: number): void {
    const sound = SOUNDS[type];
    if (sound) audio.play(sound, 5);
    const at = cell >= 0 ? layout.middle(cell) : { x: layout.width / 2, y: layout.height / 2 };
    const all = Math.PI * 2, s = layout.square;
    const ours = piece === undefined ? '' : pieceName(piece);
    if (type === 'chose' || type === 'swap') {
      shown[piece!] = { ...at };
      fx.ring(at.x, at.y, s * 0.2, s * 0.5, 0.5, SIDE_COLOURS[side]);
      if (phase === 'playing') news = `The ${ours} comes on.`;
    }
    if (type === 'hit') { fx.shake = 1.5; fx.burst(at.x, at.y, 20, 0, all, s * 1.5, 0.5, '#ff6b6b'); }
    if (type === 'out') {
      fx.burst(at.x, at.y, 50, 0, all, s * 2.5, 0.9, SIDE_COLOURS[side]);
      news = `The ${ours} is knocked out, so the rest of its team gets ${S.rage} more attack.`;
    }
    if (type === 'shield') fx.ring(at.x, at.y, s * 0.55, s * 0.4, 0.6, '#8df3ff');
    if (type === 'heal' || type === 'spring') fx.ring(at.x, at.y, s * 0.2, s * 0.55, 0.7, '#7ee0a1');
    if (type === 'jump') shown[piece!] = { ...at };
    if (type === 'lightning') {
      fx.burst(at.x, at.y, 40, -Math.PI / 2, 1.2, s * 3, 0.6, '#ffd166');
      fx.shake = 2;
    }
    if (type === 'crumble') fx.burst(at.x, at.y, 14, 0, all, s, 0.7, '#6b5a40');
    if (type === 'won') fx.ring(at.x, at.y, s * 0.2, s * 3, 1.4, SIDE_COLOURS[side]);
  }

  // ---- the training camp ----

  function startCamp(side: Side): void {
    campSide = side;
    campLeft = S.camp.seconds;
    starClock = 0;
    stars = [];
    caught[side] = 0;
    go('camp');
  }

  function updateCamp(dt: number): void {
    campLeft -= dt;
    starClock -= dt;
    const r = Math.max(22, (S.camp.starMm / 2) * pxPerMm);
    if (starClock <= 0) {
      starClock = S.camp.starEveryS;
      const { width: w, height: h } = layout;
      stars.push({ x: r + Math.random() * Math.max(1, w - r * 2), y: r + Math.random() * Math.max(1, h - r * 2), age: 0 });
    }
    for (const star of stars) star.age += dt;
    stars = stars.filter((s) => s.age < S.camp.starLifeS);
    if (campLeft > 0) return;
    stars = [];
    if (campSide === 0 && !isBot(1)) { go('ready'); campSide = 1; return; }
    if (isBot(1)) caught[1] = campScore(level);
    startDraft();
  }

  function catchAt(x: number, y: number): void {
    const r = Math.max(22, (S.camp.starMm / 2) * pxPerMm) * 1.35;
    const star = stars.find((s) => Math.hypot(s.x - x, s.y - y) < r);
    if (!star) return;
    stars.splice(stars.indexOf(star), 1);
    caught[campSide]++;
    audio.play('shield', 3);
    fx.burst(star.x, star.y, 16, 0, Math.PI * 2, 160, 0.5, '#ffd166');
  }

  function drawCamp(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h } = layout;
    ctx.fillStyle = '#070b16';
    ctx.fillRect(0, 0, w, h);
    const r = Math.max(22, (S.camp.starMm / 2) * pxPerMm);
    for (const s of stars) {
      const grow = Math.min(1, s.age * 6), fade = Math.min(1, (S.camp.starLifeS - s.age) * 3);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.age);
      ctx.scale(r * grow, r * grow);
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2, k = i % 2 ? 0.45 : 1;
        ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k);
      }
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ---- the power cards ----

  function startDraft(): void {
    const first: Side = caught[0] > caught[1] ? 0 : caught[1] > caught[0] ? 1 : Math.random() < 0.5 ? 0 : 1;
    const second = other(first);
    // Taking turns, so the second player gets two in a row.
    picks = [first, second, second, first, first, second].slice(0, S.cardsEach * 2);
    draftNews = [caught[0] === caught[1] ? `Both caught ${caught[0]} stars, so ${SIDE_NAMES[first]} was picked to go first.`
      : `${SIDE_NAMES[0]} caught ${caught[0]} stars and ${SIDE_NAMES[1]} ${caught[1]}, so ${SIDE_NAMES[first]} picks first.`];
    go('draft');
    botDraft();
  }

  function give(power: Power, id: number): void {
    world.give(id, power);
    pool.splice(pool.indexOf(power), 1);
    picks.shift();
    picked = null;
    draftNews.push(`${SIDE_NAMES[ROSTER[id]!.side]} gave ${POWER_NAMES[power]} to the ${kindName(id)}.`);
    botDraft();
    if (picks.length === 0) startOpening();
    else menuFor = '';
  }

  function botDraft(): void {
    while (picks.length > 0 && isBot(picks[0]!)) {
      const { power, id } = draftPick(pool, picks[0]!);
      world.give(id, power);
      pool.splice(pool.indexOf(power), 1);
      picks.shift();
      draftNews.push(`The computer gave ${POWER_NAMES[power]} to its ${kindName(id)}.`);
    }
    if (picks.length === 0) startOpening();
  }

  function startOpening(): void {
    openers = [null, isBot(1) ? 4 + Math.floor(Math.random() * 4) : null];
    go('open');
  }

  function open(id: number): void {
    const side = ROSTER[id]!.side;
    openers[side] = id;
    if (openers[0] === null || openers[1] === null) { menuFor = ''; return; }
    world.start(openers[0], openers[1]);
    news = kind === 'touch' ? 'Put your first fighters on the board where they are shown.' : '';
    go('playing');
  }

  // ---- playing a turn ----

  function act(action: Action): void {
    const before = world.state.pieces.map((p) => p.life);
    news = '';
    jumping = null;
    if (!world.act(action)) return;
    world.state.pieces.forEach((p, i) => {
      const change = p.life - before[i]!;
      const at = p.at >= 0 ? layout.middle(p.at) : shown[i]!;
      if (change < 0) floating.push({ text: `−${-change}`, at, age: 0, colour: '#ff6b6b' });
      if (change > 0) floating.push({ text: `+${change}`, at, age: 0, colour: '#7ee0a1' });
    });
    if (action.type === 'power' && !news) {
      news = `The ${kindName(action.holder)} played ${POWER_NAMES[action.power]}.`;
    }
  }

  function ask(action: Action): void {
    const hit = world.preview(action);
    if (!hit) { act(action); return; }
    confirm = { action, hit };
    menuFor = '';
  }

  function moves(): Map<number, Mark> {
    const out = new Map<number, Mark>();
    if (!canPlay() || world.choosing) return out;
    if (jumping !== null) {
      for (const a of world.actions()) {
        if (a.type === 'power' && a.holder === jumping && a.power === 'jump' && a.to !== undefined) {
          const look = world.clone();
          look.state.pieces[world.fighter(world.state.turn)]!.at = a.to;
          out.set(a.to, { kind: 'jump', text: `−${look.hitOn(world.fighter(world.state.turn), world.fighter(other(world.state.turn))).damage}` });
        }
      }
      return out;
    }
    for (const to of world.moves()) out.set(to, { kind: 'go' });
    const them = world.fighter(other(world.state.turn));
    if (world.actions().some((a) => a.type === 'attack')) {
      out.set(world.state.pieces[them]!.at, { kind: 'attack', text: `−${world.hitOn(world.fighter(world.state.turn), them).damage}` });
    }
    return out;
  }

  function tap(cell: number): void {
    if (!canPlay() || cell < 0) return;
    const marks = moves();
    const mark = marks.get(cell);
    if (jumping !== null) {
      if (mark?.kind === 'jump') ask({ type: 'power', holder: jumping, power: 'jump', to: cell });
      else jumping = null;
      return;
    }
    if (mark?.kind === 'go') { news = ''; world.move(cell); return; }
    if (mark?.kind === 'attack') ask({ type: 'attack' });
  }

  let pressed = -1;
  function press(x: number, y: number): void {
    if (phase === 'camp') { catchAt(x, y); return; }
    pressed = layout.cellAt(x, y);
  }
  function release(x: number, y: number): void {
    if (pressed < 0) return;
    const cell = layout.cellAt(x, y), from = pressed;
    pressed = -1;
    const mine = world.fighter(world.state.turn);
    // Drag your fighter to a square, or tap one.
    if (cell !== from && mine >= 0 && world.state.pieces[mine]!.at === from) tap(cell);
    else if (cell === from) tap(cell);
  }

  const spot = (e: PointerEvent): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  const ours = (e: PointerEvent) => e.isPrimary && (kind === 'sim' || e.pointerType === 'mouse');
  canvas.addEventListener('pointerdown', (e) => { if (ours(e)) press(...spot(e)); }, { signal: abort.signal });
  canvas.addEventListener('pointerup', (e) => { if (ours(e)) release(...spot(e)); }, { signal: abort.signal });
  canvas.addEventListener('pointercancel', () => { pressed = -1; }, { signal: abort.signal });

  /** Printed pieces: put one down to bring it on or swap it in, and slide or lift the fighter to move. */
  const touches = kind !== 'touch' ? null : new BedrockInput(canvas, pxPerMm, {
    press, release, cancel: () => { pressed = -1; },
    landed(id) {
      if (!canPlay()) return;
      const p = world.state.pieces[id]!;
      if (p.side !== world.state.turn) return;
      if (world.canChoose(id)) { world.choose(id); return; }
      if (world.swaps().includes(id)) {
        const out = world.fighter(p.side);
        world.swap(id);
        news = `Take your ${KIND_NAMES[world.state.pieces[out]!.kind]} off, and put the ${kindName(id)} in its place.`;
      } else if (p.at === OUT) news = `The ${kindName(id)} is out of the game.`;
    },
    placed(id, x, y) {
      // Only the square it ends up in counts, so a piece put back where it was hasn't moved.
      if (!canPlay() || world.fighter(world.state.turn) !== id) return;
      const to = layout.cellAt(x, y);
      if (to === world.state.pieces[id]!.at || to < 0) return;
      if (jumping !== null || world.moves().includes(to)) tap(to);
      else news = world.state.moved ? `The ${kindName(id)} has already moved, so put it back.` : `The ${kindName(id)} can’t get there.`;
    },
  });

  function endTurn(): void {
    const before = news;
    news = '';
    jumping = null;
    world.endTurn();
    news ||= before;
    doneFor = 0;
  }

  function turnDone(): boolean {
    if (!canPlay() || world.choosing) return false;
    const moved = world.state.moved || (world.moves().length === 0 && world.swaps().length === 0);
    return moved && world.actions().length === 0;
  }

  function passTurn(dt: number): void {
    doneFor = turnDone() ? doneFor + dt : 0;
    if (doneFor >= S.passAfterS) endTurn();
  }

  // ---- bars ----

  const undo = button('Undo', () => { world.undo(); news = ''; jumping = null; });
  const end = button('End turn', endTurn);
  const pause = button('Menu', () => { resume = phase; go('paused'); });
  bar.append(undo, end, pause);
  const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };

  function message(): string {
    if (phase === 'ready') return '';
    if (phase === 'camp') return `${Math.max(0, Math.ceil(campLeft))} seconds left. ${caught[campSide]} stars caught.`;
    if (phase !== 'playing' && phase !== 'paused') return '';
    if (isBotTurn()) return news || 'The computer is thinking.';
    const { turn, moved, acted } = world.state;
    if (world.choosing) return `${news ? `${news} ` : ''}Choose who comes on next, from your cards below.`;
    if (jumping !== null) return 'Pounce: choose a lit square next to the other fighter.';
    const next = turnDone() ? 'Turn over, unless you undo.'
      : !moved && !acted ? 'Move, swap or attack, in any order.'
        : !moved ? 'Now you can still move or swap.'
          : world.actions().length > 0 ? 'Now attack or play a power card, or end your turn.' : 'End your turn.';
    const round = turn === 0 && !moved && !acted ? `Round ${world.state.round} of ${S.rounds}. ` : '';
    return `${news ? `${news} ` : ''}${round}${next}`;
  }

  let teamFor = '';
  /** The cards of the side to play, with what each of them can do now. */
  function updateTeam(): void {
    const side = phase === 'playing' || phase === 'paused' ? world.state.turn : 0;
    const usable = canPlay() ? world.actions() : [];
    const swaps = canPlay() ? world.swaps() : [];
    const key = phase === 'playing' || phase === 'paused'
      ? JSON.stringify([side, world.state.pieces, usable.length, swaps, world.choosing, canPlay(), jumping, world.state.rage])
      : '';
    if (key === teamFor) return;
    teamFor = key;
    teamBar.hidden = key === '';
    if (key === '') return;
    const cards = world.state.pieces.flatMap((p, id) => {
      if (p.side !== side) return [];
      const card = document.createElement('div');
      card.className = 'card';
      card.dataset.state = p.at === OUT ? 'out' : p.at >= 0 ? 'fighting' : 'bench';
      const title = document.createElement('strong');
      title.textContent = `${KIND_NAMES[p.kind]} ${p.life}/${p.max}`;
      const about = document.createElement('span');
      about.textContent = `Attack ${p.attack + world.state.rage[side] * S.rage}, defence ${p.defence}, strong against ${
        KIND_NAMES[S.cards[p.kind].strong as keyof typeof KIND_NAMES]}`;
      card.append(title, about);
      if (p.at === OUT) card.append(line('Knocked out'));
      else if (canPlay() && world.canChoose(id)) card.append(button('Bring on', () => { world.choose(id); news = ''; }, true));
      else if (swaps.includes(id)) card.append(button('Swap in', () => { news = ''; world.swap(id); }));
      else if (p.at >= 0) card.append(line('Fighting'));
      for (const power of new Set(p.powers)) {
        const b = button(POWER_NAMES[power], () => {
          if (power === 'jump') { jumping = jumping === id ? null : id; teamFor = ''; return; }
          ask({ type: 'power', holder: id, power });
        });
        b.title = POWER_HELP[power];
        b.disabled = !usable.some((a) => a.type === 'power' && a.holder === id && a.power === power);
        b.setAttribute('aria-pressed', String(jumping === id && power === 'jump'));
        card.append(b);
      }
      return [card];
    });
    if (!layout.strips) {
      // The other team, since its cards aren't beside the board.
      const them = document.createElement('div');
      them.className = 'card them';
      const title = document.createElement('strong');
      title.textContent = SIDE_NAMES[other(side)];
      them.append(title, ...world.state.pieces.flatMap((p) => (p.side === side ? []
        : [line(`${KIND_NAMES[p.kind]} ${p.at === OUT ? 'out' : `${p.life}/${p.max}`}${p.at >= 0 ? ', fighting' : ''}`)])));
      cards.push(them);
    }
    teamBar.replaceChildren(...cards);
  }

  function updateBars(): void {
    const playing = phase === 'playing' || phase === 'paused';
    const side = phase === 'camp' || phase === 'ready' ? campSide : playing || phase === 'over' ? world.state.over?.winner ?? world.state.turn : 0;
    set(who, phase === 'menu' || phase === 'draft' || phase === 'open' ? 'Showdown' : SIDE_NAMES[side]);
    set(says, message());
    undo.disabled = !canPlay() || !world.canUndo;
    end.disabled = !canPlay() || world.choosing;
    end.classList.toggle('primary', canPlay() && world.state.moved && world.state.acted);
    pause.disabled = phase !== 'playing' && phase !== 'camp';
    for (const [k, v] of Object.entries({ phase, turn: String(side) })) {
      if (stage.dataset[k] !== v) stage.dataset[k] = v;
    }
  }

  // ---- menus ----

  function sizes(): string {
    if (kind !== 'touch') return '';
    const mm = Math.round(layout.square / pxPerMm);
    return `The squares are ${mm} mm on this screen, and the printed pieces are ${S.pieceMm - 2} mm across.${
      calibrated ? '' : ' That is a guess until you calibrate in the Touch Lab.'}`;
  }

  /** The two cards side by side, Top Trumps style, before an attack is made. */
  function showdownCards(hit: Hit, action: Action): HTMLElement[] {
    const me = world.fighter(world.state.turn), them = world.fighter(other(world.state.turn));
    const row = document.createElement('div');
    row.className = 'cards';
    const card = (id: number, lines: string[]) => {
      const box = document.createElement('div');
      box.className = 'card';
      box.style.setProperty('--side', SIDE_COLOURS[ROSTER[id]!.side]);
      const title = document.createElement('strong');
      title.textContent = pieceName(id);
      box.append(title, ...lines.map(line));
      return box;
    };
    const p = world.state.pieces;
    const extras = [hit.hill && `hill +${S.hill}`, hit.rage && `team +${hit.rage}`, hit.boost > 0 && `power +${hit.boost}`,
      hit.boost < 0 && `double ${hit.boost}`].filter(Boolean);
    row.append(
      card(me, [`Attack ${hit.attack}`, extras.length ? `(${extras.join(', ')})` : '',
        hit.strong ? `Strong against ${kindName(them)} +${S.strongBonus}` : '', `Life ${p[me]!.life}`].filter(Boolean)),
      card(them, [`Defence ${hit.defence}`, hit.forest ? `(forest +${S.forest})` : '', hit.shield ? 'Shield up' : '',
        `Life ${p[them]!.life}`].filter(Boolean)),
    );
    const result = hit.damage >= p[them]!.life ? `The ${kindName(them)} would be knocked out.`
      : `The ${kindName(them)} would lose ${hit.damage}${hit.times > 1 ? ' over two hits' : ''}.`;
    const title = document.createElement('h1');
    title.textContent = action.type === 'attack' ? 'Attack?' : `${POWER_NAMES[action.power]}?`;
    return [title, row, line(hit.shield && hit.times === 1 ? 'The shield will stop this hit.' : result)];
  }

  let menuFor = '';
  function updateMenu(): void {
    const wanted = confirm ? 'confirm'
      : phase === 'over' && phaseAge < 1.6 ? '' : phase === 'playing' || phase === 'camp' ? '' : `${phase}:${picks.length}:${picked}:${openers}`;
    if (wanted === menuFor) return;
    menuFor = wanted;
    menu.hidden = wanted === '';
    const quit = button('Quit', () => { location.hash = ''; });
    const title = (text: string) => {
      const h = document.createElement('h1');
      h.textContent = text;
      return h;
    };
    if (confirm) {
      const { action, hit } = confirm;
      menu.replaceChildren(...showdownCards(hit, action),
        button(action.type === 'attack' ? 'Attack!' : 'Play it!', () => { confirm = null; act(action); }, true),
        button('Not yet', () => { confirm = null; jumping = null; }));
    } else if (phase === 'menu') {
      const levels = options('Computer', LEVELS, (v) => LEVEL_NAMES[v], () => level, (v) => { level = v; save('showdown.level', v); });
      levels.hidden = opponent === 'person';
      menu.replaceChildren(title('Showdown'), ...RULES.map(line),
        options('Opponent', OPPONENTS, (v) => (v === 'person' ? 'Person' : 'Computer'), () => opponent,
          (v) => { opponent = v; levels.hidden = v === 'person'; save('showdown.opponent', v); }),
        levels,
        ...(sizes() ? [line(sizes())] : []),
        button('Start', () => { newGame(); go('ready'); }, true), quit);
    } else if (phase === 'ready') {
      menu.replaceChildren(title(`${SIDE_NAMES[campSide]}: training camp`),
        line(`Catch as many stars as you can in ${S.camp.seconds} seconds by tapping them. Whoever catches the most picks the first power card, and everyone gets ${S.cardsEach}.`),
        button('Go!', () => startCamp(campSide), true),
        button('Skip the training', () => { if (isBot(1)) caught[1] = campScore(level); startDraft(); }));
    } else if (phase === 'draft') {
      const side = picks[0]!;
      if (picked) {
        const power = picked;
        menu.replaceChildren(title(`Who gets ${POWER_NAMES[power]}?`),
          line(LASTING.has(power) ? `That piece gets ${POWER_HELP[power].toLowerCase()} for the whole game.`
            : 'It can be played once, whether that piece is fighting or on the bench, unless it is knocked out first.'),
          ...world.state.pieces.flatMap((p, id) => (p.side !== side ? []
            : [button(`${KIND_NAMES[p.kind]}: attack ${p.attack}, defence ${p.defence}, life ${p.max}`, () => give(power, id))])),
          button('Choose another card', () => { picked = null; }));
      } else {
        menu.replaceChildren(title(`${SIDE_NAMES[side]} picks a power card`), ...draftNews.slice(-3).map(line),
          ...pool.map((power) => {
            const b = button(`${POWER_NAMES[power]}: ${POWER_HELP[power]}`, () => { picked = power; });
            b.className = 'power';
            return b;
          }));
      }
    } else if (phase === 'open') {
      const side: Side = openers[0] === null ? 0 : 1;
      menu.replaceChildren(title(`${SIDE_NAMES[side]}: who fights first?`),
        line(isBot(1) ? 'The computer has already chosen, without looking.' : `${SIDE_NAMES[other(side)]}, no peeking!`),
        ...world.state.pieces.flatMap((p, id) => (p.side !== side || p.at !== BENCH ? []
          : [button(`${KIND_NAMES[p.kind]}: attack ${p.attack}, defence ${p.defence}, life ${p.max}${
            p.powers.length ? `, ${p.powers.map((w) => POWER_NAMES[w]).join(', ')}` : ''}`, () => open(id))])));
    } else if (phase === 'paused') {
      menu.replaceChildren(title('Paused'), button('Carry on', () => go(resume), true),
        ...RULES.map(line), ...settingsButtons((s) => { fx.reducedMotion = s.reducedMotion; }),
        button('New game', () => { newGame(); go('menu'); }), quit);
    } else if (phase === 'over') {
      const { winner, why } = world.state.over!;
      menu.replaceChildren(title(winner === null ? 'A draw' : `${SIDE_NAMES[winner]} wins`),
        line(why === 'out' ? `All four ${SIDE_NAMES[other(winner ?? 0)]} pieces were knocked out.`
          : `After ${S.rounds} rounds ${SIDE_NAMES[0]} had ${world.lifeLeft(0)} life left and ${SIDE_NAMES[1]} ${world.lifeLeft(1)}.`),
        button('Play again', () => { newGame(); go('ready'); }, true),
        button('Change the game', () => { newGame(); go('menu'); }), quit);
    }
    menu.scrollTop = 0;
  }

  // ---- the computer ----

  function playBot(dt: number): void {
    botWait -= dt;
    if (botWait > 0) return;
    botWait = params.has('fast') ? 0.02 : S.bot.pauseS; // tests don't wait to watch it
    if (!plan) { plan = planTurn(world, level); return; }
    const step: Step | undefined = plan.shift();
    if (!step) { plan = null; endTurn(); return; }
    news = '';
    if (step.type === 'choose') world.choose(step.id);
    else if (step.type === 'move') world.move(step.to);
    else if (step.type === 'swap') world.swap(step.id);
    else {
      const them = world.fighter(other(world.state.turn));
      const life = world.state.pieces[them]?.life ?? 0;
      act(step);
      const lost = life - (world.state.pieces[them]?.life ?? 0);
      if (step.type === 'attack' && !news) news = `The computer hit your ${kindName(them)} for ${lost}.`;
    }
    if (kind === 'touch' && (step.type === 'move' || step.type === 'swap' || step.type === 'choose')) {
      news ||= `Move the computer’s ${kindName(world.fighter(1))} to match.`;
    }
  }

  // ---- loop ----

  function resize(): void {
    if (canvas.clientWidth < 1 || canvas.clientHeight < 1) return;
    const make = (strips: boolean) => new ShowdownLayout(canvas.clientWidth, canvas.clientHeight, world.state.columns, world.state.rows, strips);
    layout = make(true);
    // On a small screen the printed pieces need the room more than the cards do.
    if (kind === 'touch' && layout.square < S.pieceMm * pxPerMm) layout = make(false);
    teamFor = '';
    shown = world.state.pieces.map((p) => (p.at >= 0 ? layout.middle(p.at) : { x: 0, y: 0 }));
    if (fx) fx.rings = []; // they were placed for the old size
    menuFor = '';
  }

  let last = performance.now(), raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(CONFIG.game.maxFrameMs, now - last) / 1000;
    last = now;
    phaseAge += dt;
    if (phase === 'playing' && world.state.over) go('over');
    if (phase === 'camp') updateCamp(dt);
    if (phase === 'playing' && isBotTurn() && confirm === null) playBot(dt);
    else if (phase === 'playing') passTurn(dt);
    touches?.update(now);
    world.state.pieces.forEach((p, id) => {
      if (p.at < 0) return;
      const to = layout.middle(p.at), at = shown[id]!, k = 1 - Math.exp(-dt * 14);
      shown[id] = { x: at.x + (to.x - at.x) * k, y: at.y + (to.y - at.y) * k };
    });
    for (const f of floating) f.age += dt;
    floating = floating.filter((f) => f.age < 1.4);
    fx.update(dt);
    updateBars();
    updateTeam();
    updateMenu();
    const { ctx } = prepareCanvas(canvas);
    if (phase === 'camp' || phase === 'ready') {
      drawCamp(ctx);
      ctx.save();
      // Sparks from caught stars.
      for (const p of fx.particles) {
        if (!p.active) continue;
        ctx.globalAlpha = p.life / p.span;
        ctx.fillStyle = p.colour;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.restore();
    } else {
      drawShowdown(ctx, layout, world, fx, {
        clock: fx.reducedMotion ? 0 : now / 1000, shown, marks: moves(), floating,
        active: canPlay(),
      });
    }
  };
  newGame();
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  resize();
  loop();

  return () => {
    cancelAnimationFrame(raf);
    watch.disconnect();
    touches?.dispose();
    abort.abort();
  };
}
