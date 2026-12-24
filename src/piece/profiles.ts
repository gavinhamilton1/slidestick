import type { PadDef, PieceProfile } from './types';

/**
 * The Slidestick, as modelled in Slidestick.scad. Not yet tested on a screen,
 * so these coordinates may change. FIRE is where the foot lands when pressed.
 * At rest it is at 19.7 (fire_x in the model) and swings back on its lever.
 */
export const slidestick: PieceProfile = {
  id: 'slidestick',
  symmetryDeg: 360,
  pads: [
    { id: 'TAIL', x: -13, y: 0, kind: 'rigid' },
    { id: 'LEFT', x: 4.4, y: -13.1, kind: 'rigid' },
    { id: 'RIGHT', x: 4.4, y: 13.1, kind: 'rigid' },
    { id: 'LIFT', x: 0, y: 0, kind: 'lift' },
    { id: 'FIRE', x: 17.2, y: 0, kind: 'trigger' },
  ],
};

/**
 * Two more pieces, for games that need to know which piece is which, as modelled
 * in old-models/Slidestick.scad. They have
 * the same body and trigger, but their outer pads are in different places. One
 * is the mirror image of the other, and a piece can't be flipped over.
 */
export const piece2: PieceProfile = {
  id: 'piece2',
  symmetryDeg: 360,
  pads: [
    { id: 'TAIL', x: -13, y: 0.9, kind: 'rigid' },
    { id: 'LEFT', x: 6.6, y: -12.35, kind: 'rigid' },
    { id: 'RIGHT', x: -1.1, y: 12.45, kind: 'rigid' },
    { id: 'LIFT', x: 0, y: 0, kind: 'lift' },
    { id: 'FIRE', x: 17.2, y: 0, kind: 'trigger' },
  ],
};

export const piece3: PieceProfile = {
  id: 'piece3',
  symmetryDeg: 360,
  pads: [
    { id: 'TAIL', x: -13, y: -0.9, kind: 'rigid' },
    { id: 'LEFT', x: -1.1, y: -12.45, kind: 'rigid' },
    { id: 'RIGHT', x: 6.6, y: 12.35, kind: 'rigid' },
    { id: 'LIFT', x: 0, y: 0, kind: 'lift' },
    { id: 'FIRE', x: 17.2, y: 0, kind: 'trigger' },
  ],
};

/** Every piece we can tell apart. The first is the Slidestick used by the games. */
export const pieceSet: readonly PieceProfile[] = [slidestick, piece2, piece3];

/**
 * The eight board game bases, as in `layouts` in Slidestick-figures.scad. They
 * have no trigger. They are A1 to A4 and then B1 to B4, and in each squad they are
 * the flyer, attacker, scout and defender. Any figure fits any base, and can go on three ways round, so the heading is
 * the way the base is facing and not the figure.
 */
const boardLayouts: readonly (readonly [number, number])[][] = [
  [[-0.68, 14.98], [-13.43, -6.67], [13.91, -5.62]],
  [[12, 9], [-14.98, 0.79], [-1.13, -11.95]],
  [[5.03, 14.13], [-12.81, -7.81], [11.6, -3.06]],
  [[-1.2, 11.94], [-8.29, -8.68], [10.97, -4.87]],
  [[7.56, 12.96], [-14.72, -2.88], [12.21, -8.71]],
  [[11.2, 9.98], [-12.2, 5.66], [2.19, -11.8]],
  [[11.99, 0.41], [-1.16, 11.94], [-9.22, -10.58]],
  [[11.78, 2.3], [-7.13, 13.2], [-3.14, -14.67]],
];

const RIGID_IDS = ['TAIL', 'LEFT', 'RIGHT'] as const;

export const boardSet: readonly PieceProfile[] = boardLayouts.map((layout, i) => ({
  id: `base${i < 4 ? 'A' : 'B'}${(i % 4) + 1}`,
  // Some are nearly the same turned by a third, so don't insist on knowing which way round.
  symmetryDeg: 120,
  pads: [
    ...layout.map(([x, y], n): PadDef => ({ id: RIGID_IDS[n]!, x, y, kind: 'rigid' })),
    { id: 'LIFT', x: 0, y: 0, kind: 'lift' },
  ],
}));

/** The pads used to solve the pose: everything except the trigger. */
export function positionPads(profile: PieceProfile): PadDef[] {
  return profile.pads.filter((p) => p.kind !== 'trigger');
}
