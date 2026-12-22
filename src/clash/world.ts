import { CONFIG } from '../config';
import { other, ROSTER, seeded, teamOf, type Kind, type Pick, type Side } from '../showdown/world';

/**
 * The rules of Showdown: Portal Clash. Each round both players hold one piece
 * in one of their three boxes, and each fires at a random box on the other
 * side. A hit takes the attack off their defence and puts 1 energy in the
 * team's vault, and the first side with a full vault takes the Time Crystal. If
 * both fill in the same round, the next side to hit without being hit wins.
 * Nothing here knows about the screen.
 */

const C = CONFIG.clash, S = CONFIG.showdown;
const SIDES = [0, 1] as const, BOXES = Array.from({ length: S.boxes }, (_, i) => i);

export interface Piece { kind: Kind; side: Side; attack: number; defence: number; max: number }
export interface Over { winner: Side | null; why: 'crystal' | 'out' }
/** What happened in a round, so the screen can show it. */
export interface Round {
  picks: [Pick, Pick];
  to: [number, number]; // the box each side fired at
  hits: [boolean, boolean];
  ruled: [number | null, number | null]; // the box on the other side that each side's Scout ruled out
  before: [number, number]; // each champion's defence, before and after
  after: [number, number];
  filled: [number, number]; // in each vault after the hits
  gained: [boolean, boolean];
  tied: boolean; // both vaults have just filled together, so the next hit decides it
  over: Over | null;
}
export interface State {
  pieces: Piece[];
  round: number;
  energy: [number, number];
  /** How many more rounds each piece has to rest. */
  rest: number[];
  /** The Scout got back, so it rules out one of the other side's empty boxes for the next shot. */
  scouted: [boolean, boolean];
  over: Over | null;
}
/** Why a piece can't be played now. */
export type Reason = 'out' | 'resting' | null;

export class ClashWorld {
  state: State;
  constructor(private readonly random: () => number = Math.random) {
    this.state = {
      pieces: ROSTER.map(({ kind, side }) => {
        const { attack, defence } = S.cards[kind];
        return { kind, side, attack, defence, max: defence };
      }),
      round: 1, energy: [0, 0], rest: ROSTER.map(() => 0), scouted: [false, false], over: null,
    };
  }

  static seeded(seed: number): ClashWorld { return new ClashWorld(seeded(seed)); }

  /** A copy to try things out on. */
  clone(): ClashWorld {
    const copy = new ClashWorld(this.random), s = this.state;
    copy.state = { ...s, pieces: s.pieces.map((p) => ({ ...p })), energy: [...s.energy], rest: [...s.rest], scouted: [...s.scouted] };
    return copy;
  }

  alive(id: number): boolean { return this.state.pieces[id]!.defence > 0; }

  /** The pieces a side can play this round. */
  choices(side: Side): number[] {
    const { rest, over } = this.state;
    if (over) return [];
    const team = teamOf(side).filter((id) => this.alive(id));
    // If they are all resting, whoever has the least left to go can play.
    const least = Math.min(...team.map((id) => rest[id]!));
    return team.filter((id) => rest[id] === least);
  }

  canPick(side: Side, id: number): boolean { return this.choices(side).includes(id); }

  whyNot(id: number): Reason {
    if (!this.alive(id)) return 'out';
    return this.state.over || this.canPick(ROSTER[id]!.side, id) ? null : 'resting';
  }

  private any(boxes: number[]): number { return boxes[Math.floor(this.random() * boxes.length)]!; }

  /** The empty box each side's Scout rules out. If it's settled where a shot goes, that box is never the one. */
  report(picks: [Pick, Pick], to?: [number, number]): Round['ruled'] {
    const at = (side: Side) => (this.state.scouted[side] ? this.any(BOXES.filter((b) => b !== picks[other(side)].box && b !== to?.[side])) : null);
    return [at(0), at(1)];
  }

  /** Where each champion fires: any box its Scout hasn't ruled out. */
  aim(ruled: Round['ruled']): [number, number] {
    const at = (side: Side) => this.any(BOXES.filter((b) => b !== ruled[side]));
    return [at(0), at(1)];
  }

  /** A test can say where the shots go. */
  play(picks: [Pick, Pick], at?: [number, number]): Round {
    const s = this.state;
    if (s.over) throw new Error('The game is over');
    for (const side of SIDES) if (!this.canPick(side, picks[side].id)) throw new Error(`Piece ${picks[side].id} can't play now`);
    const ruled = this.report(picks, at), to = at ?? this.aim(ruled);
    const men = [s.pieces[picks[0].id]!, s.pieces[picks[1].id]!] as const;
    const hits: [boolean, boolean] = [to[0] === picks[1].box, to[1] === picks[0].box];
    const before: [number, number] = [men[0].defence, men[1].defence];
    const round: Round = {
      picks, to, hits, ruled, before, after: [0, 0], filled: [0, 0], gained: [false, false], tied: false, over: null,
    };
    // Both fire at once, so a piece that is knocked out still does its damage.
    for (const side of SIDES) if (hits[side]) men[other(side)].defence = Math.max(0, before[other(side)] - men[side].attack);
    s.rest = s.rest.map((n) => Math.max(0, n - 1));
    const level = SIDES.every((side) => s.energy[side] >= C.vault); // full on both sides already
    for (const side of SIDES) {
      if (hits[side] && !level) { s.energy[side]++; round.gained[side] = true; }
      s.rest[picks[side].id] = C.rest[men[side].kind];
      // A Scout has to make it back to tell its team where they are.
      s.scouted[side] = men[side].kind === 'scout' && men[side].defence > 0;
    }
    round.after = [men[0].defence, men[1].defence];
    round.filled = [...s.energy];
    s.round++;
    this.settle(round, level);
    return round;
  }

  private settle(round: Round, level: boolean): void {
    const s = this.state, { hits } = round;
    const end = (winner: Side | null, why: Over['why']) => { s.over = round.over = { winner, why }; };
    const full = SIDES.filter((side) => s.energy[side] >= C.vault);
    // Taking the crystal comes first, even if the winner's last piece goes out too.
    if (full.length === 1) { end(full[0]!, 'crystal'); return; }
    if (level && hits[0] !== hits[1]) { end(hits[0] ? 0 : 1, 'crystal'); return; }
    const left = SIDES.map((side) => teamOf(side).some((id) => this.alive(id)));
    if (!left[0] || !left[1]) { end(left[0] ? 0 : left[1] ? 1 : null, 'out'); return; }
    round.tied = full.length === 2 && !level;
  }
}
