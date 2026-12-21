import { CONFIG } from '../config';

/**
 * The rules of Showdown. Each side has four pieces, but only one fighter each
 * is on the board at a time and the rest wait on the bench. Nothing here
 * knows about the screen.
 */

const S = CONFIG.showdown;

export type Kind = 'dragon' | 'guard' | 'hero' | 'scout';
export type Side = 0 | 1;
export type Terrain = 'plain' | 'hill' | 'forest' | 'spring' | 'gone';
export type Power = 'tough' | 'strong' | 'armour' | 'heal' | 'shield' | 'boost' | 'double' | 'jump';
export const POWERS: readonly Power[] = ['tough', 'strong', 'armour', 'heal', 'shield', 'boost', 'double', 'jump'];
/** These change the piece for the whole game, and the rest are used once. */
export const LASTING: ReadonlySet<Power> = new Set(['tough', 'strong', 'armour']);

export const SIDE_NAMES = ['Teal', 'Orange'] as const;
export const KIND_NAMES: Record<Kind, string> = {
  dragon: 'Dragon', guard: 'Guard', hero: 'Hero', scout: 'Scout',
};
export const POWER_NAMES: Record<Power, string> = {
  tough: 'Tough', strong: 'Strong', armour: 'Armour', heal: 'Heal',
  shield: 'Shield', boost: 'Power hit', double: 'Double hit', jump: 'Pounce',
};
export const POWER_HELP: Record<Power, string> = {
  tough: `${S.power.tough} more life`,
  strong: `${S.power.strong} more attack`,
  armour: `${S.power.armour} more defence`,
  heal: `Your fighter gets ${S.power.heal} life back`,
  shield: 'Your fighter takes nothing from the next hit',
  boost: `Attack with ${S.power.boost} extra`,
  double: `Attack twice, with ${S.power.double} less each time`,
  jump: 'Jump next to the other fighter and attack, using your move as well',
};
/** In the order of the printed bases, like Ember and Bedrock. */
export const ROSTER: readonly { kind: Kind; side: Side }[] = [
  { kind: 'dragon', side: 0 }, { kind: 'guard', side: 0 }, { kind: 'hero', side: 0 }, { kind: 'scout', side: 0 },
  { kind: 'scout', side: 1 }, { kind: 'guard', side: 1 }, { kind: 'dragon', side: 1 }, { kind: 'hero', side: 1 },
];
export const BENCH = -1, OUT = -2;

export interface Piece {
  kind: Kind;
  side: Side;
  at: number; // a cell, BENCH or OUT
  life: number;
  max: number;
  attack: number;
  defence: number;
  powers: Power[]; // the ones still to use
  shield: boolean;
}
/** What happens at the end of this round, shown from the start of it. */
export interface Change { cell: number; to: Terrain | 'lightning' }
export interface State {
  columns: number;
  rows: number;
  cells: Terrain[];
  next: Change[];
  pieces: Piece[];
  rage: [number, number];
  turn: Side;
  round: number; // from 1
  moved: boolean;
  acted: boolean;
  over: null | { winner: Side | null; why: 'out' | 'time' };
}
export type Action = { type: 'attack' } | { type: 'power'; holder: number; power: Power; to?: number };
export interface Hit {
  damage: number;
  attack: number;
  defence: number;
  strong: boolean;
  hill: boolean;
  forest: boolean;
  rage: number;
  boost: number;
  shield: boolean;
  times: number;
}

export type ShowdownEvent =
  | 'chose' | 'moved' | 'swap' | 'hit' | 'shield' | 'out' | 'heal' | 'power' | 'jump'
  | 'lightning' | 'change' | 'crumble' | 'spring' | 'round' | 'won';
export type ShowdownListener = (type: ShowdownEvent, cell: number, side: Side, piece?: number) => void;

