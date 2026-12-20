import { CONFIG } from '../config';

/**
 * The rules of Bedrock. Two sides dig up crystals and race to stack three on
 * their beacon, on a board of blocks. Nothing here knows about the screen.
 */

const B = CONFIG.bedrock;
const { columns: COLUMNS, rows: ROWS } = B;
export const CELLS = COLUMNS * ROWS;

export type Kind = 'dragon' | 'guard' | 'hero' | 'scout';
export type Side = 0 | 1;
export type Block = 'earth' | 'wood' | 'stone' | 'crystal';
export type Material = Exclude<Block, 'crystal'>;
export const MATERIALS: readonly Material[] = ['earth', 'wood', 'stone'];

export const SIDE_NAMES = ['Teal', 'Orange'] as const;
export const KIND_NAMES: Record<Kind, string> = {
  dragon: 'Dragon', guard: 'Guard', hero: 'Hero', scout: 'Scout',
};
/** In the order of the printed bases, like Ember. */
export const ROSTER: readonly { kind: Kind; side: Side }[] = [
  { kind: 'dragon', side: 0 }, { kind: 'guard', side: 0 }, { kind: 'hero', side: 0 }, { kind: 'scout', side: 0 },
  { kind: 'scout', side: 1 }, { kind: 'guard', side: 1 }, { kind: 'dragon', side: 1 }, { kind: 'hero', side: 1 },
];

export interface Piece {
  kind: Kind;
  side: Side;
  at: number; // a cell, or -1 while it is out
  life: number; // half hearts
  crystal: boolean;
  out: number; // turns left to miss
  rest: number; // until a dragon can breathe fire again
}
export interface Beacon { base: number; crystals: number }
export interface State {
  cells: Block[][]; // from the bottom up
  cracked: boolean[]; // stone that has been hit once
  pieces: Piece[];
  beacons: [Beacon, Beacon];
  piles: [Record<Material, number>, Record<Material, number>];
  heroFalls: [number, number];
  goals: [number, number];
  turn: Side;
  turnNumber: number; // from 1, counting both sides
  active: number | null; // the piece being used this turn
  moved: boolean;
  digs: number; // blocks dug this turn
  acted: boolean;
  over: null | { winner: Side | null; why: 'beacon' | 'hero' | 'night' };
}
export type Action =
  | { type: 'dig'; at: number }
  | { type: 'build'; at: number; block: Material }
  | { type: 'stack'; at: number }
  | { type: 'steal'; at: number }
  | { type: 'attack'; at: number; target: number }
  | { type: 'burn'; at: number };
export interface Hit { damage: number; shoveTo: number | null; fall: number }

export type BedrockEvent =
  | 'moved' | 'dig' | 'crack' | 'crystal' | 'build' | 'stack' | 'steal' | 'hit' | 'fire' | 'burn'
  | 'drop' | 'out' | 'back' | 'won' | 'night';

export const other = (side: Side): Side => (side === 0 ? 1 : 0);
export const columnOf = (cell: number) => cell % COLUMNS;
export const rowOf = (cell: number) => Math.floor(cell / COLUMNS);
export const steps = (a: number, b: number) =>
  Math.max(Math.abs(columnOf(a) - columnOf(b)), Math.abs(rowOf(a) - rowOf(b)));
const step = (cell: number, dc: number, dr: number): number => {
  const c = columnOf(cell) + dc, r = rowOf(cell) + dr;
  return c < 0 || r < 0 || c >= COLUMNS || r >= ROWS ? -1 : r * COLUMNS + c;
};
const opposite = (cell: number) => CELLS - 1 - cell;

const STRAIGHT = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
const AROUND = [...STRAIGHT, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] as const;
const reach = (moves: readonly (readonly [number, number])[]) =>
  Array.from({ length: CELLS }, (_, cell) => moves.map(([c, r]) => step(cell, c, r)).filter((to) => to >= 0));
const NEXT_TO = reach(AROUND), BESIDE = reach(STRAIGHT), JUMP = reach(JUMPS);

