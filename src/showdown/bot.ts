import { CONFIG } from '../config';
import { other, teamOf, type Pick, type ShowdownWorld, type Side } from './world';

/**
 * A computer player. The boxes make no difference, since every line is
 * random, so all it decides is which piece to hold out. It tries each one
 * against each piece the other side might play, and weighs up the four ways
 * the round could go.
 */

const S = CONFIG.showdown;
const V = S.bot.value;
export type Level = 'easy' | 'normal' | 'hard';

export function score(world: ShowdownWorld, side: Side): number {
  const { pieces, over, sure } = world.state;
  if (over) return over.winner === side ? 1e4 : over.winner === null ? 0 : -1e4;
  let total = 0;
  for (const s of [side, other(side)] as const) {
    let n = sure[s] ? V.sure : 0;
    for (const id of teamOf(s)) {
      const p = pieces[id]!;
      if (p.defence <= 0) { n -= V.out; continue; }
      n += V.defence * p.defence * (p.kind === 'guard' ? V.guard : 1) + V.step * p.steps ** V.stepPower;
    }
    total += s === side ? n : -n;
  }
  return total;
}

const chance = (world: ShowdownWorld, side: Side) => (world.state.sure[side] ? 1 : 1 / S.boxes);

/** How good holding out this piece looks, against each piece they might hold out. */
export function weigh(world: ShowdownWorld, side: Side, id: number): number {
  const theirs = world.choices(other(side));
  let total = 0;
  for (const them of theirs) {
    const picks: [Pick, Pick] = side === 0 ? [{ id, box: 0 }, { id: them, box: 0 }] : [{ id: them, box: 0 }, { id, box: 0 }];
    const p = [chance(world, 0), chance(world, 1)];
    for (const a of [true, false]) {
      for (const b of [true, false]) {
        const odds = (a ? p[0]! : 1 - p[0]!) * (b ? p[1]! : 1 - p[1]!);
        if (odds === 0) continue;
        const look = world.clone();
        look.play(picks, [[a ? 0 : 1, 0, 0], [b ? 0 : 1, 0, 0]]);
        total += odds * score(look, side);
      }
    }
  }
  return total / theirs.length;
}

export function choose(world: ShowdownWorld, side: Side, level: Level, random = Math.random): Pick {
  const choices = world.choices(side);
  const box = Math.floor(random() * S.boxes);
  if (random() < S.bot[level].wander) return { id: choices[Math.floor(random() * choices.length)]!, box };
  let best = choices[0]!, bestScore = -Infinity;
  for (const id of choices) {
    // A little noise, so a tie doesn't always go the same way.
    const n = weigh(world, side, id) + random() * 1e-6;
    if (n > bestScore) { best = id; bestScore = n; }
  }
  return { id: best, box };
}
