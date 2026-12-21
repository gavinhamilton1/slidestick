import { planTurn, type Level, type Plan } from '../bedrock/bot';
import { BoardLayout, type Spot } from '../bedrock/layout';
import { BLOCK_COLOURS, drawBedrock, type Floating, type Mark } from '../bedrock/render';
import {
  BedrockWorld, KIND_NAMES, SIDE_NAMES, type Action, type BedrockEvent,
  type Material, type Side,
} from '../bedrock/world';
import { CONFIG } from '../config';
import { SIDE_COLOURS } from '../ember/render';
import { audio } from '../game/audio';
import { Effects } from '../game/effects';
import type { GameEventType } from '../game/world';
import { slidestick } from '../piece';
import { BedrockInput } from './bedrockInput';
import { inputKind, loadScale } from './input';
import { prepareCanvas } from './labDraw';
import { button, choice, line, options } from './menuParts';
import { loadSettings, settingsButtons } from './settings';
import { save } from './storage';

const B = CONFIG.bedrock;
const OPPONENTS = ['person', 'computer'] as const;
type Opponent = (typeof OPPONENTS)[number];
const LEVELS: readonly Level[] = ['easy', 'normal', 'hard'];
const LEVEL_NAMES: Record<Level, string> = { easy: 'Easy', normal: 'Medium', hard: 'Hard' };
const VIEWS = ['zoom', 'whole'] as const;
type View = (typeof VIEWS)[number];
const GOALS = [B.crystalsToWin, B.crystalsToWin + 1] as const;
type Tool = 'move' | 'dig' | Material;
const TOOL_NAMES: Record<Tool, string> = {
  move: 'Move', dig: 'Dig', earth: 'Earth', wood: 'Wood', stone: 'Stone',
};

const SOUNDS: Partial<Record<BedrockEvent, GameEventType>> = {
  moved: 'hit', dig: 'kill', crack: 'blocked', crystal: 'shield', build: 'hit', stack: 'shield',
  steal: 'shield', hit: 'damage', fire: 'kill', burn: 'kill', out: 'damage', back: 'shield', won: 'won',
};

const RULES = [
  'Dig up crystals and carry them home. The first to fill their beacon wins.',
  'On your turn, move one piece and then do one thing with it: dig, build, attack, or handle a crystal. Your turn then passes by itself, with a moment to undo first. You can climb one block, and Scouts and Dragons two.',
  'A hit makes a piece drop its crystal. With no hearts left it goes home for a while, but beat a Hero twice and you win.',
  'The game lasts one day. If nobody has won by nightfall, the fullest beacon wins.',
];

/** Half hearts as a number of hearts. */
const hearts = (half: number): string => `${half > 1 ? Math.floor(half / 2) : ''}${half % 2 ? '½' : ''}`;

