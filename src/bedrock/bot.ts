import { CONFIG } from '../config';
import { BEACON_AT, other, steps, type Action, type BedrockWorld, type Side } from './world';

/** A computer player that tries every turn it could take, and on harder levels the replies too. */

const B = CONFIG.bedrock;
const V = B.bot.value;
export type Level = 'easy' | 'normal' | 'hard';
export type Step = { type: 'move'; to: number } | Action;
export interface Plan { id: number; steps: Step[] }

export function score(world: BedrockWorld, side: Side): number {
  const { pieces, beacons, cells, heroFalls, goals, over } = world.state;
  if (over) return over.winner === side ? 1e5 : over.winner === null ? 0 : -1e5;
  const crystals: { cell: number; depth: number }[] = [];
  cells.forEach((column, cell) => {
    const level = column.lastIndexOf('crystal');
    if (level >= 0) crystals.push({ cell, depth: column.length - 1 - level });
  });
  let total = 0;
  for (const s of [side, other(side)] as const) {
    const home = BEACON_AT[s], away = BEACON_AT[other(s)];
    const mine = beacons[s], theirs = beacons[other(s)];
    let n = V.stacked * mine.crystals * (1 + 0.15 * mine.crystals) - V.heroDown * heroFalls[s];
    if (mine.crystals > 0) n += V.beaconBase * mine.base;
    const carriers = pieces.filter((p) => p.crystal);
    for (const p of pieces) {
      if (p.side !== s) continue;
      if (p.at < 0) { n -= V.out; continue; }
      n += V.life * p.life * (p.kind === 'hero' && heroFalls[s] > 0 ? V.lastHero : 1);
      if (p.crystal) { n += V.carried - V.carriedStep * steps(p.at, home); continue; }
      for (const q of carriers) {
        n -= (q.side === s ? V.escort : V.chase) * Math.min(4, steps(p.at, q.at));
      }
      if (theirs.crystals === goals[other(s)] - 1) n -= V.raid * Math.min(6, steps(p.at, away));
      if (p.kind === 'dragon') continue;
      let near = 9;
      for (const c of crystals) near = Math.min(near, steps(p.at, c.cell) + V.buried * c.depth);
      if (theirs.crystals > 0) near = Math.min(near, steps(p.at, away) + 1);
      n -= V.nearCrystal * near;
      if (theirs.crystals > 0 && steps(p.at, away) === 1
        && world.height(p.at) + 1 + B.stealReach >= world.height(away)) n += V.stealable;
    }
    total += s === side ? n : -n;
  }
  return total;
}

export function applyPlan(world: BedrockWorld, plan: Plan): void {
  for (const s of plan.steps) {
    if (s.type === 'move') world.move(plan.id, s.to); else world.act(plan.id, s);
  }
}

interface Rated { plan: Plan; after: BedrockWorld; value: number }

/** Every turn the side to play could take, best first. */
function allTurns(world: BedrockWorld): Rated[] {
  const { turn, pieces } = world.state;
  const found: Rated[] = [];
  const add = (plan: Plan, after: BedrockWorld) => found.push({ plan, after, value: score(after, turn) });
  add({ id: 0, steps: [] }, world.clone());
  pieces.forEach((p, id) => {
    if (!world.canUse(id)) return;
    const act = (from: BedrockWorld, before: Step[]) => {
      for (const action of from.actions(id)) {
        const next = from.clone();
        next.act(id, action);
        const plan = [...before, action];
        add({ id, steps: plan }, next);
        // A Scout's second block, or its move after doing something.
        if (p.kind !== 'scout') continue;
        for (const second of next.actions(id)) {
          const last = next.clone();
          last.act(id, second);
          add({ id, steps: [...plan, second] }, last);
        }
        for (const to of next.moves(id)) {
          const last = next.clone();
          last.move(id, to);
          add({ id, steps: [...plan, { type: 'move', to }] }, last);
        }
      }
    };
    act(world, []);
    for (const to of world.moves(id)) {
      const next = world.clone();
      next.move(id, to);
      add({ id, steps: [{ type: 'move', to }] }, next);
      act(next, [{ type: 'move', to }]);
    }
  });
  return found.sort((a, b) => b.value - a.value);
}

export function planTurn(world: BedrockWorld, level: Level, random: () => number = Math.random): Plan {
  const { look, pick } = B.bot[level];
  const turns = allTurns(world);
  if (turns[0]!.after.state.over) return turns[0]!.plan;
  const side = world.state.turn;
  let best = turns;
  if (look > 0) {
    best = turns.slice(0, look).map((t) => {
      t.after.endTurn();
      if (t.after.state.over) return { ...t, value: score(t.after, side) };
      return { ...t, value: score(allTurns(t.after)[0]!.after, side) };
    }).sort((a, b) => b.value - a.value);
  }
  return best[Math.floor(random() * Math.min(pick, best.length))]!.plan;
}
