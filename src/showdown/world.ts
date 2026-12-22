import { CONFIG } from '../config';

/**
 * The rules of Showdown. Each round both players hold one piece in one of
 * their three boxes at the same time, then a line is drawn from every box to
 * a random box on the other side. A piece whose line ends on the other
 * piece's box hits it, takes its attack off that piece's defence, and steps
 * towards the other side's crystal. A piece that gets all the way there has
 * to beat the guard to take the crystal. Nothing here knows about the screen.
 */

const S = CONFIG.showdown;

export type Kind = 'dragon' | 'guard' | 'hero' | 'scout';
export type Side = 0 | 1;

export const SIDE_NAMES = ['Teal', 'Orange'] as const;
export const KIND_NAMES: Record<Kind, string> = {
  dragon: 'Dragon', guard: 'Guard', hero: 'Hero', scout: 'Scout',
};
/** In the order of the printed bases, like Ember and Bedrock. */
export const ROSTER: readonly { kind: Kind; side: Side }[] = [
  { kind: 'dragon', side: 0 }, { kind: 'guard', side: 0 }, { kind: 'hero', side: 0 }, { kind: 'scout', side: 0 },
  { kind: 'scout', side: 1 }, { kind: 'guard', side: 1 }, { kind: 'dragon', side: 1 }, { kind: 'hero', side: 1 },
];

export interface Piece {
  kind: Kind;
  side: Side;
  attack: number;
  defence: number; // what is left of it, which is the piece's life
  max: number;
  steps: number; // towards the other side's crystal
}

export interface Pick { id: number; box: number }
/** What happened in a round, kept so the screen can show it. */
export interface Round {
  picks: [Pick, Pick];
  /** For each side, where the line from each of its boxes ends on the other side. */
  lines: [number[], number[]];
  hits: [boolean, boolean];
  sure: [boolean, boolean]; // a line that was sure to land, thanks to the scout
  damage: [number, number]; // taken off the other side's piece
  stepped: [boolean, boolean];
  out: number[];
  duel: Side | null; // the side that was attacking a crystal in this round
}
export interface Over { winner: Side | null; why: 'crystal' | 'out' }
export interface State {
  pieces: Piece[];
  round: number;
  /** The scout was played last round, so this side's next line lands. */
  sure: [boolean, boolean];
  /** The piece each side played last. */
  last: [number | null, number | null];
  /** A side whose piece is at the crystal and fighting the guard. */
  duel: { side: Side; id: number } | null;
  rounds: Round[];
  over: Over | null;
}

export type ShowdownEvent = 'hit' | 'miss' | 'out' | 'step' | 'crystal' | 'duel' | 'won';
export type OnEvent = (type: ShowdownEvent, side: Side, piece?: number) => void;

export const other = (side: Side): Side => (side === 0 ? 1 : 0);
export const sideOf = (id: number): Side => ROSTER[id]!.side;
export const teamOf = (side: Side): number[] => (side === 0 ? [0, 1, 2, 3] : [4, 5, 6, 7]);
export const guardOf = (side: Side): number => (side === 0 ? 1 : 5);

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

export interface ShowdownOptions { seed: number }

export class ShowdownWorld {
  state: State;
  random: () => number;
  private onEvent: OnEvent;

  constructor(options: ShowdownOptions, onEvent: OnEvent = () => {}) {
    this.random = seeded(options.seed);
    this.onEvent = onEvent;
    this.state = {
      pieces: ROSTER.map(({ kind, side }) => {
        const card = S.cards[kind];
        return { kind, side, attack: card.attack, defence: card.defence, max: card.defence, steps: 0 };
      }),
      round: 1,
      sure: [false, false],
      last: [null, null],
      duel: null,
      rounds: [],
      over: null,
    };
  }

  /** A copy to try things out on, which tells nobody what happens. */
  clone(): ShowdownWorld {
    const copy = new ShowdownWorld({ seed: 0 });
    const s = this.state;
    copy.state = {
      ...s, pieces: s.pieces.map((p) => ({ ...p })), sure: [s.sure[0], s.sure[1]], last: [s.last[0], s.last[1]],
      duel: s.duel && { ...s.duel }, rounds: [], over: s.over && { ...s.over },
    };
    copy.random = this.random;
    return copy;
  }

  alive(id: number): boolean {
    return this.state.pieces[id]!.defence > 0;
  }

