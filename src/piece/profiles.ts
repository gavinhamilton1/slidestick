import type { PadDef, PieceProfile } from './types';

const V3_RADIUS = 13;

function v3Pad(id: 'TAIL' | 'LEFT' | 'RIGHT', deg: number): PadDef {
  const a = (deg * Math.PI) / 180;
  return { id, x: V3_RADIUS * Math.cos(a), y: V3_RADIUS * Math.sin(a), kind: 'rigid' };
}

/**
 * Printed prototype. The rigid pads are interchangeable, so their names carry
 * no meaning here: "TAIL" is simply the pad at 0 degrees.
 */
export const v3: PieceProfile = {
  id: 'v3',
  symmetryDeg: 120,
  pads: [
    v3Pad('TAIL', 0),
    v3Pad('RIGHT', 120),
    v3Pad('LEFT', 240),
    { id: 'LIFT', x: 0, y: 0, kind: 'lift' },
  ],
};

/**
 * The Slidestick, as modelled in Slidestick.scad. Not yet tested on a screen,
 * so these coordinates may change. FIRE is where the foot lands when pressed.
 * At rest it is at 18.5 (fire_x in the model) and swings back on its lever.
 */
export const v4: PieceProfile = {
  id: 'v4',
  symmetryDeg: 360,
  pads: [
    { id: 'TAIL', x: -13, y: 0, kind: 'rigid' },
    { id: 'LEFT', x: 4.4, y: -13.1, kind: 'rigid' },
    { id: 'RIGHT', x: 4.4, y: 13.1, kind: 'rigid' },
    { id: 'LIFT', x: 0, y: 0, kind: 'lift' },
    { id: 'FIRE', x: 17.2, y: 0, kind: 'trigger' },
  ],
};

export const PROFILES: Record<string, PieceProfile> = { v3, v4 };

/** The pads used to solve the pose: everything except the trigger. */
export function positionPads(profile: PieceProfile): PadDef[] {
  return profile.pads.filter((p) => p.kind !== 'trigger');
}