/** Orange's beacon is at the top, and Teal's at the bottom. */
export const BEACON_AT: readonly [number, number] = [CELLS - COLUMNS + 2, COLUMNS - 3];
export const isBeacon = (cell: number) => cell === BEACON_AT[0] || cell === BEACON_AT[1];
const START: Record<Kind, number> = {
  guard: BEACON_AT[0] - COLUMNS, hero: BEACON_AT[0] + 1, dragon: BEACON_AT[0] + 2, scout: BEACON_AT[0] - 1,
};
const startOf = (kind: Kind, side: Side) => (side === 0 ? START[kind] : opposite(START[kind]));

/** Numbers from 0 to 1 that are always the same for a seed. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A new landscape, the same for both sides when you turn the board round. */
function landscape(random: () => number): Block[][] {
  const cells: Block[][] = Array.from({ length: CELLS }, () => []);
  const half = CELLS / 2;
  const open = [...Array(half).keys()].filter((c) => rowOf(c) >= 2);
  for (let cell = 0; cell < half; cell++) {
    const blocks: Block[] = ['earth'];
    if (rowOf(cell) >= 2) {
      const roll = random();
      if (roll < 0.22) blocks.push('stone');
      else if (roll < 0.42) blocks.push('wood', ...(random() < 0.35 ? ['wood' as const] : []));
      else if (roll < 0.72) blocks.push('earth');
    }
    cells[cell] = blocks;
  }
  // One crystal shows from the start, and the others have a block on top.
  for (let i = 0; i < B.crystalsEach; i++) {
    const cell = open.splice(Math.floor(random() * open.length), 1)[0]!;
    cells[cell] = i === 0 ? ['earth', 'crystal'] : ['earth', 'crystal', i === 1 ? 'earth' : 'stone'];
  }
  for (let cell = 0; cell < half; cell++) cells[opposite(cell)] = [...cells[cell]!];
  for (const cell of BEACON_AT) cells[cell] = [];
  return cells;
}

const copyState = (s: State): State => ({
  ...s,
  cells: s.cells.map((c) => c.slice()),
  cracked: s.cracked.slice(),
  pieces: s.pieces.map((p) => ({ ...p })),
  beacons: [{ ...s.beacons[0] }, { ...s.beacons[1] }],
  piles: [{ ...s.piles[0] }, { ...s.piles[1] }],
  heroFalls: [...s.heroFalls],
});

export class BedrockWorld {
  state: State;
  private history: State[] = [];

  constructor(
    seed: number,
    private readonly onEvent: (type: BedrockEvent, cell: number, side: Side, piece?: number) => void = () => {},
    /** How many crystals each side has to stack, so a stronger player can need more. */
    goals: readonly [number, number] = [B.crystalsToWin, B.crystalsToWin],
  ) {
    this.state = {
      cells: landscape(seeded(seed)),
      cracked: new Array<boolean>(CELLS).fill(false),
      pieces: ROSTER.map(({ kind, side }) => ({
        kind, side, at: startOf(kind, side), life: B.life, crystal: false, out: 0, rest: 0,
      })),
      beacons: [{ base: 1, crystals: 0 }, { base: 1, crystals: 0 }],
      piles: [{ earth: B.startEarth, wood: 0, stone: 0 }, { earth: B.startEarth, wood: 0, stone: 0 }],
      heroFalls: [0, 0],
      goals: [goals[0], goals[1]],
      turn: 0, turnNumber: 1, active: null, moved: false, digs: 0, acted: false, over: null,
    };
  }

  /** A silent copy to try things on. */
  clone(): BedrockWorld {
    const copy = Object.create(BedrockWorld.prototype) as BedrockWorld;
    Object.assign(copy, { state: copyState(this.state), history: [], onEvent: () => {} });
    return copy;
  }

  // ---- looking ----

