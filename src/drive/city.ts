import { DRIVE } from './config';

const C = DRIVE.city;

export type Kind = 'tower' | 'office' | 'shop' | 'hut';
/** A building, or anything else square that a car can't go through. */
export interface Box { x0: number; z0: number; x1: number; z1: number }
export interface Building extends Box { h: number; kind: Kind; shade: number }
export interface Tree { x: number; z: number; r: number; h: number }
/** Beside the road. `turn` is which way it faces, in quarter turns. */
export interface Post { x: number; z: number; r: number; turn: number }
export interface Parked extends Box { turn: number; shade: number }
export interface Block extends Box { kind: string }
export interface City {
  /** From the middle, which is 0, 0. x is east and z is south. */
  halfW: number; halfD: number;
  blocks: Block[]; buildings: Building[]; trees: Tree[]; posts: Post[]; parked: Parked[];
  /** The middles of the roads that go up the map, and of the ones that go across. */
  upX: number[]; acrossZ: number[];
  /** Everything that is solid and square, with the walls round the outside. */
  solid: Box[];
}

export function makeCity(): City {
  const rows = C.plan.length, cols = C.plan[0]!.length, pitch = C.block + C.road;
  const halfW = (cols * pitch + C.road) / 2, halfD = (rows * pitch + C.road) / 2;
  let seed = C.seed;
  const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const between = (a: number, b: number) => a + (b - a) * random();
  const blocks: Block[] = [], buildings: Building[] = [], trees: Tree[] = [], posts: Post[] = [], parked: Parked[] = [];
  C.plan.forEach((row, j) => [...row].forEach((kind, i) => {
    const x0 = -halfW + C.road + i * pitch, z0 = -halfD + C.road + j * pitch;
    blocks.push({ kind, x0, z0, x1: x0 + C.block, z1: z0 + C.block });
    const a = x0 + C.pavement, b = z0 + C.pavement, size = C.block - C.pavement * 2;
    /** Fills the block with buildings, with an alley between them that is wide enough to drive down. */
    const fill = (nx: number, nz: number, alleyX: number, alleyZ: number, type: Kind, low: number, high: number) => {
      const w = (size - alleyX * (nx - 1)) / nx, d = (size - alleyZ * (nz - 1)) / nz;
      for (let m = 0; m < nx; m++) for (let n = 0; n < nz; n++) {
        const x = a + m * (w + alleyX), z = b + n * (d + alleyZ);
        buildings.push({ x0: x, z0: z, x1: x + w, z1: z + d, h: between(low, high), kind: type, shade: random() });
      }
    };
    if (kind === 'T') fill(2, 2, 7, 7, 'tower', 24, 46);
    else if (kind === 'O') { if (random() < 0.5) fill(2, 1, 8, 0, 'office', 15, 26); else fill(1, 2, 0, 8, 'office', 15, 26); }
    else if (kind === 'S') fill(3, 2, 0, 9, 'shop', 7, 12);
    else if (kind === 'C') buildings.push({ x0: a, z0: b, x1: a + 6, z1: b + 4, h: 3, kind: 'hut', shade: random() });
    else for (let k = 0; k < 14; k++) {
      const x = between(a + 2, a + size - 2), z = between(b + 2, b + size - 2);
      // Room for a car between them
      if (trees.every((t) => Math.hypot(t.x - x, t.z - z) > 7)) trees.push({ x, z, r: 0.45, h: between(5, 8) });
    }
  }));
  // Lamp posts, trees and parked cars go all the way round each block, just inside the pavement.
  for (const [n, b] of blocks.entries()) for (let side = 0; side < 4; side++) {
    /** `along` the side and `into` the block from it. */
    const at = (along: number, into: number) => (side === 0 ? { x: b.x0 + along, z: b.z0 + into } : side === 1 ? { x: b.x1 - into, z: b.z0 + along } : side === 2 ? { x: b.x1 - along, z: b.z1 - into } : { x: b.x0 + into, z: b.z1 - along });
    for (const a of C.posts) posts.push({ ...at(a, C.postIn), r: 0.13, turn: side });
    if (b.kind !== 'P') for (const a of C.streetTrees) if (random() < 0.75) trees.push({ ...at(a, C.postIn), r: 0.2, h: between(5.5, 7) });
    // The delivery goes to the right of the last block but one in the second row, so nobody parks there.
    if (n === cols * 2 - 2 && side === 1) continue;
    for (const a of C.parked) if (random() < 0.45) {
      const p = at(a, 0.1), [w, d] = side % 2 ? [0.95, 2.25] : [2.25, 0.95]; // half on the pavement
      parked.push({ x0: p.x - w, x1: p.x + w, z0: p.z - d, z1: p.z + d, turn: side + 1, shade: random() });
    }
  }
  // And a few in the car park, which leaves the middle of it free to practise in
  for (const b of blocks) if (b.kind === 'C') for (let i = 0; i < 9; i++) if (random() < 0.6) {
    const x = b.x0 + 15.6 + i * 3.2, z = b.z0 + C.pavement + 2.5;
    parked.push({ x0: x - 0.95, x1: x + 0.95, z0: z - 2.25, z1: z + 2.25, turn: random() < 0.5 ? 0 : 2, shade: random() });
  }
  const far = 30;
  return {
    halfW, halfD, blocks, buildings, trees, posts, parked,
    upX: Array.from({ length: cols + 1 }, (_, i) => -halfW + C.road / 2 + i * pitch),
    acrossZ: Array.from({ length: rows + 1 }, (_, j) => -halfD + C.road / 2 + j * pitch),
    solid: [
      ...buildings, ...parked,
      { x0: -halfW - far, z0: -halfD - far, x1: -halfW, z1: halfD + far }, { x0: halfW, z0: -halfD - far, x1: halfW + far, z1: halfD + far },
      { x0: -halfW - far, z0: -halfD - far, x1: halfW + far, z1: -halfD }, { x0: -halfW - far, z0: halfD, x1: halfW + far, z1: halfD + far },
    ],
  };
}

/** How much of the way from a to b is clear, from 0 to 1, for something `r` across. The camera uses it. */
export function clearTo(solid: readonly Box[], ax: number, az: number, bx: number, bz: number, r: number): number {
  let best = 1;
  for (const s of solid) {
    let enter = 0, leave = 1;
    for (const [a, b, lo, hi] of [[ax, bx, s.x0 - r, s.x1 + r], [az, bz, s.z0 - r, s.z1 + r]] as const) {
      const d = b - a;
      if (Math.abs(d) < 1e-9) { if (a < lo || a > hi) enter = 2; continue; }
      const p = (lo - a) / d, q = (hi - a) / d;
      enter = Math.max(enter, Math.min(p, q));
      leave = Math.min(leave, Math.max(p, q));
    }
    if (enter <= leave) best = Math.min(best, enter);
  }
  return best;
}
