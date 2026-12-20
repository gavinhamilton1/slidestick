import { CONFIG } from '../config';

/** The rules of Ember. Positions are in mm, and nothing here knows about the screen. */

const E = CONFIG.ember;

export type Side = 0 | 1;
export type Kind = 'dragon' | 'hero' | 'guard' | 'scout';
export interface Point { x: number; y: number }

export interface Piece extends Point {
  kind: Kind;
  side: Side;
  /** Turns until it comes back, or 0 while it is on the board. */
  out: number;
  moved: boolean;
}

export interface Fire { from: Point; to: Point; left: number }

export interface Move { id: number; from: Point }

export interface Fight {
  target: number;
  /** Everyone taking part, including the attacker and the one attacked. */
  attackers: number[];
  defenders: number[];
  outcome: 'win' | 'standoff' | 'lose';
}

export interface EmberState {
  pieces: Piece[];
  /** `fuse` is how many more turns it can lie there before it flares. */
  ember: Point & { carrier: number | null; fuse: number };
  fires: Fire[];
  turn: Side;
  turnNumber: number;
  movesLeft: number;
  winner: Side | null;
}

export type EmberEvent = 'moved' | 'pickUp' | 'fire' | 'standoff' | 'out' | 'back' | 'flare' | 'turn' | 'won';
export type EmberListener = (type: EmberEvent, at: Point, side: Side) => void;

/**
 * In the order of the bases: piece 0 stands on base 1, and so on. The dragons
 * are the tallest, so they get the two steadiest bases.
 */
export const ROSTER: readonly { kind: Kind; side: Side }[] = [
  { kind: 'dragon', side: 0 }, { kind: 'guard', side: 0 }, { kind: 'hero', side: 0 }, { kind: 'scout', side: 0 },
  { kind: 'scout', side: 1 }, { kind: 'guard', side: 1 }, { kind: 'dragon', side: 1 }, { kind: 'hero', side: 1 },
];
export const SIDE_NAMES = ['Teal', 'Orange'] as const;
export const KIND_NAMES: Record<Kind, string> = {
  dragon: 'Dragon', hero: 'Hero', guard: 'Guard', scout: 'Scout',
};
const START_ORDER: readonly Kind[] = ['dragon', 'hero', 'guard', 'scout'];

export const other = (side: Side): Side => (side === 0 ? 1 : 0);
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function nearestOnLine(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const k = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return { x: a.x + k * dx, y: a.y + k * dy };
}

/** Something a piece can't come closer to than `radius`. */
interface Obstacle { from: Point; to: Point; radius: number }

export class EmberWorld {
  state: EmberState;
  move: Move | null = null;
  private obstacles: Obstacle[] = [];
  private history: EmberState[] = [];

  constructor(
    public width: number, public height: number, private readonly onEvent: EmberListener = () => {},
  ) {
    this.state = {
      pieces: ROSTER.map(({ kind, side }) => ({ kind, side, ...this.startOf(kind, side), out: 0, moved: false })),
      ember: { x: width / 2, y: height / 2, carrier: null, fuse: E.fuseTurns },
      fires: [], turn: 0, turnNumber: 1, movesLeft: E.firstTurnMoves, winner: null,
    };
  }

  /** A silent copy to try moves on. */
  clone(): EmberWorld {
    const copy = new EmberWorld(this.width, this.height);
    copy.state = structuredClone(this.state);
    return copy;
  }

  /** The window changed shape, so keep everything in proportion. */
  resize(width: number, height: number): void {
    const kx = width / this.width, ky = height / this.height;
    if (kx === 1 && ky === 1) return;
    this.cancel();
    this.width = width;
    this.height = height;
    const fix = (p: Point) => { p.x *= kx; p.y *= ky; };
    for (const s of [this.state, ...this.history]) {
      s.pieces.forEach(fix);
      fix(s.ember);
      for (const f of s.fires) { fix(f.from); fix(f.to); }
    }
  }

  get unit(): number {
    return this.width / E.boardWidth;
  }

  startOf(kind: Kind, side: Side): Point {
    const x = E.home / 2 + 1;
    return {
      x: side === 0 ? x : this.width - x,
      // Turned round for the other side, so both see the same board from their end.
      y: this.height * ((side === 0 ? START_ORDER.indexOf(kind) : 3 - START_ORDER.indexOf(kind)) + 0.5) / 4,
    };
  }

  reachOf(id: number): number {
    const carrying = this.state.ember.carrier === id;
    return (carrying ? E.carryReach : E.reach[this.state.pieces[id]!.kind]) * this.unit;
  }