export const other = (side: Side): Side => (side === 0 ? 1 : 0);
export const sideOf = (id: number): Side => ROSTER[id]!.side;
const teamOf = (side: Side) => (side === 0 ? [0, 1, 2, 3] : [4, 5, 6, 7]);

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

const copyState = (s: State): State => ({
  ...s,
  cells: [...s.cells],
  next: s.next.map((c) => ({ ...c })),
  pieces: s.pieces.map((p) => ({ ...p, powers: [...p.powers] })),
  rage: [...s.rage],
  over: s.over && { ...s.over },
});

export interface ShowdownOptions { seed: number; columns?: number; rows?: number }

export class ShowdownWorld {
  state: State;
  private history: State[] = [];
  private readonly random: () => number;

  constructor(options: ShowdownOptions, private readonly onEvent: ShowdownListener = () => {}) {
    const [columns, rows] = [options.columns ?? S.columns, options.rows ?? S.rows];
    this.random = seeded(options.seed);
    this.state = {
      columns, rows,
      cells: Array.from({ length: columns * rows }, (): Terrain => 'plain'),
      next: [],
      pieces: ROSTER.map(({ kind, side }) => {
        const card = S.cards[kind];
        return {
          kind, side, at: BENCH, life: card.life, max: card.life, attack: card.attack, defence: card.defence,
          powers: [], shield: false,
        };
      }),
      rage: [0, 0],
      turn: 0,
      round: 1,
      moved: false,
      acted: false,
      over: null,
    };
    this.lay();
    this.state.next = this.plan();
  }

  /** For looking ahead without changing anything. */
  clone(): ShowdownWorld {
    const copy = Object.create(ShowdownWorld.prototype) as ShowdownWorld;
    Object.assign(copy, { state: copyState(this.state), history: [], random: this.random, onEvent: () => {} });
    return copy;
  }

  // ---- the board ----

