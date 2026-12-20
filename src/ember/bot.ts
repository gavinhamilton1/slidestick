import { CONFIG } from '../config';
import { other, type EmberWorld, type Kind, type Point, type Side } from './world';

/** A computer opponent that looks at both of its moves and how exposed they leave it. */

const E = CONFIG.ember;
const VALUE: Record<Kind, number> = { hero: 34, dragon: 28, guard: 20, scout: 20 };

export interface BotMove { id: number; to: Point }

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function score(w: EmberWorld, side: Side): number {
  const { pieces, ember, winner } = w.state;
  if (winner !== null) return winner === side ? 1e6 : -1e6;
  const on = pieces.map((p, i) => ({ ...p, i })).filter((p) => p.out === 0);
  let total = 0;
  for (const p of on) total += p.side === side ? VALUE[p.kind] : -VALUE[p.kind];

  const homeGap = (s: Side, x: number) => Math.max(0, s === 0 ? x - E.home : w.width - E.home - x);
  for (const s of [side, other(side)] as const) {
    const sign = s === side ? 1 : -1;
    const hero = on.find((p) => p.kind === 'hero' && p.side === s);
    if (!hero) continue;
    if (ember.carrier === hero.i) {
      total += sign * (170 - 0.9 * homeGap(s, hero.x));
      // Friends stay close to a carrier, and enemies chase it.
      for (const p of on) if (p.i !== hero.i) total -= (p.side === s ? sign * 0.06 : -sign * 0.14) * dist(p, hero);
    } else if (ember.carrier === null) total -= sign * 0.45 * dist(hero, ember);
  }
  if (ember.carrier === null) {
    for (const p of on) if (p.kind !== 'hero') total -= (p.side === side ? 1 : -1) * 0.05 * dist(p, ember);
  }

  // The ember is about to flare. Next turn there is still a chance to get clear.
  if (ember.carrier === null && ember.fuse <= 2) {
    for (const p of on) {
      if (dist(p, ember) > E.flareRadius) continue;
      total -= (p.side === side ? 1 : -1) * VALUE[p.kind] * (ember.fuse <= 1 ? 1 : 0.3);
    }
  }

  // What could the other side take next turn? It only moves two pieces.
  let worst = 0;
  for (const p of on) {
    if (p.side !== side) continue;
    let help = 0, near = 0, arriving = 0;
    for (const q of on) {
      const d = dist(p, q);
      if (q.side === side) { if (d <= E.help) help++; continue; }
      if (d <= E.help) near++;
      else if (d <= w.reachOf(q.i) + E.help) arriving++;
    }
    const canTouch = on.some((q) => q.side !== side && dist(p, q) <= w.reachOf(q.i) + E.touch);
    const force = near + Math.min(E.movesPerTurn, arriving);
    if (!canTouch || force <= help) continue;
    worst = Math.max(worst, VALUE[p.kind] + (ember.carrier === p.i ? 110 : 0));
  }
  return total - 0.6 * worst;
}

function targets(w: EmberWorld, id: number): Point[] {
  const me = w.state.pieces[id]!, reach = w.reachOf(id);
  const out: Point[] = [];
  const ring = (c: Point, r: number, n: number) => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      out.push({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
    }
  };
  ring(me, reach, 16);
  ring(me, reach * 0.6, 8);
  if (me.kind === 'hero') out.push({ x: w.state.ember.x, y: w.state.ember.y }, { x: me.side === 0 ? 0 : w.width, y: me.y });
  for (const p of w.state.pieces) {
    if (p.out > 0 || p === me || dist(p, me) > reach + E.help) continue;
    if (p.side !== me.side) ring(p, E.touch - 1, 8);
    else ring(p, E.body + 6, 4);
  }
  return out;
}

function tries(w: EmberWorld, side: Side, random: () => number): { move: BotMove; world: EmberWorld; value: number }[] {
  const found: { move: BotMove; world: EmberWorld; value: number }[] = [];
  w.state.pieces.forEach((_, id) => {
    if (!w.canMove(id)) return;
    for (const to of targets(w, id)) {
      const world = w.clone();
      world.begin(id);
      world.drag(to.x, to.y);
      if (world.finish()) found.push({ move: { id, to }, world, value: score(world, side) + random() });
    }
  });
  return found.sort((a, b) => b.value - a.value);
}

/** The rest of this side's turn. */
export function planTurn(w: EmberWorld, random: () => number = Math.random): BotMove[] {
  const side = w.state.turn;
  const standing = score(w, side);
  let best = { value: standing - 4, moves: [] as BotMove[] }; // better to do something
  const first = tries(w, side, random);
  // A poor looking first move can set up a good second one, so keep a few for every piece.
  const seen = new Map<number, number>();
  for (const a of first) {
    if (a.value > best.value) best = { value: a.value, moves: [a.move] };
    const n = seen.get(a.move.id) ?? 0;
    seen.set(a.move.id, n + 1);
    if (n >= 3 || a.world.state.movesLeft === 0 || a.world.state.winner !== null) continue;
    const b = tries(a.world, side, random)[0];
    if (b && b.value > best.value) best = { value: b.value, moves: [a.move, b.move] };
  }
  return best.moves;
}