  canMove(id: number): boolean {
    const p = this.state.pieces[id]!;
    return this.state.winner === null && this.state.movesLeft > 0
      && p.side === this.state.turn && p.out === 0 && !p.moved;
  }

  isHome(x: number, side: Side): boolean {
    return side === 0 ? x <= E.home : x >= this.width - E.home;
  }

  // ---- moving ----

  begin(id: number): boolean {
    if (this.move || !this.canMove(id)) return false;
    const { x, y } = this.state.pieces[id]!;
    this.move = { id, from: { x, y } };
    this.obstacles = this.obstaclesFor(id);
    return true;
  }

  /** Move towards a point and stop at whatever is in the way. */
  drag(x: number, y: number): void {
    if (!this.move) return;
    const p = this.state.pieces[this.move.id]!;
    const goal = this.inReach({ x, y });
    if (p.kind === 'dragon') {
      const landing = this.settle(goal);
      if (landing) Object.assign(p, landing);
      return;
    }
    for (let i = 0; i < 400; i++) {
      const d = dist(p, goal);
      if (d < 0.05) return;
      const k = Math.min(1, E.slideStep / d);
      const next = this.settle({ x: p.x + (goal.x - p.x) * k, y: p.y + (goal.y - p.y) * k });
      if (!next || dist(next, goal) > d - 0.005 || dist(next, p) > 2 * E.slideStep) return;
      p.x = next.x;
      p.y = next.y;
    }
  }

  get hasMoved(): boolean {
    return this.move !== null && dist(this.state.pieces[this.move.id]!, this.move.from) >= E.minMove;
  }

  /** Put it back where it came from. */
  cancel(): void {
    if (this.move) Object.assign(this.state.pieces[this.move.id]!, this.move.from);
    this.move = null;
  }

  /** End the move here. Returns false if the piece hasn't really moved. */
  finish(): boolean {
    const { move, state } = this;
    if (!move) return false;
    if (!this.hasMoved) { this.cancel(); return false; }
    const p = state.pieces[move.id]!;
    const before = structuredClone(state);
    Object.assign(before.pieces[move.id]!, move.from);
    this.history.push(before);
    this.move = null;
    p.moved = true;
    state.movesLeft--;
    this.onEvent('moved', p, p.side);

    const flown = dist(p, move.from);
    if (p.kind === 'dragon' && flown > E.fireFromStart + E.fireFromEnd) {
      const at = (mm: number) => ({
        x: move.from.x + ((p.x - move.from.x) * mm) / flown, y: move.from.y + ((p.y - move.from.y) * mm) / flown,
      });
      state.fires.push({ from: at(E.fireFromStart), to: at(flown - E.fireFromEnd), left: E.fireTurns });
      this.onEvent('fire', p, p.side);
    }
    if (p.kind === 'hero' && state.ember.carrier === null && dist(p, state.ember) <= E.pickUp) {
      state.ember.carrier = move.id;
      this.onEvent('pickUp', p, p.side);
    }
    this.resolve(move.id);
    if (state.ember.carrier === move.id && this.isHome(p.x, p.side)) {
      state.winner = p.side;
      this.onEvent('won', p, p.side);
    }
    return true;
  }

  // ---- fighting ----

  /** What would happen if this piece stopped where it is now. */
  fightFor(id: number): Fight | null {
    const { pieces, ember } = this.state;
    const me = pieces[id]!;
    let best: Fight | null = null, bestScore = -Infinity;
    pieces.forEach((enemy, target) => {
      if (enemy.out > 0 || enemy.side === me.side || dist(me, enemy) > E.touch) return;
      const near = (side: Side) => pieces.map((_, i) => i).filter((i) => {
        const p = pieces[i]!;
        return p.out === 0 && p.side === side && (i === id || dist(p, enemy) <= E.help);
      });
      const attackers = near(me.side), defenders = near(enemy.side);
      const lead = attackers.length - defenders.length;
      // With a choice, go for the fight that turns out best, then the one carrying the ember.
      const score = lead * 10 + (ember.carrier === target ? 5 : enemy.kind === 'hero' ? 2 : 0);
      if (score <= bestScore) return;
      bestScore = score;
      best = { target, attackers, defenders, outcome: lead > 0 ? 'win' : lead < 0 ? 'lose' : 'standoff' };
    });
    return best;
  }

