import { CONFIG } from '../config';
import type { Level } from '../showdown/bot';
import { guardOf, other, teamOf, type Pick, type Side } from '../showdown/world';
import type { ClashWorld } from './world';

/**
 * The computer player. Every box has the same odds, so all it decides is which
 * piece to play. It tries each one against whatever the other side might play.
 */

const V = CONFIG.clash.bot.value, S = CONFIG.showdown;

/** How good things look for a side. */
export function score(world: ClashWorld, side: Side): number {
  const { pieces, over, sure, energy, fight } = world.state;
  if (over) return over.winner === side ? 1e4 : over.winner === null ? 0 : -1e4;
  const worth = (s: Side) => {
    let n = energy[s] * V.energy + (sure[s] ? V.sure : 0) + (fight === s ? V.fight : 0);
    for (const id of teamOf(s)) {
      const { defence, attack } = pieces[id]!;
      // In the fight, all that counts is the Guard that is being attacked.
      const k = id === guardOf(s) ? (fight === other(s) ? V.guard : 0.2) : 1;
      n += defence > 0 ? k * defence * V.defence + attack * V.attack : 0;
    }
    return n;
  };
  return worth(side) - worth(other(side));
}

export function weigh(world: ClashWorld, side: Side, id: number): number {
  const theirs = world.choices(other(side)), { sure } = world.state;
  const odds = (s: Side, hit: boolean) => (sure[s] ? Number(hit) : hit ? 1 / S.boxes : 1 - 1 / S.boxes);
  let total = 0;
  for (const them of theirs) for (const a of [true, false]) for (const b of [true, false]) {
    const p = odds(0, a) * odds(1, b);
    if (p === 0) continue;
    const look = world.clone();
    look.play(side === 0 ? [{ id, box: 0 }, { id: them, box: 0 }] : [{ id: them, box: 0 }, { id, box: 0 }], [a ? 0 : 1, b ? 0 : 1]);
    total += p * score(look, side);
  }
  return total / theirs.length;
}

export function choose(world: ClashWorld, side: Side, level: Level, random = Math.random): Pick {
  const choices = world.choices(side), any = () => choices[Math.floor(random() * choices.length)]!;
  const box = Math.floor(random() * S.boxes);
  if (random() < CONFIG.clash.bot[level].wander) return { id: any(), box };
  // A little noise, so a tie doesn't always go the same way.
  const ranked = choices.map((id) => ({ id, n: weigh(world, side, id) + random() * 1e-6 })).sort((a, b) => b.n - a.n);
  return { id: ranked[0]!.id, box };
}