  height(cell: number): number {
    for (const side of [0, 1] as const) {
      if (cell === BEACON_AT[side]) return this.state.beacons[side].base + this.state.beacons[side].crystals;
    }
    return this.state.cells[cell]!.length;
  }
  top(cell: number): Block | undefined { return this.state.cells[cell]!.at(-1); }
  pieceAt(cell: number): number { return this.state.pieces.findIndex((p) => p.at === cell); }
  private free(cell: number): boolean { return !isBeacon(cell) && this.pieceAt(cell) < 0; }
  get canUndo(): boolean { return this.history.length > 0; }
  /** Turns left for both sides together, before night. */
  get turnsLeft(): number { return B.days * 2 - this.state.turnNumber + 1; }

  canUse(id: number): boolean {
    const { pieces, turn, active, over } = this.state, p = pieces[id];
    return !over && !!p && p.side === turn && p.at >= 0 && (active === null || active === id);
  }

  /** Where a piece can go this turn. */
  moves(id: number): number[] {
    const { moved, acted, digs } = this.state;
    if (!this.canUse(id) || moved) return [];
    // Only a Scout can do something first and then move.
    if ((acted || digs > 0) && this.state.pieces[id]!.kind !== 'scout') return [];
    return this.movesFrom(id);
  }

  private movesFrom(id: number): number[] {
    const { kind, at } = this.state.pieces[id]!;
    const climb = B.climb[kind];
    const ok = (from: number, to: number) => this.free(to) && this.height(to) - this.height(from) <= climb;
    if (kind === 'hero') return NEXT_TO[at]!.filter((to) => ok(at, to));
    if (kind === 'scout') return JUMP[at]!.filter((to) => ok(at, to));
    const found = new Set<number>();
    if (kind === 'guard') {
      for (const one of BESIDE[at]!) {
        if (!ok(at, one)) continue;
        found.add(one);
        for (const two of BESIDE[one]!) if (two !== at && ok(one, two)) found.add(two);
      }
    } else {
      const ceiling = this.height(at) + climb;
      for (const [c, r] of AROUND) {
        for (let i = 1, to = step(at, c, r); i <= B.flight && to >= 0; i++, to = step(to, c, r)) {
          if (this.height(to) > ceiling) break;
          if (this.free(to)) found.add(to);
        }
      }
    }
    return [...found];
  }

  /** Everything a piece can do from where it is. */
  actions(id: number): Action[] {
    const { pieces, acted, digs, piles, beacons } = this.state;
    if (!this.canUse(id) || acted) return [];
    const me = pieces[id]!, out: Action[] = [];
    const home = BEACON_AT[me.side], away = BEACON_AT[other(me.side)];
    const digging = digs > 0; // a Scout's second block
    for (const at of NEXT_TO[me.at]!) {
      if (this.canDig(me, at)) out.push({ type: 'dig', at });
      if (digging) continue;
      if (at === away && this.canSteal(me)) out.push({ type: 'steal', at });
      if (at === home && me.crystal) out.push({ type: 'stack', at });
      const room = at === home ? beacons[me.side].base < B.maxHeight - 1
        : this.free(at) && this.height(at) < B.maxHeight && this.top(at) !== 'crystal';
      if (!room) continue;
      for (const block of MATERIALS) {
        if (piles[me.side][block] > 0 && (block !== 'stone' || me.kind === 'guard')) out.push({ type: 'build', at, block });
      }
    }
    if (digging) return out;
    pieces.forEach((p, target) => {
      if (p.side !== me.side && p.at >= 0 && this.hitOn(id, target)) out.push({ type: 'attack', at: p.at, target });
    });
    if (me.kind === 'dragon' && me.rest === 0) {
      for (const at of this.firePath(me.at)) {
        if (this.top(at) === 'wood' && this.pieceAt(at) < 0) out.push({ type: 'burn', at });
      }
    }
    return out;
  }

  private canDig(me: Piece, at: number): boolean {
    const top = this.top(at);
    return !!top && this.free(at) && (top !== 'crystal' || (me.kind !== 'dragon' && !me.crystal));
  }

  private canSteal(me: Piece): boolean {
    const { crystals } = this.state.beacons[other(me.side)];
    return crystals > 0 && me.kind !== 'dragon' && !me.crystal
      && steps(me.at, BEACON_AT[other(me.side)]) === 1
      && this.height(me.at) + 1 + B.stealReach >= this.height(BEACON_AT[other(me.side)]);
  }

