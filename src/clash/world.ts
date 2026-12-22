import { CONFIG } from '../config';
import { guardOf, other, ROSTER, seeded, teamOf, type Kind, type Pick, type Side } from '../showdown/world';

/**
 * The rules of Showdown: Portal Clash. Each round both players hold one piece
 * in one of their three boxes, and each fires at a random box on the other
 * side. A hit takes the attack off their defence and puts 1 energy in the
 * team's vault. A full vault starts the Guard fight, and beating the Guard
 * takes the Time Crystal. While it defends, the Guard's hits still fill its own
 * vault, and if that fills the sides swap. Nothing here knows about the screen.
 */

const C = CONFIG.clash, S = CONFIG.showdown;
const SIDES = [0, 1] as const;

export interface Piece { kind: Kind; side: Side; attack: number; defence: number; max: number }
export interface Over { winner: Side | null; why: 'crystal' | 'out' }
/** What happened in a round, so the screen can show it. */
export interface Round {
  picks: [Pick, Pick];
  to: [number, number]; // the box each side fired at
  hits: [boolean, boolean];
  sure: [boolean, boolean]; // Locked On, so it couldn't miss
  before: [number, number]; // each champion's defence, before and after
  after: [number, number];
  filled: [number, number]; // in each vault after the hits
  energy: [number, number]; // and at the end, as starting the Guard fight can drain the other side's
  gained: [boolean, boolean];
  fight: Side | null; // who was attacking the Guard in this round
  starts: Side | null; // who has just filled their vault, and attacks the Guard from now on
  over: Over | null;
}
export interface State {
  pieces: Piece[];
  round: number;
  energy: [number, number];
  /** The piece each side played last, which has to rest. */
  last: [number | null, number | null];
  /** Locked On: the next attack is certain to hit. */
  sure: [boolean, boolean];
  /** The side that is attacking the other side's Guard. */
  fight: Side | null;
  over: Over | null;
}
/** Why a piece can't be played now. */
export type Reason = 'out' | 'resting' | 'home' | 'fight' | null;

export class ClashWorld {
  state: State;
  constructor(private readonly random: () => number = Math.random) {
    this.state = {
      pieces: ROSTER.map(({ kind, side }) => {
        const { attack, defence } = S.cards[kind];
        return { kind, side, attack, defence, max: defence };
      }),
      round: 1, energy: [0, 0], last: [null, null], sure: [false, false], fight: null, over: null,
    };
  }

  static seeded(seed: number): ClashWorld { return new ClashWorld(seeded(seed)); }

  /** A copy to try things out on. */
  clone(): ClashWorld {
    const copy = new ClashWorld(this.random), s = this.state;
    copy.state = { ...s, pieces: s.pieces.map((p) => ({ ...p })), energy: [...s.energy], last: [...s.last], sure: [...s.sure] };
    return copy;
  }

  alive(id: number): boolean { return this.state.pieces[id]!.defence > 0; }

  /** The pieces a side can play this round. */
  choices(side: Side): number[] {
    const { fight, last, over } = this.state, guard = guardOf(side);
    if (over) return [];
    if (fight !== null && fight !== side) return [guard]; // it defends every round until the fight is over
    const fighters = teamOf(side).filter((id) => id !== guard && this.alive(id));
    if (fighters.length === 0) return this.alive(guard) ? [guard] : [];
    const rested = fighters.filter((id) => id !== last[side]);
    return rested.length > 0 ? rested : fighters;
  }

  canPick(side: Side, id: number): boolean { return this.choices(side).includes(id); }

  whyNot(id: number): Reason {
    const side = ROSTER[id]!.side, { fight, last, over } = this.state;
    if (!this.alive(id)) return 'out';
    if (over || this.canPick(side, id)) return null;
    if (fight !== null && fight !== side) return 'fight';
    if (id === guardOf(side)) return 'home';
    return last[side] === id ? 'resting' : null;
  }

  /** Where each champion fires: a random box, unless it is Locked On. */
  aim(picks: [Pick, Pick]): [number, number] {
    const at = (side: Side) => (this.state.sure[side] ? picks[other(side)].box : Math.floor(this.random() * S.boxes));
    return [at(0), at(1)];
  }

  play(picks: [Pick, Pick], to = this.aim(picks)): Round {
    const s = this.state;
    if (s.over) throw new Error('The game is over');
    for (const side of SIDES) if (!this.canPick(side, picks[side].id)) throw new Error(`Piece ${picks[side].id} can't play now`);
    const men = [s.pieces[picks[0].id]!, s.pieces[picks[1].id]!] as const;
    const hits: [boolean, boolean] = [to[0] === picks[1].box, to[1] === picks[0].box];
    const before: [number, number] = [men[0].defence, men[1].defence];
    const round: Round = {
      picks, to, hits, sure: [...s.sure], before, after: [0, 0], filled: [0, 0], energy: [0, 0], gained: [false, false],
      fight: s.fight, starts: null, over: null,
    };
    // Both fire at once, so a piece that is knocked out still does its damage.
    for (const side of SIDES) if (hits[side]) men[other(side)].defence = Math.max(0, before[other(side)] - men[side].attack);
    for (const side of SIDES) {
      // The side attacking the Guard has a full vault already.
      if (hits[side] && s.fight !== side && s.energy[side] < C.vault) { s.energy[side]++; round.gained[side] = true; }
      s.last[side] = picks[side].id;
      // A Scout has to make it back to tell its team where they are.
      s.sure[side] = men[side].kind === 'scout' && men[side].defence > 0;
    }
    round.after = [men[0].defence, men[1].defence];
    round.filled = [...s.energy];
    round.energy = [...s.energy];
    s.round++;
    this.settle(round);
    return round;
  }

  private settle(round: Round): void {
    const s = this.state;
    const end = (winner: Side | null, why: Over['why']) => { s.over = round.over = { winner, why }; s.fight = null; };
    // Taking the crystal comes first, even if the last attacker goes out too.
    if (s.fight !== null && !this.alive(guardOf(other(s.fight)))) { end(s.fight, 'crystal'); return; }
    const left = SIDES.map((side) => teamOf(side).some((id) => this.alive(id)));
    if (!left[0] || !left[1]) { end(left[0] ? 0 : left[1] ? 1 : null, 'out'); return; }
    // In a fight, the only news is the defending side filling its own vault.
    const full = SIDES.filter((side) => side !== s.fight && s.energy[side] >= C.vault);
    if (full.length === 0) return;
    const side = full.length === 2 ? (this.random() < 0.5 ? 0 : 1) : full[0]!, them = other(side);
    s.fight = round.starts = side;
    s.energy[them] = Math.min(s.energy[them], C.drained);
    round.energy = [...s.energy];
  }
}
