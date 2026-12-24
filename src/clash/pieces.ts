/** The eight pieces, four to a side, in the order of their printed bases: A1 to A4, then B1 to B4. Nothing here knows about the screen. */

export type Kind = 'dragon' | 'guard' | 'knight' | 'scout';
export type Side = 0 | 1;

export const SIDE_NAMES = ['Teal', 'Orange'] as const;
export const SIDE_COLOURS = ['#35b6c9', '#f08a24'] as const;
/** The jobs, which are under the bases. In the code they go by the first set's names. */
export const JOB_NAMES: Record<Kind, string> = {
  dragon: 'Flyer', knight: 'Attacker', scout: 'Scout', guard: 'Defender',
};
export const ROSTER: readonly { kind: Kind; side: Side }[] = [
  { kind: 'dragon', side: 0 }, { kind: 'knight', side: 0 }, { kind: 'scout', side: 0 }, { kind: 'guard', side: 0 },
  { kind: 'dragon', side: 1 }, { kind: 'knight', side: 1 }, { kind: 'scout', side: 1 }, { kind: 'guard', side: 1 },
];
/** What is under a base, such as A1. */
export const baseName = (id: number): string => `${id < 4 ? 'A' : 'B'}${(id % 4) + 1}`;

/** A piece, and the box it is in. */
export interface Pick { id: number; box: number }

export const other = (side: Side): Side => (side === 0 ? 1 : 0);
export const sideOf = (id: number): Side => ROSTER[id]!.side;
export const teamOf = (side: Side): number[] => (side === 0 ? [0, 1, 2, 3] : [4, 5, 6, 7]);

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