export function mountBedrock(root: HTMLElement): () => void {
  root.innerHTML = `
    <div class="play ember bedrock" data-turn="0">
      <header class="turn-bar">
        <strong></strong><p aria-live="polite"></p>
      </header>
      <canvas class="surface" aria-label="Bedrock board"></canvas>
      <footer class="turn-bar tools"></footer>
      <section class="menu center" hidden></section>
    </div>`;
  const stage = root.querySelector<HTMLElement>('.play')!;
  const canvas = root.querySelector('canvas')!;
  const menu = root.querySelector<HTMLElement>('.menu')!;
  const bar = root.querySelector<HTMLElement>('header')!;
  const toolBar = root.querySelector<HTMLElement>('footer')!;
  const who = bar.querySelector('strong')!, says = bar.querySelector('p')!;
  const abort = new AbortController();

  let opponent: Opponent = choice<Opponent>('bedrock.opponent', OPPONENTS, 'computer');
  const kind = inputKind();
  const { pxPerMm, calibrated } = loadScale(kind, slidestick);
  let view: View = choice<View>(`bedrock.view.${kind}`, VIEWS, kind === 'touch' ? 'zoom' : 'whole');
  let level: Level = choice<Level>('bedrock.level', LEVELS, 'easy');
  const goals: [number, number] = [
    choice<number>('bedrock.goal.0', GOALS, GOALS[0]), choice<number>('bedrock.goal.1', GOALS, GOALS[0]),
  ];
  let phase: 'menu' | 'playing' | 'paused' | 'over' = 'menu';
  let phaseAge = 0;

  let world: BedrockWorld;
  let layout = new BoardLayout(1, 1, pxPerMm);
  let aimed = ''; // what the board is zoomed in on
  let over: Spot | null = null; // where the chosen piece or finger is on the screen, in pixels
  let printed: number | null = null; // the printed piece in play
  let fx: Effects;
  let shown: Spot[] = [];
  let floating: Floating[] = [];
  let selected: number | null = null;
  let tool: Tool = 'move';
  let news = '';
  let hint: Plan | null = null;
  let hintsLeft: [number, number] = [B.hints, B.hints];
  let danger = new Set<number>();
  let plan: Plan | null = null;
  let botWait = 0;
  let doneFor = 0; // seconds since there was nothing left to do this turn

  const isBotTurn = () => opponent === 'computer' && world.state.turn === 1;
  const canPlay = () => phase === 'playing' && !isBotTurn() && !world.state.over;
  const name = (id: number) => `${SIDE_NAMES[world.state.pieces[id]!.side]} ${KIND_NAMES[world.state.pieces[id]!.kind]}`;

  function newGame(): void {
    fx = new Effects(loadSettings().reducedMotion);
    const asked = Number(new URLSearchParams(location.search).get('seed'));
    world = new BedrockWorld(asked || Math.floor(Math.random() * 2 ** 31), onEvent, goals);
    shown = world.state.pieces.map((p) => layout.middle(p.at));
    floating = [];
    news = '';
    hintsLeft = [B.hints, B.hints];
    plan = null;
    over = null;
    printed = null;
    changed();
    select(null);
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { bedrockWorld: world, bedrockLayout: () => layout });
  }

  function go(next: typeof phase): void {
    phase = next;
    phaseAge = 0;
  }

  function onEvent(type: BedrockEvent, cell: number, side: Side, piece?: number): void {
    const sound = SOUNDS[type];
    if (sound) audio.play(sound, 5);
    const at = layout.middle(cell), all = Math.PI * 2;
    const crumble = (colour: string, n = 16) => fx.burst(at.x, at.y, n, 0, all, 45, 0.6, colour);
    const ours = piece === undefined ? '' : name(piece);
    if (type === 'dig' || type === 'crack') crumble('#b98a5a');
    if (type === 'crack') news = 'The stone is cracked. One more hit will break it.';
    if (type === 'crystal') { crumble('#8df3ff'); news = `The ${ours} has a crystal.${isBotTurn() ? '' : ' Take it home.'}`; }
    if (type === 'steal') { crumble('#8df3ff', 30); news = `The ${ours} stole a crystal.`; }
    if (type === 'stack') {
      fx.ring(at.x, at.y, 6, 34, 0.8, '#8df3ff');
      news = `${SIDE_NAMES[side]} has ${world.state.beacons[side].crystals} of ${world.state.goals[side]} crystals.`;
    }
    if (type === 'fire' || type === 'burn') {
      crumble('#ffb347', 40);
      if (type === 'burn') news = 'The wood has burned away.';
    }
    if (type === 'hit') {
      fx.shake = 1.5;
      news = `The ${ours} was hit.`;
    }
    if (type === 'drop') news = `The ${ours} dropped its crystal.`;
    if (type === 'out') {
      fx.burst(at.x, at.y, 40, 0, all, 80, 0.8, SIDE_COLOURS[side]);
      news = `The ${ours} is beaten and goes home for a while.`;
    }
    if (type === 'back') {
      fx.ring(at.x, at.y, 24, 12, 0.6, SIDE_COLOURS[side]);
      shown[piece!] = at;
      news = `The ${ours} is back.`;
    }
    if (type === 'won') fx.ring(at.x, at.y, 8, 120, 1.4, SIDE_COLOURS[side]);
  }

  // ---- playing a turn ----

  /** After anything on the board changes. */
  function changed(): void {
    hint = null;
    const { pieces, turn, over } = world.state;
    const worst = over || isBotTurn() ? [] : world.threats(turn);
    danger = new Set(worst.flatMap((d, id) => (d >= pieces[id]!.life && pieces[id]!.at >= 0 ? [id] : [])));
  }

  function select(id: number | null): void {
    selected = id;
    tool = id !== null && world.moves(id).length === 0 ? 'dig' : 'move';
    if (id !== printed) printed = null;
    if (id === null) over = null;
  }

  function doAction(id: number, action: Action): void {
    const before = world.state.pieces.map((p) => p.life);
    news = '';
    if (!world.act(id, action)) return;
    world.state.pieces.forEach((p, i) => {
      const lost = before[i]! - p.life;
      if (lost > 0) floating.push({ text: `−${hearts(lost)} ♥`, at: shown[i]!, age: 0, colour: '#ff6b6b' });
    });
    changed();
    // A Scout can carry on, and everyone else has finished.
    if (world.actions(id).length > 0) tool = 'dig';
    else if (world.moves(id).length > 0) tool = 'move';
  }

  function doMove(id: number, to: number): void {
    news = '';
    if (!world.move(id, to)) return;
    changed();
    tool = 'dig';
  }

  /** What tapping a square would do for the chosen piece. */
  function choiceAt(cell: number): Action | 'move' | null {
    if (selected === null) return null;
    const here = world.actions(selected).filter((a) => a.at === cell);
    const find = (type: Action['type']) => here.find((a) => a.type === type);
    const build = here.find((a) => a.type === 'build' && a.block === tool);
    const special = find('attack') ?? find('steal') ?? build ?? find('stack');
    if (special) return special;
    if (tool === 'move' && world.moves(selected).includes(cell)) return 'move';
    const dig = find('dig');
    if (dig && (tool === 'dig' || world.top(cell) === 'crystal')) return dig;
    return tool === 'dig' ? find('burn') ?? null : null;
  }

  function marks(): Map<number, Mark> {
    const out = new Map<number, Mark>();
    if (!canPlay()) return out;
    if (hint) {
      hint.steps.forEach((s, i) => out.set(s.type === 'move' ? s.to : s.at, { kind: 'hint', text: String(i + 1) }));
      return out;
    }
    if (selected === null) return out;
    const cells = new Set([...world.moves(selected), ...world.actions(selected).map((a) => a.at)]);
    for (const cell of cells) {
      const c = choiceAt(cell);
      if (!c) continue;
      if (c === 'move') out.set(cell, { kind: 'go' });
      else if (c.type === 'attack') out.set(cell, { kind: 'attack', text: `−${hearts(world.hitOn(selected, c.target)!.damage)} ♥` });
      else if (c.type === 'build') {
        const [h, s, l] = BLOCK_COLOURS[c.block];
        out.set(cell, { kind: 'do', colour: `hsl(${h} ${s}% ${l + 25}%)`, text: '+1' });
      } else if (c.type === 'dig') out.set(cell, { kind: 'do', colour: '#ffe0a8', ...(world.top(cell) === 'crystal' ? { text: 'take' } : {}) });
      else out.set(cell, { kind: 'do', colour: c.type === 'burn' ? '#ffa54d' : '#8df3ff', text: c.type });
    }
    return out;
  }

  function tap(cell: number): void {
    if (!canPlay()) return;
    hint = null;
    const chosen = choiceAt(cell);
    if (chosen === 'move') doMove(selected!, cell);
    else if (chosen) doAction(selected!, chosen);
    else {
      const id = cell < 0 ? -1 : world.pieceAt(cell);
      if (id >= 0 && world.canUse(id)) select(id);
      else if (world.state.active === null) select(null);
    }
  }

  let pressed = -1;
  function press(x: number, y: number): void {
    pressed = layout.cellAt(x, y);
    // Choosing a piece straight away shows where it can go while it is dragged.
    const id = pressed < 0 ? -1 : world.pieceAt(pressed);
    if (canPlay() && id >= 0 && id !== selected && world.canUse(id)) { hint = null; news = ''; select(id); over = { x, y }; }
  }
  function release(x: number, y: number): void {
    if (pressed < 0) return;
    const cell = layout.cellAt(x, y), from = pressed, was = selected === null ? -1 : world.state.pieces[selected]!.at;
    pressed = -1;
    if (cell === from) tap(cell);
    else if (canPlay() && selected !== null && world.state.pieces[selected]!.at === from
      && world.moves(selected).includes(cell)) doMove(selected, cell);
    // The square that was just moved to opens up under the finger.
    if (selected !== null && world.state.pieces[selected]!.at !== was) { over = { x, y }; printed = null; }
  }

  const spot = (e: PointerEvent): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  // On a touchscreen the touches are sorted into fingers and pieces first.
  const ours = (e: PointerEvent) => e.isPrimary && (kind === 'sim' || e.pointerType === 'mouse');
  canvas.addEventListener('pointerdown', (e) => { if (ours(e)) press(...spot(e)); }, { signal: abort.signal });
  canvas.addEventListener('pointerup', (e) => { if (ours(e)) release(...spot(e)); }, { signal: abort.signal });
  canvas.addEventListener('pointercancel', () => { pressed = -1; }, { signal: abort.signal });

  /** A printed piece can go down anywhere to be chosen, and then moves to a lit square. */
  let rested: Spot = { x: 0, y: 0 };
  const touches = kind !== 'touch' ? null : new BedrockInput(canvas, pxPerMm, {
    press, release, cancel: () => { pressed = -1; },
    landed(id, x, y) {
      if (!canPlay()) return;
      hint = null;
      if (printed === id && selected === id) return;
      if (!world.canUse(id)) {
        const p = world.state.pieces[id]!;
        news = p.side !== world.state.turn ? `That is the ${name(id)}, and it is ${SIDE_NAMES[world.state.turn]}’s turn.`
          : p.at < 0 ? `The ${name(id)} isn’t back yet.` : 'You have already used another piece this turn.';
        return;
      }
      news = '';
      if (selected !== id) select(id);
      printed = id;
      aimed = ''; // open its square up under it, even while it is held
      over = rested = { x, y };
    },
    placed(id, x, y) {
      if (!canPlay() || printed !== id || selected !== id) return;
      if (Math.hypot(x - rested.x, y - rested.y) < B.zoom.movedMm * pxPerMm) return;
      rested = { x, y };
      const to = layout.cellAt(x, y);
      if (to === world.state.pieces[id]!.at) over = rested;
      else if (world.moves(id).includes(to)) { doMove(id, to); over = rested; } else {
        news = world.moves(id).length > 0 ? `The ${KIND_NAMES[world.state.pieces[id]!.kind]} can’t go there.`
          : `The ${KIND_NAMES[world.state.pieces[id]!.kind]} has already moved, so put it back on its square.`;
      }
    },
  });

  function endTurn(): void {
    // Keep the news up, so the next player can see what happened.
    const before = news.replace(' Take it home.', '');
    news = '';
    world.endTurn();
    news ||= before;
    doneFor = 0;
    changed();
    select(null);
  }

  /** Nothing is left for this turn's piece to do. */
  function turnDone(): boolean {
    const { active } = world.state;
    return canPlay() && active !== null && world.moves(active).length === 0 && world.actions(active).length === 0;
  }

  const endangered = () => [...danger].filter((id) => world.state.pieces[id]!.side === world.state.turn);

  /** Passes the turn on, after a moment to undo. */
  function passTurn(dt: number): void {
    doneFor = turnDone() ? doneFor + dt : 0;
    if (doneFor >= (endangered().length > 0 ? B.passInDangerS : B.passAfterS)) endTurn();
  }

  // ---- bars ----

  const undo = button('Undo', () => { world.undo(); news = ''; changed(); select(world.state.active); });
  const help = button('Hint', () => {
    const { turn } = world.state;
    if (!hint) hintsLeft[turn]--;
    hint = planTurn(world, 'hard');
    select(hint.steps.length ? hint.id : null);
  });
  const end = button('End turn', endTurn);
  const pause = button('Menu', () => go('paused'));
  bar.append(undo, help, end, pause);
  const tools = (Object.keys(TOOL_NAMES) as Tool[]).map((t) => {
    const b = button(TOOL_NAMES[t], () => { hint = null; tool = t; });
    b.dataset.tool = t;
    toolBar.append(b);
    return { t, b };
  });
  const sky = document.createElement('p');
  toolBar.append(sky);

  const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };

  function message(): string {
    const { pieces, active } = world.state;
    if (isBotTurn()) return news || 'The computer is thinking.';
    if (hint) {
      if (hint.steps.length === 0) return 'I would end the turn here.';
      const words = hint.steps.map((s) => ({
        move: 'move here', dig: 'dig this', build: 'build here', stack: 'add the crystal', steal: 'steal the crystal',
        attack: 'attack', burn: 'burn the wood',
      })[s.type]);
      return `Try the ${KIND_NAMES[pieces[hint.id]!.kind]}: ${words.join(', then ')}.`;
    }
    const mine = endangered();
    const warning = mine.length === 0 ? ''
      : ` Careful, your ${mine.map((id) => KIND_NAMES[pieces[id]!.kind]).join(' and ')} could be beaten next turn.`;
    const next = active === null ? (selected === null ? (kind === 'touch' ? 'Tap a piece, or put down a printed one.' : 'Choose a piece.')
      : printed === selected ? 'Slide or lift it to a lit square, or pick something to do.'
      : `Move your ${KIND_NAMES[pieces[selected]!.kind]}, or pick something to do.`)
      : turnDone() ? 'Turn over, unless you undo.'
        : world.actions(active).length > 0 ? 'Now do one thing, or end your turn.' : 'Move it, or end your turn.';
    return `${news ? `${news} ` : ''}${next}${warning}`;
  }

  function updateBars(): void {
    const { turn, over, piles, pieces } = world.state;
    const mine = canPlay(), side = over?.winner ?? turn;
    set(who, SIDE_NAMES[side]);
    set(says, phase === 'menu' || over ? '' : message());
    undo.disabled = !mine || !world.canUndo;
    help.disabled = !mine || turnDone() || (hintsLeft[turn] <= 0 && !hint);
    set(help, `Hint (${hintsLeft[turn]})`);
    end.disabled = !mine;
    end.classList.toggle('primary', mine && world.state.acted);
    pause.disabled = phase !== 'playing';
    const actions = mine && selected !== null ? world.actions(selected) : [];
    for (const { t, b } of tools) {
      const can = mine && selected !== null && (t === 'move' ? world.moves(selected).length > 0
        : t === 'dig' ? actions.some((a) => a.type === 'dig' || a.type === 'burn')
          : actions.some((a) => a.type === 'build' && a.block === t));
      b.disabled = !can;
      b.setAttribute('aria-pressed', String(can && tool === t));
      if (t !== 'move' && t !== 'dig') set(b, `${TOOL_NAMES[t]} ${piles[isBotTurn() ? 0 : turn][t]}`);
    }
    const away = pieces.flatMap((p, id) => (p.at < 0 ? [`${name(id)} back in ${p.out + 1}`] : []));
    const days = Math.ceil(world.turnsLeft / 2);
    set(sky, [`${days} ${days === 1 ? 'turn' : 'turns'} until night`, ...away].join(' · '));
    for (const [key, value] of Object.entries({ phase, turn: String(side) })) {
      if (stage.dataset[key] !== value) stage.dataset[key] = value;
    }
  }

  // ---- menus ----

  /** What this screen is big enough for. */
  function sizes(): string {
    if (kind !== 'touch') return 'Zoom in makes the squares a piece can reach bigger, which helps on a small screen.';
    const mm = Math.round(layout.even / pxPerMm);
    return `The squares are ${mm} mm on this screen. ${layout.roomy ? 'The printed pieces fit.'
      : `The printed pieces need ${B.zoom.pieceMm} mm, so zoom in to use them.`}${
      calibrated ? '' : ' That is a guess until you calibrate in the Touch Lab.'}`;
  }

  let menuFor = '';
  function updateMenu(): void {
    const wanted = phase === 'over' && phaseAge < 1.6 ? '' : phase === 'playing' ? '' : phase;
    if (wanted === menuFor) return;
    menuFor = wanted;
    menu.hidden = wanted === '';
    const quit = button('Quit', () => { location.hash = ''; });
    const start = (text: string) => button(text, () => {
      newGame();
      (document.activeElement as HTMLElement | null)?.blur();
      go('playing');
    }, true);
    const title = document.createElement('h1');
    if (wanted === 'menu') {
      title.textContent = 'Bedrock';
      const levels = options('Computer', LEVELS, (v) => LEVEL_NAMES[v], () => level,
        (v) => { level = v; save('bedrock.level', v); });
      levels.hidden = opponent === 'person';
      menu.replaceChildren(title, ...RULES.map(line),
        options('Opponent', OPPONENTS, (v) => (v === 'person' ? 'Person' : 'Computer'), () => opponent,
          (v) => { opponent = v; levels.hidden = v === 'person'; save('bedrock.opponent', v); }),
        levels,
        ...([0, 1] as const).map((side) => options(`Crystals ${SIDE_NAMES[side]} needs`, GOALS, String,
          () => goals[side], (v) => { goals[side] = v; save(`bedrock.goal.${side}`, v); })),
        options('Squares', VIEWS, (v) => (v === 'zoom' ? 'Zoom in' : 'All the same'), () => view,
          (v) => { view = v; save(`bedrock.view.${kind}`, v); }),
        line(sizes()),
        line('To make it fairer, give the stronger player four.'),
        start('Start'), quit);
    } else if (wanted === 'paused') {
      title.textContent = 'Paused';
      menu.replaceChildren(title, button('Carry on', () => go('playing'), true), ...RULES.map(line),
        ...settingsButtons((s) => { fx.reducedMotion = s.reducedMotion; }),
        button('New game', () => { newGame(); go('menu'); }), quit);
    } else if (wanted === 'over') {
      const { winner, why } = world.state.over!;
      const { beacons } = world.state;
      title.textContent = winner === null ? 'A draw' : `${SIDE_NAMES[winner]} wins`;
      menu.replaceChildren(title, line(why === 'beacon' ? 'The beacon is lit.'
        : why === 'hero' ? `The ${SIDE_NAMES[winner === 0 ? 1 : 0]} Hero was beaten twice.`
          : `Night fell with ${beacons[0].crystals} crystals on Teal’s beacon and ${beacons[1].crystals} on Orange’s.${
            beacons[0].crystals === beacons[1].crystals && world.state.goals[0] === world.state.goals[1] && winner !== null
              ? ' The side with the most hearts wins.' : ''}`),
      start('Play again'), button('Change the game', () => { newGame(); go('menu'); }), quit);
    }
    menu.scrollTop = 0;
  }

  // ---- the computer ----

  function playBot(dt: number): void {
    botWait -= dt;
    if (botWait > 0) return;
    botWait = B.bot.pauseS;
    if (!plan) {
      plan = planTurn(world, level);
      selected = plan.steps.length ? plan.id : null;
      return;
    }
    const step = plan.steps.shift();
    if (!step) {
      plan = null;
      endTurn();
      return;
    }
    if (step.type === 'move') doMove(plan.id, step.to); else doAction(plan.id, step);
  }

  // ---- loop ----

  function resize(): void {
    if (canvas.clientWidth < 1 || canvas.clientHeight < 1) return;
    layout = new BoardLayout(canvas.clientWidth, canvas.clientHeight, pxPerMm);
    aimed = '';
    over = null;
    shown = world.state.pieces.map((p) => layout.middle(Math.max(0, p.at)));
  }

  /** Grows the squares the chosen piece can use, and leaves them alone while one is being chosen. */
  function zoom(dt: number): void {
    if (pressed < 0 && !(touches?.holding && aimed.startsWith(`${selected}:`))) {
      const lit = [...marks().keys()], at = selected === null ? -1 : world.state.pieces[selected]!.at;
      const on = view === 'zoom' && canPlay() && at >= 0 && lit.length > 0;
      const key = on ? `${selected}:${[at, ...lit, over?.x, over?.y, printed, tool].join()}` : '';
      if (key !== aimed) {
        aimed = key;
        layout.aim(on ? { at, reach: lit, over, printed: printed === selected, leaving: tool === 'move' } : null);
      }
    }
    layout.update(fx.reducedMotion ? 1 : 1 - Math.exp(-dt * 12));
  }

  let last = performance.now(), raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(CONFIG.game.maxFrameMs, now - last) / 1000;
    last = now;
    phaseAge += dt;
    if (phase === 'playing' && world.state.over) go('over');
    if (phase === 'playing' && isBotTurn()) playBot(dt);
    else passTurn(dt);
    touches?.update(now);
    zoom(dt);
    const { pieces } = world.state;
    pieces.forEach((p, id) => {
      if (p.at < 0) return;
      const to = layout.middle(p.at), at = shown[id]!, k = 1 - Math.exp(-dt * 14);
      shown[id] = { x: at.x + (to.x - at.x) * k, y: at.y + (to.y - at.y) * k };
    });
    for (const f of floating) f.age += dt;
    floating = floating.filter((f) => f.age < 1.4);
    fx.update(dt);
    updateBars();
    updateMenu();
    const mine = canPlay();
    const { ctx } = prepareCanvas(canvas);
    drawBedrock(ctx, layout, world, fx, {
      clock: fx.reducedMotion ? 0 : now / 1000, shown, marks: marks(), selected: phase === 'playing' ? selected : null,
      ready: new Set(mine && world.state.active === null ? pieces.flatMap((_, id) => (world.canUse(id) ? [id] : [])) : []),
      danger: mine ? danger : new Set(), floating,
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