  /** The cells a dragon's fire reaches. It goes into a higher block, but not past it. */
  private firePath(from: number): number[] {
    const cells: number[] = [], level = this.height(from);
    for (const [c, r] of AROUND) {
      for (let i = 1, at = step(from, c, r); i <= B.fireRange && at >= 0; i++, at = step(at, c, r)) {
        cells.push(at);
        if (this.height(at) > level || this.pieceAt(at) >= 0) break;
      }
    }
    return cells;
  }

  /** What an attack would do, or null if it can't be made. */
  hitOn(id: number, target: number, from = this.state.pieces[id]!.at): Hit | null {
    const me = this.state.pieces[id]!, them = this.state.pieces[target]!;
    if (them.at < 0 || from < 0) return null;
    const mine = this.height(from), theirs = this.height(them.at);
    if (me.kind === 'dragon') {
      if (me.rest > 0 || !this.firePath(from).includes(them.at)) return null;
    } else if (steps(from, them.at) !== 1 || theirs > mine + 1) return null;
    let damage = B.hit[me.kind] + (mine > theirs ? B.highGround : 0);
    let shoveTo: number | null = null, fall = 0;
    if (me.kind === 'guard') {
      const to = step(them.at, columnOf(them.at) - columnOf(from), rowOf(them.at) - rowOf(from));
      if (to >= 0 && this.free(to) && this.height(to) <= theirs) {
        shoveTo = to;
        fall = theirs - this.height(to);
        damage += Math.max(0, fall - B.fallFree);
      }
    }
    return { damage: Math.min(damage, B.maxHit), shoveTo, fall };
  }

  /** The most each piece of a side could lose in the other side's next turn. */
  threats(side: Side): number[] {
    const worst = this.state.pieces.map(() => 0);
    const look = this.clone();
    look.state.pieces.forEach((p, id) => {
      if (p.side === side || p.at < 0) return;
      p.rest = Math.max(0, p.rest - 1);
      const start = p.at;
      for (const from of [start, ...look.movesFrom(id)]) {
        p.at = from;
        look.state.pieces.forEach((q, target) => {
          if (q.side === side && q.at >= 0) worst[target] = Math.max(worst[target]!, look.hitOn(id, target)?.damage ?? 0);
        });
      }
      p.at = start;
    });
    return worst;
  }

  // ---- doing ----

  private remember(): void { this.history.push(copyState(this.state)); }
  undo(): void {
    const before = this.history.pop();
    if (before) this.state = before;
  }

  move(id: number, to: number): boolean {
    if (!this.moves(id).includes(to)) return false;
    this.remember();
    this.state.active = id;
    this.state.moved = true;
    this.state.pieces[id]!.at = to;
    this.onEvent('moved', to, this.state.turn, id);
    return true;
  }

  act(id: number, action: Action): boolean {
    const s = this.state;
    const allowed = this.actions(id).some((a) => a.type === action.type && a.at === action.at
      && (a.type !== 'build' || a.block === (action as { block?: Material }).block));
    if (!allowed) return false;
    this.remember();
    const me = s.pieces[id]!, side = me.side, { at } = action;
    s.active = id;
    s.acted = true;
    switch (action.type) {
      case 'dig': this.dig(me, at, id); break;
      case 'build':
        s.piles[side][action.block]--;
        if (at === BEACON_AT[side]) s.beacons[side].base++;
        else s.cells[at]!.push(action.block);
        s.cracked[at] = false;
        this.onEvent('build', at, side, id);
        break;
      case 'stack':
        me.crystal = false;
        s.beacons[side].crystals++;
        this.onEvent('stack', at, side, id);
        if (s.beacons[side].crystals >= s.goals[side]) this.finish(side, 'beacon');
        break;
      case 'steal':
        s.beacons[other(side)].crystals--;
        me.crystal = true;
        this.onEvent('steal', at, side, id);
        break;
      case 'burn':
        while (this.top(at) === 'wood') s.cells[at]!.pop();
        me.rest = B.fireRest;
        this.onEvent('burn', at, side, id);
        break;
      case 'attack': this.attack(id, action.target);
    }
    return true;
  }