  get cellCount(): number { return this.state.columns * this.state.rows; }
  columnOf(cell: number): number { return cell % this.state.columns; }
  rowOf(cell: number): number { return Math.floor(cell / this.state.columns); }
  steps(a: number, b: number): number {
    return Math.max(Math.abs(this.columnOf(a) - this.columnOf(b)), Math.abs(this.rowOf(a) - this.rowOf(b)));
  }
  /** The same square seen from the other side, so the board is always fair. */
  mirror(cell: number): number { return this.cellCount - 1 - cell; }
  live(cell: number): boolean { return cell >= 0 && cell < this.cellCount && this.state.cells[cell] !== 'gone'; }
  private around(cell: number): number[] {
    const out: number[] = [];
    const c = this.columnOf(cell), r = this.rowOf(cell);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc, rr = r + dr;
        if ((dc || dr) && cc >= 0 && rr >= 0 && cc < this.state.columns && rr < this.state.rows) {
          out.push(rr * this.state.columns + cc);
        }
      }
    }
    return out;
  }

  /** Hills and forests, the same for both sides, and never on the starting squares. */
  private lay(): void {
    const { cells } = this.state;
    const homes = new Set([this.entry(0), this.entry(1)]);
    const open = [...Array(Math.floor(this.cellCount / 2)).keys()]
      .filter((c) => !homes.has(c) && !homes.has(this.mirror(c)) && this.mirror(c) !== c);
    const place = (terrain: Terrain, n: number) => {
      for (let i = 0; i < n && open.length > 0; i++) {
        const cell = open.splice(Math.floor(this.random() * open.length), 1)[0]!;
        cells[cell] = cells[this.mirror(cell)] = terrain;
      }
    };
    place('hill', S.hills);
    place('forest', S.forests);
  }

  /** What will change at the end of the round that is starting. */
  private plan(): Change[] {
    const { round, columns, rows } = this.state;
    if (round >= S.rounds) return [];
    const out: Change[] = [];
    if ((S.crumbleRounds as readonly number[]).includes(round)) {
      const liveRows = [...Array(rows).keys()].filter((r) => this.live(r * columns + this.liveColumns()[0]!));
      const liveColumns = this.liveColumns();
      const edges = liveRows.length >= 4 ? [liveRows[0]!, liveRows.at(-1)!].flatMap((r) => liveColumns.map((c) => r * columns + c))
        : liveColumns.length >= 4 ? [liveColumns[0]!, liveColumns.at(-1)!].flatMap((c) => liveRows.map((r) => r * columns + c))
          : [];
      for (const cell of edges) out.push({ cell, to: 'gone' });
      if (out.length > 0) return out;
    }
    const half = [...Array(Math.floor(this.cellCount / 2)).keys()]
      .filter((c) => this.live(c) && this.mirror(c) !== c);
    const pick = () => half.splice(Math.floor(this.random() * half.length), 1)[0];
    const cell = pick();
    if (cell !== undefined) {
      const choices = (['hill', 'forest', 'spring', 'plain'] as const).filter((t) => t !== this.state.cells[cell]);
      const to = choices[Math.floor(this.random() * choices.length)]!;
      out.push({ cell, to }, { cell: this.mirror(cell), to });
    }
    if (round % S.lightningEvery === 0) {
      const strike = pick();
      if (strike !== undefined) out.push({ cell: strike, to: 'lightning' }, { cell: this.mirror(strike), to: 'lightning' });
    }
    return out;
  }

  private liveColumns(): number[] {
    const { columns, rows } = this.state;
    return [...Array(columns).keys()].filter((c) => [...Array(rows).keys()].some((r) => this.live(r * columns + c)));
  }

  /** Where a new fighter comes on: its own end, as near the middle as there is room. */
  entry(side: Side): number {
    const { columns, rows } = this.state;
    const home = side === 0 ? 0 : columns - 1;
    const middle = side === 0 ? Math.floor((rows - 1) / 2) : Math.ceil((rows - 1) / 2);
    let best = -1, bestScore = Infinity;
    for (let cell = 0; cell < this.cellCount; cell++) {
      if (!this.live(cell) || this.pieceAt(cell) >= 0) continue;
      const score = Math.abs(this.columnOf(cell) - home) * 10 + Math.abs(this.rowOf(cell) - middle);
      if (score < bestScore) { best = cell; bestScore = score; }
    }
    return best;
  }

  pieceAt(cell: number): number {
    return this.state.pieces.findIndex((p) => p.at === cell);
  }
  fighter(side: Side): number {
    return this.state.pieces.findIndex((p) => p.side === side && p.at >= 0);
  }
  bench(side: Side): number[] {
    return teamOf(side).filter((id) => this.state.pieces[id]!.at === BENCH);
  }
  left(side: Side): number {
    return teamOf(side).filter((id) => this.state.pieces[id]!.at !== OUT).length;
  }
  lifeLeft(side: Side): number {
    return teamOf(side).reduce((n, id) => n + this.state.pieces[id]!.life, 0);
  }

  // ---- before the game ----

  /** A power card from the training camp. */
  give(id: number, power: Power): void {
    const p = this.state.pieces[id]!;
    if (power === 'tough') { p.max += S.power.tough; p.life += S.power.tough; } else if (power === 'strong') p.attack += S.power.strong;
    else if (power === 'armour') p.defence += S.power.armour;
    else p.powers.push(power);
  }

  /** Both sides choose their first fighter without seeing the other's choice. */
  start(teal: number, orange: number): void {
    for (const id of [teal, orange]) {
      const p = this.state.pieces[id]!;
      if (p.at !== BENCH) continue;
      p.at = this.entry(p.side);
      this.onEvent('chose', p.at, p.side, id);
    }
  }

  // ---- what can be done ----

  /** The side to play has nobody on the board, so it has to bring someone on first. */
  get choosing(): boolean {
    const { turn, over } = this.state;
    return !over && this.fighter(turn) < 0 && this.bench(turn).length > 0;
  }

  canChoose(id: number): boolean {
    return this.choosing && this.bench(this.state.turn).includes(id);
  }

  /** Squares the fighter can move to. A Dragon flies over the other fighter. */
  moves(): number[] {
    const { turn, moved, over } = this.state;
    const id = this.fighter(turn);
    if (over || moved || id < 0) return [];
    return this.reach(id, S.cards[this.state.pieces[id]!.kind].moves);
  }

  private reach(id: number, steps: number): number[] {
    const me = this.state.pieces[id]!, flies = me.kind === 'dragon';
    const enemy = this.state.pieces[this.fighter(other(me.side))]?.at ?? -1;
    const seen = new Map([[me.at, 0]]);
    let edge = [me.at];
    for (let n = 1; n <= steps; n++) {
      const next: number[] = [];
      for (const cell of edge) {
        for (const to of this.around(cell)) {
          if (seen.has(to) || !this.live(to) || (to === enemy && !flies)) continue;
          seen.set(to, n);
          next.push(to);
        }
      }
      edge = next;
    }
    return [...seen.keys()].filter((c) => c !== me.at && c !== enemy);
  }

  /** Bench pieces that could swap with the fighter, using the move. */
  swaps(): number[] {
    const { turn, moved, over } = this.state;
    if (over || moved || this.fighter(turn) < 0) return [];
    return this.bench(turn);
  }

  inReach(id: number, target: number): boolean {
    const a = this.state.pieces[id]!, b = this.state.pieces[target]!;
    return a.at >= 0 && b.at >= 0 && this.steps(a.at, b.at) <= S.cards[a.kind].reach;
  }

  /** Everything the side to play could use its action on. */
  actions(): Action[] {
    const { turn, acted, over } = this.state;
    const me = this.fighter(turn), them = this.fighter(other(turn));
    if (over || acted || me < 0) return [];
    const out: Action[] = [];
    const close = them >= 0 && this.inReach(me, them);
    if (close) out.push({ type: 'attack' });
    const fighter = this.state.pieces[me]!;
    for (const holder of teamOf(turn)) {
      const p = this.state.pieces[holder]!;
      if (p.at === OUT) continue;
      for (const power of new Set(p.powers)) {
        if ((power === 'boost' || power === 'double') && !close) continue;
        if (power === 'jump' && (them < 0 || this.state.moved)) continue;
        if (power === 'heal' && fighter.life >= fighter.max) continue;
        if (power === 'shield' && fighter.shield) continue;
        if (power === 'jump') {
          for (let to = 0; to < this.cellCount; to++) {
            if (this.live(to) && this.pieceAt(to) < 0 && this.steps(to, this.state.pieces[them]!.at) === 1) {
              out.push({ type: 'power', holder, power, to });
            }
          }
          continue;
        }
        out.push({ type: 'power', holder, power });
      }
    }
    return out;
  }

  /** What an attack would do now, so it can be shown before it happens. */
  hitOn(id: number, target: number, boost = 0, times = 1): Hit {
    const a = this.state.pieces[id]!, b = this.state.pieces[target]!;
    const hill = a.at >= 0 && this.state.cells[a.at] === 'hill';
    const forest = b.at >= 0 && this.state.cells[b.at] === 'forest';
    const strong = S.cards[a.kind].strong === b.kind;
    const rage = this.state.rage[a.side] * S.rage;
    const attack = a.attack + rage + (hill ? S.hill : 0) + boost;
    const defence = b.defence + (forest ? S.forest : 0);
    const raw = attack - defence + (strong ? S.strongBonus : 0);
    const one = Math.min(Math.ceil(b.max / 2), Math.max(S.minHit, raw));
    // A shield takes the first hit.
    const damage = Math.min(b.life, one * (times - (b.shield ? 1 : 0)));
    return { damage, attack, defence, strong, hill, forest, rage, boost, shield: b.shield, times };
  }

  /** What using the action would do, for showing it first. */
  preview(action: Action): Hit | null {
    const { turn } = this.state;
    const me = this.fighter(turn), them = this.fighter(other(turn));
    if (me < 0 || them < 0) return null;
    if (action.type === 'attack') return this.hitOn(me, them);
    if (action.power === 'boost') return this.hitOn(me, them, S.power.boost);
    if (action.power === 'double') return this.hitOn(me, them, -S.power.double, 2);
    if (action.power === 'jump' && action.to !== undefined) {
      const look = this.clone();
      look.state.pieces[me]!.at = action.to;
      return look.hitOn(me, them);
    }
    return null;
  }

  // ---- doing ----

  private remember(): void { this.history.push(copyState(this.state)); }
  get canUndo(): boolean { return this.history.length > 0; }
  undo(): void {
    const before = this.history.pop();
    if (before) this.state = before;
  }

  /** Bring a piece on when the side has nobody on the board. This is free. */
  choose(id: number): boolean {
    if (!this.canChoose(id)) return false;
    const at = this.entry(this.state.turn);
    if (at < 0) return false;
    this.remember();
    this.state.pieces[id]!.at = at;
    this.onEvent('chose', at, this.state.turn, id);
    return true;
  }

  move(to: number): boolean {
    if (!this.moves().includes(to)) return false;
    this.remember();
    const id = this.fighter(this.state.turn);
    this.state.pieces[id]!.at = to;
    this.state.moved = true;
    this.onEvent('moved', to, this.state.turn, id);
    return true;
  }

  /** Swap the fighter for a piece from the bench. This uses the move. */
  swap(id: number): boolean {
    if (!this.swaps().includes(id)) return false;
    this.remember();
    const out = this.state.pieces[this.fighter(this.state.turn)]!;
    const at = out.at;
    out.at = BENCH;
    this.state.pieces[id]!.at = at;
    this.state.moved = true;
    this.onEvent('swap', at, this.state.turn, id);
    return true;
  }

  act(action: Action): boolean {
    const allowed = this.actions().some((a) => a.type === action.type
      && (a.type === 'attack' || (action.type === 'power' && a.holder === action.holder && a.power === action.power
        && a.to === action.to)));
    if (!allowed) return false;
    this.remember();
    const s = this.state, side = s.turn;
    const me = this.fighter(side), them = this.fighter(other(side));
    const fighter = s.pieces[me]!;
    s.acted = true;
    if (action.type === 'attack') { this.strike(me, them); return true; }
    const holder = s.pieces[action.holder]!;
    holder.powers.splice(holder.powers.indexOf(action.power), 1);
    this.onEvent('power', fighter.at, side, action.holder);
    switch (action.power) {
      case 'heal':
        fighter.life = Math.min(fighter.max, fighter.life + S.power.heal);
        this.onEvent('heal', fighter.at, side, me);
        break;
      case 'shield':
        fighter.shield = true;
        this.onEvent('shield', fighter.at, side, me);
        break;
      case 'boost': this.strike(me, them, S.power.boost); break;
      case 'double':
        this.strike(me, them, -S.power.double);
        if (!s.over && s.pieces[them]!.at >= 0) this.strike(me, them, -S.power.double);
        break;
      case 'jump':
        fighter.at = action.to!;
        s.moved = true;
        this.onEvent('jump', fighter.at, side, me);
        this.strike(me, them);
        break;
      default:
    }
    return true;
  }

  private strike(id: number, target: number, boost = 0): void {
    const b = this.state.pieces[target]!;
    const hit = this.hitOn(id, target, boost);
    if (b.shield) {
      b.shield = false;
      this.onEvent('shield', b.at, b.side, target);
      return;
    }
    this.hurt(target, hit.damage);
  }

  private hurt(id: number, damage: number): void {
    const p = this.state.pieces[id]!;
    p.life = Math.max(0, p.life - damage);
    this.onEvent('hit', p.at, p.side, id);
    if (p.life > 0) return;
    const at = p.at;
    p.at = OUT;
    p.shield = false;
    this.state.rage[p.side]++;
    this.onEvent('out', at, p.side, id);
    this.checkWin();
  }

  private checkWin(): void {
    const s = this.state;
    if (s.over) return;
    const gone = ([0, 1] as const).filter((side) => this.left(side) === 0);
    if (gone.length === 2) s.over = { winner: null, why: 'out' };
    else if (gone.length === 1) s.over = { winner: other(gone[0]!), why: 'out' };
    if (s.over && s.over.winner !== null) this.onEvent('won', this.state.pieces[this.fighter(s.over.winner)]?.at ?? 0, s.over.winner);
  }

  /** The turn is over. After both sides have played, the board changes. */
  endTurn(): void {
    const s = this.state;
    if (s.over || this.choosing) return;
    this.history = [];
    if (s.turn === 1) this.endRound();
    if (s.over) return;
    s.turn = other(s.turn);
    s.moved = s.acted = false;
    this.startTurn();
  }

  private endRound(): void {
    const s = this.state;
    for (const { cell, to } of s.next) {
      if (to === 'lightning') {
        this.onEvent('lightning', cell, s.turn);
        const id = this.pieceAt(cell);
        if (id >= 0) this.hurt(id, S.lightning);
      } else {
        s.cells[cell] = to;
        this.onEvent(to === 'gone' ? 'crumble' : 'change', cell, s.turn);
      }
    }
    // Anyone left standing on a square that has gone steps inwards.
    for (const p of s.pieces) {
      if (p.at < 0 || this.live(p.at)) continue;
      let best = -1, bestScore = Infinity;
      for (let cell = 0; cell < this.cellCount; cell++) {
        if (!this.live(cell) || this.pieceAt(cell) >= 0) continue;
        const score = this.steps(p.at, cell) * 10 + Math.abs(this.columnOf(cell) - (s.columns - 1) / 2);
        if (score < bestScore) { best = cell; bestScore = score; }
      }
      p.at = best;
    }
    if (s.over) return;
    if (s.round >= S.rounds) {
      const [a, b] = [this.lifeLeft(0), this.lifeLeft(1)];
      s.over = { winner: a === b ? null : a > b ? 0 : 1, why: 'time' };
      if (s.over.winner !== null) this.onEvent('won', 0, s.over.winner);
      return;
    }
    s.round++;
    s.next = this.plan();
    this.onEvent('round', 0, s.turn);
  }

  private startTurn(): void {
    const s = this.state, side = s.turn;
    const me = this.fighter(side);
    if (me >= 0 && s.cells[s.pieces[me]!.at] === 'spring') {
      const p = s.pieces[me]!;
      if (p.life < p.max) {
        p.life = Math.min(p.max, p.life + S.spring);
        this.onEvent('spring', p.at, side, me);
      }
    }
  }

  /** The most the other fighter could take off ours in its next turn, moving first if it likes. */
  danger(side: Side): number {
    const me = this.fighter(side), them = this.fighter(other(side));
    if (me < 0 || them < 0) return 0;
    const look = this.clone();
    const t = look.state.pieces[them]!, start = t.at;
    const reach = S.cards[t.kind].reach;
    const powers = this.state.pieces.filter((p) => p.side === t.side && p.at !== OUT).flatMap((p) => p.powers);
    const boost = powers.includes('boost') ? S.power.boost : 0;
    const times = powers.includes('double') ? 2 : 1;
    let worst = 0;
    look.state.moved = false;
    look.state.turn = other(side);
    for (const from of [start, ...look.moves()]) {
      if (look.steps(from, look.state.pieces[me]!.at) > reach) continue;
      t.at = from;
      const one = look.hitOn(them, me, boost).damage, two = look.hitOn(them, me, -S.power.double, times).damage;
      worst = Math.max(worst, one, two);
    }
    return worst;
  }
}
