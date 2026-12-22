import { CONFIG } from '../config';
import { SIDE_COLOURS } from '../ember/render';
import { audio } from '../game/audio';
import { Effects } from '../game/effects';
import type { GameEventType } from '../game/world';
import { slidestick } from '../piece';
import { choose, type Level } from '../showdown/bot';
import { drawShowdown, ShowdownLayout, type Floating, type Held, type Spot } from '../showdown/render';
import {
  guardOf, KIND_NAMES, other, ROSTER, ShowdownWorld, SIDE_NAMES, sideOf, teamOf,
  type Pick, type Round, type ShowdownEvent, type Side,
} from '../showdown/world';
import { inputKind, loadScale } from './input';
import { prepareCanvas } from './labDraw';
import { button, choice, line, options } from './menuParts';
import { loadSettings, settingsButtons } from './settings';
import { ShowdownInput } from './showdownInput';
import { save } from './storage';

const S = CONFIG.showdown;
const OPPONENTS = ['person', 'computer'] as const;
type Opponent = (typeof OPPONENTS)[number];
const LEVELS: readonly Level[] = ['easy', 'normal', 'hard'];
const LEVEL_NAMES: Record<Level, string> = { easy: 'Easy', normal: 'Medium', hard: 'Hard' };
type Phase = 'menu' | 'pick' | 'draw' | 'show' | 'paused' | 'over';

const SOUNDS: Partial<Record<ShowdownEvent, GameEventType>> = {
  hit: 'damage', out: 'kill', crystal: 'bossPhase', duel: 'shield', won: 'won',
};

const RULES = [
  'Each player has four pieces and three boxes on their side of the screen. Every round you both hold one piece in one of your boxes at the same time.',
  'Once you are both holding, a line is drawn from every box to a random box on the other side. If the line from your box ends on the box the other piece is in, you hit it and its defence goes down by your attack, and at 0 it is out.',
  `Every hit moves that piece a step towards the other side’s crystal, which is ${S.steps} steps away. When it gets there it has to fight the guard, and beating the guard takes the crystal and wins the game.`,
  'The scout is weak, but the round after you play it your line is sure to land, and it can’t go two rounds running. The guard stays home to look after the crystal until everyone else is out, and if a whole team is knocked out the other side wins.',
];

const kindName = (id: number) => KIND_NAMES[ROSTER[id]!.kind];
const pieceName = (id: number) => `${SIDE_NAMES[sideOf(id)]} ${kindName(id)}`;