  /** The pieces a side can hold out this round. */
  choices(side: Side): number[] {
    const { duel, last } = this.state;
    if (this.state.over) return [];
    if (duel) return duel.side === side ? [duel.id] : [guardOf(side)];
    const team = teamOf(side).filter((id) => this.alive(id));
    // The guard stays home while anyone else can fight.
    const fighters = team.filter((id) => id !== guardOf(side));
    if (fighters.length === 0) return team;
    if (S.scoutTwice) return fighters;
    // The scout can't go twice running, unless there is no one else.
    const rested = fighters.filter((id) => !(id === last[side] && this.state.pieces[id]!.kind === 'scout'));
    return rested.length > 0 ? rested : fighters;
  }

  canPick(side: Side, id: number): boolean {
    return this.choices(side).includes(id);
  }

  /** Where the lines go: from every box to a random box on the other side, unless one is sure to land. */
  drawLines(picks: [Pick, Pick]): [number[], number[]] {
    const line = (side: Side) => Array.from({ length: S.boxes }, (_, box) =>
      this.state.sure[side] && box === picks[side].box ? picks[other(side)].box
        : Math.floor(this.random() * S.boxes));
    return [line(0), line(1)];
  }

  /** Both players have shown their pieces, so draw the lines and settle the round. */
  play(picks: [Pick, Pick], lines = this.drawLines(picks)): Round {
    const s = this.state;
    if (s.over) throw new Error('The game is over');
    for (const side of [0, 1] as const) {
      if (!this.canPick(side, picks[side].id)) throw new Error(`Piece ${picks[side].id} can't play now`);
    }
    const ids = [picks[0].id, picks[1].id] as const;
    const round: Round = {
      picks, lines, hits: [false, false], sure: [s.sure[0], s.sure[1]], damage: [0, 0], stepped: [false, false],
      out: [], duel: s.duel?.side ?? null,
    };
    // Both hit at once, so a piece knocked out this round still gets its hit in.
    for (const side of [0, 1] as const) {
      round.hits[side] = lines[side][picks[side].box] === picks[other(side)].box;
      const me = s.pieces[ids[side]]!, them = s.pieces[ids[other(side)]]!;
      if (round.hits[side]) round.damage[side] = Math.min(me.attack, them.defence);
      this.onEvent(round.hits[side] ? 'hit' : 'miss', side, ids[side]);
    }
    for (const side of [0, 1] as const) {
      const id = ids[other(side)], them = s.pieces[id]!;
      them.defence -= round.damage[side];
      if (round.damage[side] > 0 && them.defence <= 0) { round.out.push(id); this.onEvent('out', other(side), id); }
    }
    // A hit takes you a step closer to the crystal, unless you're already there
    // or you are the guard looking after your own.
    for (const side of [0, 1] as const) {
      if (s.duel && s.duel.side !== side) continue;
      const me = s.pieces[ids[side]]!;
      if (!round.hits[side] || me.defence <= 0 || me.steps >= S.steps) continue;
      me.steps++;
      round.stepped[side] = true;
      this.onEvent(me.steps >= S.steps ? 'crystal' : 'step', side, ids[side]);
    }
    for (const side of [0, 1] as const) {
      s.last[side] = ids[side];
      s.sure[side] = s.pieces[ids[side]]!.kind === 'scout';
    }
    s.rounds.push(round);
    s.round++;
    this.settle(round);
    return round;
  }

  private settle(round: Round): void {
    const s = this.state;
    if (s.duel) {
      const { side, id } = s.duel;
      if (!this.alive(guardOf(other(side)))) { this.win(side, 'crystal'); return; }
      if (!this.alive(id)) s.duel = null;
    }
    const left = ([0, 1] as const).map((side) => teamOf(side).some((id) => this.alive(id)));
    if (!left[0] || !left[1]) { this.win(left[0] ? 0 : left[1] ? 1 : null, 'out'); return; }
    if (s.duel) return;
    // A piece at the crystal fights the guard next. If both sides have one
    // there, the one that has just arrived goes first.
    const waiting = s.pieces.flatMap((p, id) => (this.alive(id) && p.steps >= S.steps ? [id] : []));
    if (waiting.length === 0) return;
    const fresh = waiting.filter((id) => round.picks.some((p) => p.id === id));
    const pool = fresh.length > 0 ? fresh : waiting;
    const id = pool[Math.floor(this.random() * pool.length)]!;
    const side = sideOf(id);
    if (!this.alive(guardOf(other(side)))) { this.win(side, 'crystal'); return; }
    s.duel = { side, id };
    this.onEvent('duel', side, id);
  }

  private win(winner: Side | null, why: Over['why']): void {
    this.state.over = { winner, why };
    this.state.duel = null;
    if (winner !== null) this.onEvent('won', winner);
  }

  /** What is left of a side's defence, all added up. */
  defenceLeft(side: Side): number {
    return teamOf(side).reduce((n, id) => n + Math.max(0, this.state.pieces[id]!.defence), 0);
  }
}
