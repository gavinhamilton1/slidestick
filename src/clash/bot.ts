import { CONFIG } from '../config';
import { other, teamOf, type Pick, type Side } from './pieces';
import { CRYSTAL, type ClashWorld } from './world';

/**
 * The computer player. Every box has the same odds, so all it decides is which
 * piece to play, and whether to put it on the crystal. It tries each one against whatever the other side might play.
 */

export type Level = 'easy' | 'normal' | 'hard';

const V = CONFIG.clash.bot.value;

/** How good things look for a side. */
export function score(world: ClashWorld, side: Side): number {
  const { pieces, over, blocked, energy } = world.state;
  if (over) return over.winner === side ? 1e4 : over.winner === null ? 0 : -1e4;
  const worth = (s: Side) => {
    let n = energy[s] * V.energy + (blocked[other(s)] !== null ? V.scouted : 0);
    for (const id of teamOf(s)) {
      const { defence, attack } = pieces[id]!;
      n += defence > 0 ? defence * V.defence + attack * V.attack : 0;
      if (world.hasCrystal(id)) n += V.crystal;
    }
    return n;
  };
  return worth(side) - worth(other(side));
}

export function weigh(world: ClashWorld, side: Side, id: number, crystal = false): number {
  const theirs = world.choices(other(side)), open = [world.boxes(0), world.boxes(1)] as const;
  const chance = (s: Side) => (!crystal ? 1 / open[other(s)].length : s === side ? 1 : CONFIG.clash.crystal.hit), odds = (s: Side, hit: boolean) => (hit ? chance(s) : 1 - chance(s));
  let total = 0;
  for (const them of theirs) for (const a of [true, false]) for (const b of [true, false]) {
    const p = odds(0, a) * odds(1, b);
    if (p === 0) continue;
    const look = world.clone();
    const at = [open[0][0]!, open[1][0]!], spot = [...at]; // where a shot has to go to hit each side
    if (crystal) { at[side] = CRYSTAL; spot[side] = world.state.marks[side]; }
    const aim = (s: Side, hit: boolean) => (hit ? spot[s]! : open[s].find((b) => b !== spot[s])!);
    look.play([{ id: side === 0 ? id : them, box: at[0]! }, { id: side === 0 ? them : id, box: at[1]! }], [aim(1, a), aim(0, b)]);
    total += p * score(look, side);
  }
  return total / theirs.length;
}

export function choose(world: ClashWorld, side: Side, level: Level, random = Math.random): Pick {
  const choices = world.choices(side), any = () => choices[Math.floor(random() * choices.length)]!;
  const open = world.boxes(side), box = open[Math.floor(random() * open.length)]!;
  if (random() < CONFIG.clash.bot[level].wander) {
    const id = any();
    return { id, box: world.hasCrystal(id) && random() < CONFIG.clash.bot.crystal ? CRYSTAL : box };
  }
  // A little noise, so a tie doesn't always go the same way.
  const ranked = choices.flatMap((id) => (world.hasCrystal(id) ? [false, true] : [false]).map((crystal) => ({ id, crystal, n: weigh(world, side, id, crystal) + random() * 1e-6 }))).sort((a, b) => b.n - a.n);
  return { id: ranked[0]!.id, box: ranked[0]!.crystal ? CRYSTAL : box };
}