  private dig(me: Piece, at: number, id: number): void {
    const s = this.state, column = s.cells[at]!, block = this.top(at)!;
    s.digs++;
    if (block === 'crystal') {
      column.pop();
      me.crystal = true;
      this.onEvent('crystal', at, me.side, id);
    } else if (block === 'stone' && me.kind !== 'guard' && !s.cracked[at]) {
      s.cracked[at] = true;
      this.onEvent('crack', at, me.side, id);
    } else {
      column.pop();
      s.cracked[at] = false;
      s.piles[me.side][block]++;
      this.onEvent('dig', at, me.side, id);
    }
    if (me.kind === 'scout' && s.digs < B.scoutDigs) s.acted = false;
  }

  private attack(id: number, target: number): void {
    const s = this.state, me = s.pieces[id]!, them = s.pieces[target]!;
    const { damage, shoveTo } = this.hitOn(id, target)!;
    const was = them.at;
    if (me.kind === 'dragon') {
      me.rest = B.fireRest;
      this.onEvent('fire', was, me.side, id);
    }
    if (shoveTo !== null) them.at = shoveTo;
    them.life -= damage;
    this.onEvent('hit', them.at, me.side, target);
    if (them.crystal) this.drop(them, target);
    if (them.life > 0) return;
    this.onEvent('out', them.at, them.side, target);
    them.life = 0;
    them.at = -1;
    them.out = B.outTurns;
    if (them.kind === 'hero' && ++s.heroFalls[them.side] >= B.heroLives) this.finish(me.side, 'hero');
  }

  /** A crystal lands beside whoever dropped it, as low as it can and nearest the middle. */
  private drop(from: Piece, id: number): void {
    const middle = (c: number) => Math.abs(rowOf(c) - (ROWS - 1) / 2);
    const to = NEXT_TO[from.at]!
      .filter((c) => this.free(c) && this.height(c) < B.maxHeight)
      .sort((a, b) => this.height(a) - this.height(b) || middle(a) - middle(b))[0];
    if (to === undefined) return; // nowhere to fall, so it is kept
    from.crystal = false;
    this.state.cells[to]!.push('crystal');
    this.state.cracked[to] = false;
    this.onEvent('drop', to, from.side, id);
  }

  endTurn(): void {
    const s = this.state;
    if (s.over) return;
    this.history = [];
    s.turn = other(s.turn);
    s.turnNumber++;
    s.active = null;
    s.moved = s.acted = false;
    s.digs = 0;
    if (s.turnNumber > B.days * 2) {
      this.nightfall();
      return;
    }
    s.pieces.forEach((p, id) => {
      if (p.side !== s.turn) return;
      if (p.rest > 0) p.rest--;
      if (p.at < 0) {
        if (p.out > 0) p.out--;
        else this.comeBack(p, id);
      }
    });
  }

  private comeBack(p: Piece, id: number): void {
    const home = BEACON_AT[p.side];
    const at = [...Array(CELLS).keys()].filter((c) => this.free(c))
      .sort((a, b) => steps(a, home) - steps(b, home) || this.height(a) - this.height(b))[0]!;
    p.at = at;
    p.life = B.backLife;
    this.onEvent('back', at, p.side, id);
  }

  /** The most crystals on a beacon wins, and then the most life left. */
  private nightfall(): void {
    const { beacons, pieces } = this.state;
    const life = (side: Side) => pieces.reduce((n, p) => n + (p.side === side ? p.life : 0), 0);
    const { goals } = this.state;
    // Whoever is closest to finishing their beacon, if they need different numbers.
    const lead = (goals[1] - beacons[1].crystals) - (goals[0] - beacons[0].crystals) || life(0) - life(1);
    this.finish(lead === 0 ? null : lead > 0 ? 0 : 1, 'night');
  }

  private finish(winner: Side | null, why: 'beacon' | 'hero' | 'night'): void {
    this.state.over = { winner, why };
    this.onEvent(why === 'night' ? 'night' : 'won', BEACON_AT[winner ?? 0], winner ?? 0);
  }
}