  private resolve(id: number): void {
    const fight = this.fightFor(id);
    if (!fight) return;
    if (fight.outcome === 'standoff') {
      this.onEvent('standoff', this.state.pieces[fight.target]!, this.state.pieces[id]!.side);
      return;
    }
    const loser = fight.outcome === 'win' ? fight.target : id;
    const p = this.state.pieces[loser]!;
    p.out = E.outTurns;
    const { ember } = this.state;
    if (ember.carrier === loser) Object.assign(ember, { x: p.x, y: p.y, carrier: null, fuse: E.fuseTurns });
    this.onEvent('out', p, p.side);
  }

  // ---- turns ----

  get canUndo(): boolean {
    return this.history.length > 0 && this.state.winner === null;
  }

  undo(): void {
    this.cancel();
    const before = this.history.pop();
    if (before) this.state = before;
  }

  endTurn(): void {
    const { state } = this;
    if (state.winner !== null) return;
    this.cancel();
    this.history = [];
    state.fires = state.fires.filter((f) => --f.left > 0);
    this.burnFuse();
    state.turn = other(state.turn);
    state.turnNumber++;
    state.movesLeft = E.movesPerTurn;
    for (const p of state.pieces) {
      p.moved = false;
      if (p.side !== state.turn || p.out === 0 || --p.out > 0) continue;
      p.out = 1; // not on the board while we look for a space
      Object.assign(p, this.freeSpace(p), { out: 0 });
      this.onEvent('back', p, p.side);
    }
    this.onEvent('turn', { x: state.turn === 0 ? 0 : this.width, y: this.height / 2 }, state.turn);
  }

  private burnFuse(): void {
    const { ember, pieces, turn } = this.state;
    if (ember.carrier !== null || --ember.fuse > 0) return;
    ember.fuse = E.fuseTurns;
    this.onEvent('flare', ember, turn);
    for (const p of pieces) {
      if (p.out > 0 || dist(p, ember) > E.flareRadius) continue;
      p.out = E.outTurns;
      this.onEvent('out', p, p.side);
    }
  }

  /** Its own place in the castle, or the nearest one that is free. */
  private freeSpace(p: Piece): Point {
    const start = this.startOf(p.kind, p.side);
    const spots = [start];
    for (let y = E.edge; y <= this.height - E.edge; y += 4) spots.push({ x: start.x, y });
    spots.sort((a, b) => dist(a, start) - dist(b, start));
    return spots.find((s) => this.state.pieces.every((q) => q.out > 0 || dist(q, s) >= E.body)) ?? start;
  }

  // ---- what is in the way ----

  private obstaclesFor(id: number): Obstacle[] {
    const me = this.state.pieces[id]!;
    const found: Obstacle[] = [];
    const add = (from: Point, to: Point, radius: number) => {
      // A piece that starts too close can still get away.
      found.push({ from, to, radius: Math.min(radius, dist(me, nearestOnLine(me, from, to))) });
    };
    const flies = me.kind === 'dragon';
    this.state.pieces.forEach((p, i) => {
      if (i === id || p.out > 0) return;
      const at = { x: p.x, y: p.y };
      add(at, at, p.kind === 'guard' && p.side !== me.side && !flies ? E.guardZone : E.body);
    });
    const { ember, fires } = this.state;
    if (ember.carrier === null && me.kind !== 'hero') {
      const at = { x: ember.x, y: ember.y };
      add(at, at, E.emberHeat);
    }
    if (!flies) for (const f of fires) add(f.from, f.to, E.fireWidth);
    return found;
  }

  private inReach(p: Point): Point {
    const { id, from } = this.move!;
    const reach = this.reachOf(id), d = dist(p, from);
    const k = d > reach ? reach / d : 1;
    return {
      x: Math.max(E.edge, Math.min(this.width - E.edge, from.x + (p.x - from.x) * k)),
      y: Math.max(E.edge, Math.min(this.height - E.edge, from.y + (p.y - from.y) * k)),
    };
  }

  /** The nearest allowed place, or null if it is boxed in. */
  private settle(goal: Point): Point | null {
    let p = goal;
    for (let i = 0; i < 12; i++) {
      let clear = true;
      for (const o of this.obstacles) {
        const near = nearestOnLine(p, o.from, o.to);
        const d = dist(p, near);
        if (d >= o.radius - 0.01) continue;
        clear = false;
        const [ux, uy] = d > 1e-6 ? [(p.x - near.x) / d, (p.y - near.y) / d] : [1, 0];
        p = { x: near.x + ux * o.radius, y: near.y + uy * o.radius };
      }
      const inside = this.inReach(p);
      if (clear && dist(inside, p) < 0.02) return p;
      p = inside;
    }
    return null;
  }
}
