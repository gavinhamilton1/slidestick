import type { PadDef, PieceProfile } from './types';

/**
 * The Slidestick, as modelled in Slidestick.scad. Not yet tested on a screen,
 * so these coordinates may change. FIRE is where the foot lands when pressed.
 * At rest it is at 18.5 (fire_x in the model) and swings back on its lever.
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

/** The pads used to solve the pose: everything except the trigger. */
export function positionPads(profile: PieceProfile): PadDef[] {
  return profile.pads.filter((p) => p.kind !== 'trigger');
}
