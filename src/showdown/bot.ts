import { CONFIG } from '../config';
import {
  OUT, other, ROSTER, type Action, type Kind, type Power, type ShowdownWorld, type Side,
} from './world';

/** A computer player that tries every turn it could take and weighs up the reply. */

const S = CONFIG.showdown;
const V = S.bot.value;
export type Level = 'easy' | 'normal' | 'hard';
export type Step =
  | { type: 'choose'; id: number }
  | { type: 'move'; to: number }
  | { type: 'swap'; id: number }
  | Action;
export type Plan = Step[];

export function score(world: ShowdownWorld, side: Side, look: boolean): number {
  const { pieces, over, cells, rage } = world.state;
  if (over) return over.winner === side ? 1e5 : over.winner === null ? 0 : -1e5;
  let total = 0;
  for (const s of [side, other(side)] as const) {
    let n = rage[s] * V.rage;
    for (const p of pieces) {
      if (p.side !== s) continue;
      if (p.at === OUT) { n -= V.out; continue; }
      n += V.life * p.life + V.power * (p.powers.length + (p.shield ? 1 : 0));
      if (p.at >= 0 && (cells[p.at] === 'hill' || cells[p.at] === 'forest' || cells[p.at] === 'spring')) n += V.terrain;
    }
    total += s === side ? n : -n;
  }
  const me = world.fighter(side), them = world.fighter(other(side));
  if (me >= 0 && them >= 0) {
    // Being close is good when we hit harder than they do.
    const ours = world.hitOn(me, them).damage, theirs = world.hitOn(them, me).damage;
    total -= V.near * world.steps(pieces[me]!.at, pieces[them]!.at) * Math.sign(ours - theirs);
    if (look) total -= V.risk * world.danger(side);
  }
  for (const { cell, to } of world.state.next) {
    if (to !== 'lightning') continue;
    const id = world.pieceAt(cell);
    if (id >= 0) total += (pieces[id]!.side === side ? -1 : 1) * S.lightning * V.life;
  }
  return total;
}

function apply(world: ShowdownWorld, step: Step): boolean {
  switch (step.type) {
    case 'choose': return world.choose(step.id);
    case 'move': return world.move(step.to);
    case 'swap': return world.swap(step.id);
    default: return world.act(step);
  }
}

export function applyPlan(world: ShowdownWorld, plan: Plan): void {
  for (const step of plan) apply(world, step);
}

interface Rated { plan: Plan; value: number }

/** Every turn the side to play could take. */
function allTurns(world: ShowdownWorld, look: boolean): Rated[] {
  const side = world.state.turn;
  const found: Rated[] = [];
  const starts: { plan: Plan; world: ShowdownWorld }[] = [];
  if (world.choosing) {
    for (const id of world.bench(side)) {
      const w = world.clone();
      w.choose(id);
      starts.push({ plan: [{ type: 'choose', id }], world: w });
    }
  } else starts.push({ plan: [], world });
  const movesOf = (w: ShowdownWorld): Step[] => [
    ...w.moves().map((to): Step => ({ type: 'move', to })),
    ...w.swaps().map((id): Step => ({ type: 'swap', id })),
  ];
  const rate = (plan: Plan, w: ShowdownWorld) => found.push({ plan, value: score(w, side, look) });
  for (const start of starts) {
    rate(start.plan, start.world);
    // Move, then maybe act.
    for (const m of movesOf(start.world)) {
      const w = start.world.clone();
      apply(w, m);
      rate([...start.plan, m], w);
      for (const a of w.actions()) {
        const after = w.clone();
        apply(after, a);
        rate([...start.plan, m, a], after);
      }
    }
    // Act, then maybe move away.
    for (const a of start.world.actions()) {
      const w = start.world.clone();
      apply(w, a);
      rate([...start.plan, a], w);
      if (w.state.over) continue;
      for (const m of movesOf(w)) {
        const after = w.clone();
        apply(after, m);
        rate([...start.plan, a, m], after);
      }
    }
  }
  return found;
}

export function planTurn(world: ShowdownWorld, level: Level, random = Math.random): Plan {
  const { look, pick } = S.bot[level];
  const turns = allTurns(world, look).sort((a, b) => b.value - a.value);
  const best = turns.slice(0, Math.min(pick, turns.length));
  return best[Math.floor(random() * best.length)]?.plan ?? [];
}

/** The computer's choice from the cards left, and who gets it. */
export function draftPick(left: readonly Power[], side: Side): { power: Power; id: number } {
  const power = [...left].sort((a, b) => S.bot.likes.indexOf(a) - S.bot.likes.indexOf(b))[0]!;
  const kind = S.bot.gives[power] as Kind;
  const id = ROSTER.findIndex((r) => r.side === side && r.kind === kind);
  return { power, id };
}

/** How many stars the computer catches in the training camp. */
export function campScore(level: Level, random = Math.random): number {
  const [lo, hi] = S.camp.bot[level] as [number, number];
  return lo + Math.floor(random() * (hi - lo + 1));
}