export function mountShowdown(root: HTMLElement): () => void {
  root.innerHTML = `
    <div class="play ember showdown" data-turn="0">
      <header class="turn-bar">
        <strong></strong><p aria-live="polite"></p>
      </header>
      <canvas class="surface" aria-label="Showdown board"></canvas>
      <footer class="turn-bar team"><div class="half" data-side="0"></div><div class="half" data-side="1"></div></footer>
      <section class="menu center" hidden></section>
    </div>`;
  const stage = root.querySelector<HTMLElement>('.play')!;
  const canvas = root.querySelector('canvas')!;
  const menu = root.querySelector<HTMLElement>('.menu')!;
  const bar = root.querySelector<HTMLElement>('header')!;
  const teamBar = root.querySelector<HTMLElement>('footer')!;
  const halves = [...teamBar.querySelectorAll<HTMLElement>('.half')] as [HTMLElement, HTMLElement];
  const who = bar.querySelector('strong')!, says = bar.querySelector('p')!;
  const abort = new AbortController();
  const params = new URLSearchParams(location.search);
  const fast = params.has('fast'); // tests don't wait to watch

  let opponent: Opponent = choice<Opponent>('showdown.opponent', OPPONENTS, 'computer');
  let level: Level = choice<Level>('showdown.level', LEVELS, 'easy');
  const kind = inputKind();
  const { pxPerMm, calibrated } = loadScale(kind, slidestick);
  const wanted = kind === 'touch' ? S.pieceMm * pxPerMm : 170;
  let phase: Phase = 'menu';
  let phaseAge = 0;
  let resume: Phase = 'pick';

  let world: ShowdownWorld;
  let layout = new ShowdownLayout(1, 1, wanted);
  let fx: Effects;
  let floating: Floating[] = [];
  let news = '';
  // Picking.
  let chosen: [number | null, number | null] = [null, null]; // from the cards, for a finger or the mouse
  let held: [Held | null, Held | null] = [null, null];
  let heldFor: [number, number] = [0, 0];
  let lifted: [boolean, boolean] = [true, true]; // let go since the last round, on a touchscreen
  let botPick: Pick | null = null;
  // The round being drawn.
  let picks: [Pick, Pick] | null = null;
  let round: Round | null = null;

  const isBot = (side: Side) => opponent === 'computer' && side === 1;
  const drawS = () => (fast ? 0.05 : S.drawS);
  const showS = () => (fast ? 0.05 : S.showS);

  function newGame(): void {
    fx = new Effects(loadSettings().reducedMotion);
    const seed = Number(params.get('seed')) || Math.floor(Math.random() * 2 ** 31);
    world = new ShowdownWorld({ seed }, onEvent);
    floating = [];
    news = '';
    resize();
    newRound();
    if (params.has('debug')) Object.assign(window, { showdownWorld: () => world, showdownLayout: () => layout });
  }

  function go(next: Phase): void {
    phase = next;
    phaseAge = 0;
    menuFor = '-'; // so the menu is looked at again
  }

  function newRound(): void {
    chosen = [null, null];
    for (const side of [0, 1] as const) {
      // A side with only one piece it can play doesn't have to choose.
      const can = world.choices(side);
      if (can.length === 1) chosen[side] = can[0]!;
    }
    held = [null, null];
    heldFor = [0, 0];
    lifted = [false, false];
    picks = null;
    round = null;
    botPick = isBot(1) && !world.state.over ? choose(world, 1, level) : null;
    if (botPick) held[1] = { id: botPick.id, box: botPick.box, hidden: true, locked: true };
  }

  const boxMiddle = (side: Side, box: number): Spot => {
    const b = layout.box(side, box);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  };

  function onEvent(type: ShowdownEvent, side: Side, piece?: number): void {
    const sound = SOUNDS[type];
    if (sound) audio.play(sound, 5);
    if (!picks) return;
    const all = Math.PI * 2, s = layout.size;
    const at = boxMiddle(side, picks[side].box), them = boxMiddle(other(side), picks[other(side)].box);
    if (type === 'hit') {
      fx.shake = 1.5;
      fx.burst(them.x, them.y, 24, 0, all, s * 1.2, 0.6, SIDE_COLOURS[side]);
    }
    if (type === 'out') {
      fx.burst(at.x, at.y, 60, 0, all, s * 2, 0.9, '#ff6b6b');
      fx.ring(at.x, at.y, s * 0.2, s * 0.9, 0.6, '#ff6b6b');
    }
    if (type === 'crystal' || type === 'step') {
      const p = layout.step(side, world.state.pieces[piece!]!.steps);
      fx.ring(p.x, p.y, layout.band * 0.2, layout.band * (type === 'crystal' ? 1.4 : 0.7), 0.6, SIDE_COLOURS[side]);
    }
    if (type === 'won') {
      const c = layout.crystal(other(side));
      fx.ring(c.x, c.y, layout.band * 0.3, s * 3, 1.4, SIDE_COLOURS[side]);
    }
  }

  // ---- picking ----

  /** Why a piece can't be played this round, if it can't. */
  function whyNot(side: Side, id: number): string {
    const p = world.state.pieces[id]!;
    if (p.defence <= 0) return `The ${kindName(id)} is out.`;
    const { duel } = world.state;
    if (duel?.side === side) return `The ${kindName(duel.id)} is at the crystal, so it has to fight.`;
    if (duel) return `The guard has to look after the crystal now.`;
    if (id === guardOf(side)) return 'The guard stays home while the others can fight.';
    if (p.kind === 'scout') return 'The scout can’t go two rounds running.';
    return `The ${kindName(id)} can’t play now.`;
  }

  /** The mouse, or a tap: choose a box, and the round starts once both sides have a piece in one. */
  function clickBox(side: Side, box: number): void {
    if (phase !== 'pick' || isBot(side)) return;
    const id = chosen[side];
    if (id === null) { news = `${SIDE_NAMES[side]}, choose a piece from your cards first.`; return; }
    held[side] = { id, box, hidden: opponent === 'person' && held[other(side)] === null, locked: true };
    if (held[0] && held[1]) startDraw();
  }

  function choosePiece(side: Side, id: number): void {
    if (phase !== 'pick') return;
    if (!world.canPick(side, id)) { news = whyNot(side, id); return; }
    chosen[side] = id;
    news = '';
    const h = held[side];
    if (h && kind !== 'touch') held[side] = { ...h, id };
  }

  /** On a touchscreen, whatever is being held in each side's boxes. */
  function readHolds(dt: number): void {
    if (!touches) return;
    const now: [Held | null, Held | null] = [null, null];
    const some: [boolean, boolean] = [false, false];
    for (const h of touches.holds(performance.now())) {
      const at = layout.anyBoxAt(h.x, h.y);
      if (!at) continue;
      some[at.side] = true;
      if (isBot(at.side) || now[at.side]) continue;
      if (h.id !== null && sideOf(h.id) !== at.side) {
        news = `The ${pieceName(h.id)} goes in one of ${SIDE_NAMES[sideOf(h.id)]}’s own boxes.`;
        continue;
      }
      const id = h.id ?? chosen[at.side];
      if (id === null) { news = `${SIDE_NAMES[at.side]}, choose a piece from your cards, or hold a printed piece in a box.`; continue; }
      if (!world.canPick(at.side, id)) { news = whyNot(at.side, id); continue; }
      if (h.id !== null) chosen[at.side] = h.id;
      now[at.side] = { id, box: at.box, hidden: false, locked: false };
    }
    for (const side of [0, 1] as const) {
      if (isBot(side)) continue;
      // Pieces still down from the last round don't count until they've been let go.
      if (!some[side]) lifted[side] = true;
      const h = lifted[side] ? now[side] : null;
      const before = held[side];
      heldFor[side] = h && before && before.id === h.id && before.box === h.box ? heldFor[side] + dt : 0;
      held[side] = h && { ...h, locked: heldFor[side] >= S.holdS };
    }
    if (held[0]?.locked && held[1]?.locked) startDraw();
  }

  function startDraw(): void {
    const a = held[0]!, b = held[1]!;
    picks = [{ id: a.id!, box: a.box }, { id: b.id!, box: b.box }];
    const lines = world.drawLines(picks);
    const { sure } = world.state;
    const hits: [boolean, boolean] = [lines[0][picks[0].box] === picks[1].box, lines[1][picks[1].box] === picks[0].box];
    round = { picks, lines, hits, sure: [sure[0], sure[1]], damage: [0, 0], stepped: [false, false], out: [], duel: null };
    held = [{ ...a, hidden: false, locked: true }, { ...b, hidden: false, locked: true }];
    news = '';
    go('draw');
  }

  function settleRound(): void {
    const before = world.state.pieces.map((p) => ({ ...p }));
    round = world.play(picks!, round!.lines);
    world.state.pieces.forEach((p, id) => {
      const lost = before[id]!.defence - p.defence;
      const side = sideOf(id);
      const pick = picks![side];
      if (pick.id !== id) return;
      const at = boxMiddle(side, pick.box);
      if (lost > 0) floating.push({ text: `−${lost}`, at, age: 0, colour: '#ff6b6b' });
    });
    news = roundNews(round);
    go('show');
  }

  function roundNews(r: Round): string {
    const said: string[] = [];
    const [a, b] = [r.picks[0].id, r.picks[1].id];
    if (r.hits[0] && r.hits[1]) said.push(`Both hit! The ${pieceName(a)} took ${r.damage[1]} and the ${pieceName(b)} ${r.damage[0]}.`);
    else if (r.hits[0] || r.hits[1]) {
      const side: Side = r.hits[0] ? 0 : 1;
      said.push(`The ${pieceName(r.picks[side].id)} hits the ${kindName(r.picks[other(side)].id)} for ${r.damage[side]}.`);
    } else said.push('Both missed.');
    for (const id of r.out) said.push(`The ${pieceName(id)} is out.`);
    const { over, duel } = world.state;
    if (over) return said.join(' ');
    for (const side of [0, 1] as const) {
      if (r.stepped[side]) {
        const id = r.picks[side].id, steps = world.state.pieces[id]!.steps;
        said.push(steps >= S.steps ? `The ${pieceName(id)} has reached the crystal!` : `The ${kindName(id)} moves to step ${steps}.`);
      }
    }
    if (duel && r.duel === null) said.push(`Now it has to beat the ${SIDE_NAMES[other(duel.side)]} Guard.`);
    if (r.duel !== null && !duel) said.push('The guard has saved the crystal.');
    return said.join(' ');
  }

  // ---- the mouse ----

  const spot = (e: PointerEvent): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  const ours = (e: PointerEvent) => e.isPrimary && (kind === 'sim' || e.pointerType === 'mouse');
  canvas.addEventListener('pointerup', (e) => {
    if (!ours(e)) return;
    const at = layout.anyBoxAt(...spot(e));
    if (at) clickBox(at.side, at.box);
  }, { signal: abort.signal });

  const touches = kind === 'touch' ? new ShowdownInput(canvas, pxPerMm) : null;

  // ---- bars ----

  const pause = button('Menu', () => { resume = phase; go('paused'); });
  bar.append(pause);
  const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };

  function message(): string {
    if (phase === 'draw') return 'Drawing the lines…';
    if (phase === 'show') return news;
    if (phase !== 'pick') return '';
    const { duel, sure } = world.state;
    const said: string[] = [];
    if (news) said.push(news);
    if (duel) said.push(`The ${pieceName(duel.id)} is at the crystal and fights the ${SIDE_NAMES[other(duel.side)]} Guard.`);
    for (const side of [0, 1] as const) if (sure[side]) said.push(`${SIDE_NAMES[side]} played the scout, so its line will land this round.`);
    if (news) return said.join(' ');
    if (kind === 'touch') said.push(isBot(1) ? 'Hold a piece in one of your boxes.' : 'Both hold a piece in one of your boxes at the same time.');
    else {
      const waiting = ([0, 1] as const).filter((side) => !isBot(side) && !held[side]);
      const side = waiting[0] ?? 0;
      said.push(chosen[side] === null ? `${SIDE_NAMES[side]}: choose a piece from your cards, then a box.`
        : `${SIDE_NAMES[side]}: now click one of your boxes.`);
    }
    return said.join(' ');
  }

  function updateBars(): void {
    const over = world.state.over;
    set(who, phase === 'over' && over?.winner != null ? `${SIDE_NAMES[over.winner]} wins`
      : `Round ${world.state.round - (phase === 'show' || phase === 'over' ? 1 : 0)}`);
    set(says, message());
    pause.disabled = phase === 'menu' || phase === 'over' || phase === 'paused';
    if (stage.dataset.phase !== phase) stage.dataset.phase = phase;
  }

  let teamFor = '';
  /** Both teams' cards, each under its own boxes. */
  function updateTeam(): void {
    const key = phase === 'menu' ? '' : JSON.stringify([world.state.pieces, chosen, phase === 'pick', world.state.duel, world.state.last, held.map((h) => h?.hidden)]);
    if (key === teamFor) return;
    teamFor = key;
    teamBar.hidden = key === '';
    if (key === '') return;
    for (const side of [0, 1] as const) {
      const half = halves[side];
      half.style.setProperty('--side', SIDE_COLOURS[side]);
      const title = document.createElement('strong');
      title.className = 'who';
      title.textContent = isBot(side) ? `${SIDE_NAMES[side]} (computer)` : SIDE_NAMES[side];
      const cards = teamOf(side).map((id) => {
        const p = world.state.pieces[id]!;
        const card = document.createElement(isBot(side) ? 'div' : 'button');
        card.className = 'card';
        const can = world.canPick(side, id);
        // Once a side has chosen in secret, its cards don't give it away.
        const shown = chosen[side] === id && !isBot(side) && !held[side]?.hidden;
        card.dataset.state = p.defence <= 0 ? 'out' : shown ? 'chosen' : can ? 'ready' : 'resting';
        card.dataset.id = String(id);
        const name = document.createElement('strong');
        name.textContent = KIND_NAMES[p.kind];
        const attack = document.createElement('span');
        attack.textContent = `Attack ${p.attack}`;
        const defence = document.createElement('span');
        defence.textContent = `Defence ${Math.max(0, p.defence)} of ${p.max}`;
        const more = document.createElement('span');
        more.textContent = p.defence <= 0 ? 'Out'
          : p.kind === 'guard' ? 'Guards the crystal'
            : p.steps >= S.steps ? 'At the crystal' : `Step ${p.steps} of ${S.steps}`;
        card.append(name, attack, defence, more);
        if (card instanceof HTMLButtonElement) {
          card.type = 'button';
          card.setAttribute('aria-pressed', String(shown));
          card.setAttribute('aria-label', `${pieceName(id)}, attack ${p.attack}, defence ${Math.max(0, p.defence)}`);
          card.addEventListener('click', () => choosePiece(side, id));
          card.disabled = phase !== 'pick';
        }
        return card;
      });
      half.replaceChildren(title, ...cards);
    }
  }

  // ---- menus ----

  function sizes(): string {
    if (kind !== 'touch') return '';
    const mm = Math.round(layout.size / pxPerMm);
    const small = layout.size < wanted * 0.97 ? ' That is smaller than the printed pieces, so play with fingers on this screen.' : '';
    return `The boxes are ${mm} mm on this screen.${small}${calibrated ? '' : ' That is a guess until you calibrate in the Touch Lab.'}`;
  }

  let menuFor = '';
  function updateMenu(): void {
    const wanted = phase === 'over' && phaseAge < 1.8 ? '' : phase === 'menu' || phase === 'paused' || phase === 'over' ? phase : '';
    if (wanted === menuFor) return;
    menuFor = wanted;
    menu.hidden = wanted === '';
    const quit = button('Quit', () => { location.hash = ''; });
    const title = (text: string) => {
      const h = document.createElement('h1');
      h.textContent = text;
      return h;
    };
    if (phase === 'menu') {
      const levels = options('Computer', LEVELS, (v) => LEVEL_NAMES[v], () => level, (v) => { level = v; save('showdown.level', v); });
      levels.hidden = opponent === 'person';
      menu.replaceChildren(title('Showdown'), ...RULES.map(line),
        options('Opponent', OPPONENTS, (v) => (v === 'person' ? 'Person' : 'Computer'), () => opponent,
          (v) => { opponent = v; levels.hidden = v === 'person'; save('showdown.opponent', v); }),
        levels,
        ...(sizes() ? [line(sizes())] : []),
        button('Start', () => { newGame(); go('pick'); }, true), quit);
    } else if (phase === 'paused') {
      menu.replaceChildren(title('Paused'), button('Carry on', () => go(resume), true),
        ...RULES.map(line), ...settingsButtons((s) => { fx.reducedMotion = s.reducedMotion; }),
        button('New game', () => { newGame(); go('menu'); }), quit);
    } else if (phase === 'over') {
      const { winner, why } = world.state.over!;
      const loser = SIDE_NAMES[other(winner ?? 0)];
      menu.replaceChildren(title(winner === null ? 'A draw' : `${SIDE_NAMES[winner]} wins`),
        line(winner === null ? 'Both teams were knocked out in the same round.'
          : why === 'crystal' ? `${SIDE_NAMES[winner]} beat the ${loser} Guard and took the crystal.`
            : `All of the ${loser} pieces were knocked out.`),
        button('Play again', () => { newGame(); go('pick'); }, true),
        button('Change the game', () => { newGame(); go('menu'); }), quit);
    }
    menu.scrollTop = 0;
  }

  // ---- loop ----

  function resize(): void {
    if (canvas.clientWidth < 1 || canvas.clientHeight < 1) return;
    layout = new ShowdownLayout(canvas.clientWidth, canvas.clientHeight, wanted);
    if (fx) fx.rings = []; // they were placed for the old size
    menuFor = '-';
  }

  let last = performance.now(), raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(CONFIG.game.maxFrameMs, now - last) / 1000;
    last = now;
    phaseAge += dt;
    if (phase === 'pick') readHolds(dt);
    if (phase === 'draw' && phaseAge >= drawS()) settleRound();
    if (phase === 'show' && phaseAge >= showS()) {
      if (world.state.over) go('over');
      else { newRound(); news = ''; go('pick'); }
    }
    for (const f of floating) f.age += dt;
    floating = floating.filter((f) => f.age < 1.6);
    fx.update(dt);
    updateBars();
    updateTeam();
    updateMenu();
    const { ctx } = prepareCanvas(canvas);
    const picking = phase === 'pick';
    drawShowdown(ctx, layout, world, fx, {
      clock: fx.reducedMotion ? 0 : now / 1000,
      held,
      round,
      drawn: phase === 'draw' ? Math.min(1, phaseAge / drawS()) : round ? 1 : 0,
      floating,
      open: [picking && !held[0]?.locked && !isBot(0), picking && !held[1]?.locked && !isBot(1)],
    });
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
