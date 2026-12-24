import { BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, Group, LatheGeometry, PlaneGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { CAMP } from './config';
import type { Kind } from './course';
import { bend, FLAT, lump, Shape, type V3 } from './shape';

const T = CAMP.things, W = CAMP.runner.laneM, EDGE = W * 1.5;
const WOOD = '#b08a62', OLD = '#8b7259', DARK = '#6a5440', POST = '#7a6550', OLIVE = '#666b43', OLIVE2 = '#565b38', ROPE = '#b99c6c', RUBBER = '#26262a', STEEL = '#8b9298', RED = '#b03024', CREAM = '#e8dfca';

const cyl = (r: number, long: number, sides = 24, top = r) => new CylinderGeometry(top, r, long, sides, 1, true);
/** Turned on a lathe, from [out, up] points. Its uv is in metres. */
function lathe(points: readonly (readonly [number, number])[], sides = 28): BufferGeometry {
  const g = new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), sides), uv = g.getAttribute('uv') as BufferAttribute, p = g.getAttribute('position') as BufferAttribute, r = Math.max(...points.map(([x]) => x));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.round(Math.PI * 2 * r * 2) / 2, p.getY(i) + Math.hypot(p.getX(i), p.getZ(i)));
  return g;
}
/** A flat sheet that can be bent, with its uv in metres. It lies flat, from the middle. */
function sheet(w: number, d: number, nx: number, nz: number, y: (x: number, z: number) => number): BufferGeometry {
  const g = new PlaneGeometry(w, d, nx, nz).rotateX(-FLAT), uv = g.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
  return bend(g, (x, _, z) => [x, y(x, z), z]);
}
/** A filled bag that has settled under its own weight. */
function sandbag(n: number): BufferGeometry {
  const g = new SphereGeometry(1, 20, 12), uv = g.getAttribute('uv') as BufferAttribute;
  bend(g, (x, y, z) => {
    const k = (Math.abs(x) ** 3.4 + Math.abs(z) ** 3.4 + Math.abs(y) ** 2.6) ** (-1 / 3), l = 1 + 0.07 * lump(x * 2 + n * 3.1, y * 2, z * 3 + n), end = Math.max(0, Math.abs(x * k) - 0.8);
    return [x * k * 0.33 * l, y * k * 0.125 * l * (1 - end * 1.4) - 0.02 * (1 - (x * k) ** 2), z * k * 0.185 * l * (1 - end * 0.7)];
  });
  const p = g.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + n * 0.17, p.getZ(i) + p.getY(i) + n * 0.31);
  return g;
}
const SACKS = ['#c9ad7c', '#b99b6b', '#d0b688', '#ac9164'];
const bolt = (s: Shape, x: number, y: number, z: number) => s.rod('paint', '#55524c', 0.022, 0.02, [x, y, z], [FLAT, 0, 0], 0.018, 6);
/** Rope wound round something that lies along x. */
const lash = (s: Shape, x: number, y: number, z: number, r: number, turns = 4) => { for (let i = 0; i < turns; i++) s.add('sack', new TorusGeometry(r, 0.017, 5, 18).rotateY(FLAT), ROPE, [x + (i - (turns - 1) / 2) * 0.033, y, z]); };
function wheel(s: Shape, x: number, y: number, z: number, r: number, w: number, out: number): void {
  s.add('plain', lathe([[r * 0.55, -w / 2], [r * 0.9, -w / 2], [r * 0.98, -w * 0.4], [r, -w * 0.25], [r, w * 0.25], [r * 0.98, w * 0.4], [r * 0.9, w / 2], [r * 0.55, w / 2]], 26), RUBBER, [x, y, z], [0, 0, FLAT]);
  for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; for (const k of [-1, 1]) s.box('plain', '#1b1b1e', w * 0.42, 0.035, 0.05, [x + k * w * 0.24, y + Math.cos(a + k * 0.07) * r, z + Math.sin(a + k * 0.07) * r], [a + k * 0.07, 0, 0], 0); }
  s.add('paint', lathe([[0, w * 0.18], [r * 0.2, w * 0.2], [r * 0.24, w * 0.02], [r * 0.45, 0], [r * 0.5, w * 0.36], [r * 0.57, w * 0.4]], 22), OLIVE2, [x, y, z], [0, 0, -out * FLAT]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.rod('paint', STEEL, 0.02, 0.03, [x + out * w * 0.08, y + Math.cos(a) * r * 0.34, z + Math.sin(a) * r * 0.34], [0, 0, FLAT], 0.018, 6); }
}

/** Each thing starts at z = 0 and goes back from there, the way that the runner is going. */
const MAKE: Record<Kind, () => Shape> = {
  sandbags: () => {
    const s = new Shape(0.35);
    let n = 0;
    for (let row = 0; row < 4; row++) for (const d of row === 3 ? [0.45] : [0.26, 0.64]) {
      const count = 3 - (row % 2), half = row % 2 ? 0.33 : 0.6;
      for (let i = 0; i < count; i++, n++) { const x = count === 1 ? 0 : -half + (i * half * 2) / (count - 1); s.add('sack', sandbag(n), SACKS[(n * 7) % 4]!, [x, 0.115 + row * 0.195, -d - ((n * 5) % 3) * 0.012], [((n * 3) % 5 - 2) * 0.02, ((n * 11) % 7 - 3) * 0.035, ((n * 13) % 5 - 2) * 0.018]); }
    }
    // A stick at each end with a hazard board, so that it shows from a long way off
    s.box('timber', OLD, 0.06, 0.62, 0.05, [-0.55, 0.3, 0.09]).box('timber', OLD, 0.06, 0.62, 0.05, [0.55, 0.3, 0.09]).box('timber', WOOD, 1.5, 0.17, 0.03, [0, 0.47, 0.125]).print('hazard', 1.48, 0.155, [0, 0.47, 0.143], undefined, 0.75);
    return s;
  },
  log: () => {
    const s = new Shape(0.3), long = W * 3 + 0.5, g = new CylinderGeometry(0.27, 0.29, long, 26, 40, true), uv = g.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * long);
    bend(g, (x, y, z) => { const k = 1 + 0.055 * lump(x * 9, y * 2.2, z * 9) + 0.03 * lump(x * 20, y * 7, z * 20); return [x * k, y, z * k]; });
    s.add('bark', g, '#a58c70', [0, 0.47, -0.35], [0, 0, FLAT]);
    for (const x of [-1, 1]) {
      s.wrap('rings', new CylinderGeometry(0.283, 0.283, 0.02, 26), '#ffffff', [x * long * 0.5, 0.47, -0.35], [0, 0, FLAT]);
      // Crossed posts at each end, tied on
      for (const k of [-1, 1]) s.rod('bark', POST, 0.075, 1.35, [x * (EDGE - 0.02), 0.5, -0.35 + k * 0.02], [k * 0.62, 0, 0], 0.065, 12);
      lash(s, x * (EDGE - 0.02), 0.47, -0.35, 0.33, 6);
    }
    for (const x of [-W / 2, W / 2]) { s.rod('bark', POST, 0.09, 0.34, [x, 0.1, -0.35], undefined, 0.09, 12); lash(s, x, 0.47, -0.35, 0.3, 3); }
    // Painted bands, one for each lane
    for (const l of [-1, 0, 1]) for (const k of [-1, 0, 1]) s.add('paint', cyl(0.302, 0.21), k ? RED : CREAM, [l * W + k * 0.21, 0.47, -0.35], [0, 0, FLAT]);
    for (let i = 0; i < 4; i++) s.rod('bark', '#93795f', 0.045, 0.16, [-2.7 + i * 1.75, 0.7, -0.3 - (i % 2) * 0.12], [i % 2 ? -0.5 : 0.4, 0, 0.3], 0.03, 8);
    return s;
  },
  trench: () => {
    const L = T.trench.long, s = new Shape(), w = W - 0.12;
    s.add('water', sheet(w - 0.3, L - 0.05, 1, 1, () => 0.035), '#4a4632', [0, 0, -L / 2]);
    // Banks of wet mud all the way round
    const bank = (long: number, at: V3, turn: number, n: number) => s.add('sack', sheet(long, 0.42, 30, 8, (x, z) => { const k = Math.max(0, 1 - Math.abs(z / 0.21) ** 2); return -0.03 + k * (0.125 + 0.05 * lump(x * 4 + n, 0, z * 9)); }), '#5b4431', at, [0, turn, 0]);
    bank(w, [0, 0, 0.02], 0, 1); bank(w, [0, 0, -L], 0, 5); bank(L + 0.2, [-w / 2 + 0.08, 0, -L / 2], FLAT, 9); bank(L + 0.2, [w / 2 - 0.08, 0, -L / 2], FLAT, 13);
    for (const z of [0.1, -L - 0.05]) { s.box('timber', OLD, w, 0.13, 0.09, [0, 0.07, z]); for (const x of [-0.8, 0, 0.8]) s.rod('timber', DARK, 0.045, 0.3, [x, 0.08, z + 0.08], undefined, 0.04, 8); }
    s.print('hazard', w - 0.1, 0.1, [0, 0.075, 0.148], undefined, 1);
    for (const [x, z] of [[-0.45, -0.7], [0.5, -1.7], [-0.25, -2.25]] as const) for (const r of [0.13, 0.24]) s.add('plain', new TorusGeometry(r, 0.006, 4, 28).rotateX(FLAT), '#8d8a74', [x, 0.037, z]);
    for (let i = 0; i < 9; i++) s.add('grass', tuft(0.5, 0.4), '#d8d8b8', [(i % 2 ? 1 : -1) * (w / 2 - 0.05), 0, -0.2 - i * 0.3], [0, i, 0]);
    // The rubber duck has been here since the first version.
    const Y = '#f2bd1c';
    return s.add('plain', bend(new SphereGeometry(1, 20, 14), (x, y, z) => [x * 0.105, y * 0.075 + Math.max(0, z - 0.4) * 0.12, z * 0.14]), Y, [0.34, 0.085, -1.05]).add('plain', new SphereGeometry(0.068, 18, 14), Y, [0.34, 0.2, -1.12])
      .add('plain', new SphereGeometry(1, 12, 8), '#d9651c', [0.34, 0.19, -1.19], undefined, [0.03, 0.011, 0.035]).add('plain', new SphereGeometry(1, 12, 8), '#e3ab12', [0.43, 0.1, -1.04], [0, 0, 0.2], [0.02, 0.04, 0.075]).add('plain', new SphereGeometry(1, 12, 8), '#e3ab12', [0.25, 0.1, -1.04], [0, 0, -0.2], [0.02, 0.04, 0.075])
      .add('plain', new SphereGeometry(0.01, 8, 6), '#111', [0.31, 0.222, -1.175]).add('plain', new SphereGeometry(0.01, 8, 6), '#111', [0.37, 0.222, -1.175]);
  },
  wire: () => {
    const L = T.wire.long, s = new Shape(0.4), half = W / 2 - 0.13, gap = L / 3, sag = (x: number, z: number) => 1.2 - 0.075 * (1 - (x / half) ** 2) * Math.sin((((z % gap) + gap) % gap / gap) * Math.PI) - 0.02 * (1 - (x / half) ** 2);
    for (let i = 0; i <= 3; i++) {
      for (const x of [-1, 1]) { s.rod('bark', POST, 0.058, 1.34, [x * half, 0.63, -i * gap], [0, 0, x * 0.03], 0.052, 10); lash2(s, x * half, 1.2, -i * gap, 0.062); }
      s.rod('bark', '#8d7760', 0.042, half * 2 + 0.3, [0, 1.21, -i * gap], [0, 0, FLAT], 0.038, 10);
    }
    // A cargo net rather than barbs, because it is for children.
    for (let i = 0; i <= 8; i++) { const x = -half + (i / 8) * half * 2; s.pipe('sack', ROPE, 0.014, Array.from({ length: 13 }, (_, k): V3 => [x, sag(x, (k / 12) * L) + 0.03, (-k / 12) * L]), 5, 24); }
    for (let i = 0; i <= 19; i++) { const z = (i / 19) * L; s.pipe('sack', ROPE, 0.014, [-1, -0.5, 0, 0.5, 1].map((k): V3 => [k * half, sag(k * half, z) + 0.03, -z]), 5, 8); }
    for (let i = 0; i < 26; i++) { const x = (((i * 37) % 17) / 17 - 0.5) * half * 1.9, z = ((i * 23) % 26) / 26 * L; s.box('kit', ['#5f6b3a', '#7d6a45', '#474f30'][i % 3]!, 0.05, 0.13 + (i % 4) * 0.03, 0.008, [x, sag(x, z) - 0.05, -z], [0.2, i, 0.15], 0); }
    s.box('timber', WOOD, half * 1.7, 0.3, 0.03, [0, 1.38, 0.06]).print('hazard', half * 1.66, 0.11, [0, 1.46, 0.078], undefined, 0.75).print('keepout', 0.4, 0.3, [0, 1.36, 0.08]);
    return s;
  },
  tank: () => {
    // It is parked beside the course, with a foam gun that reaches right across.
    const s = new Shape(0.7), x = -EDGE - 2.55, z = -0.3, deep = 3.0, side = (points: readonly (readonly [number, number])[], wide: number, tint: string, at = x) => s.add('paint', slab(points, wide), tint, [at, 0, z]);
    // The hull from the side, as [towards the camera, up]
    side([[-2.75, 0.95], [-2.35, 0.5], [2.3, 0.45], [2.6, 0.75], [2.55, 1.22], [-1.55, 1.3]], deep * 0.62, OLIVE);
    side([[-2.5, 1.0], [2.65, 1.0], [2.62, 1.22], [-1.6, 1.3], [-2.45, 1.12]], deep, OLIVE);
    for (const k of [-1, 1]) {
      const tx = x + k * 1.22;
      // The track goes round the wheels in links.
      const loop = track(2.25, 0.36, 0.42, 84);
      loop.forEach(([tz, ty, a]) => s.box('plain', '#34322f', 0.46, 0.05, 0.105, [tx, ty, z + tz], [a, 0, 0], 0).box('plain', '#1f1e1d', 0.4, 0.045, 0.03, [tx, ty + Math.cos(a) * 0.03, z + tz + Math.sin(a) * 0.03], [a, 0, 0], 0));
      for (let i = 0; i < 6; i++) { s.add('plain', lathe([[0.16, -0.17], [0.3, -0.17], [0.31, 0.17], [0.16, 0.17]], 22), RUBBER, [tx, 0.37, z - 1.7 + i * 0.68], [0, 0, FLAT]).add('paint', lathe([[0, 0.2], [0.07, 0.2], [0.08, 0.14], [0.2, 0.13], [0.25, 0.19]], 18), OLIVE2, [tx, 0.37, z - 1.7 + i * 0.68], [0, 0, -k * FLAT]); }
      for (const e of [-1, 1]) s.add('paint', lathe([[0, 0.2], [0.1, 0.2], [0.12, 0.1], [0.3, 0.1], [0.3, -0.1]], 14), OLIVE2, [tx, 0.5, z + e * 2.2], [0, 0, -k * FLAT]);
      for (let i = 0; i < 5; i++) s.box('paint', i % 2 ? OLIVE : '#6d7249', 0.035, 0.36, 0.9, [x + k * (deep / 2 + 0.01), 0.93, z - 1.86 + i * 0.94], [0, 0, k * -0.03], 0.01);
      s.box('paint', OLIVE2, 0.26, 0.13, 0.05, [x + k * 1.2, 1.1, z + 2.66]).add('plain', new SphereGeometry(0.05, 12, 8), '#a8261c', [x + k * 1.26, 1.1, z + 2.68], undefined, [1, 1, 0.4]).add('plain', new SphereGeometry(0.035, 12, 8), '#d98a1e', [x + k * 1.13, 1.1, z + 2.68], undefined, [1, 1, 0.4]);
    }
    // The back: doors for the engine, exhausts, a tow rope and cans of fuel
    s.print('vent', 0.62, 0.42, [x - 0.36, 0.92, z + 2.6]).print('vent', 0.62, 0.42, [x + 0.36, 0.92, z + 2.6]).print('plate', 0.52, 0.13, [x, 0.62, z + 2.52]);
    s.pipe('plain', '#4e4b45', 0.024, [[x - 1.1, 1.33, z + 2.3], [x - 0.4, 1.34, z + 2.45], [x + 0.4, 1.34, z + 2.45], [x + 1.1, 1.33, z + 2.3], [x + 1.2, 1.33, z + 0.6]], 7, 30);
    for (const k of [-0.26, 0, 0.26]) s.box('paint', '#5d6139', 0.2, 0.36, 0.14, [x + 0.95, 1.47, z + 1.6 + k * 0.65], undefined, 0.03);
    // The turret has turned to point across the course.
    s.add('paint', slab([[-1.15, 1.32], [1.15, 1.32], [1.25, 1.62], [0.98, 1.98], [-0.98, 1.98], [-1.25, 1.62]], 1.75, 0.2), '#6d7249', [x, 0, z]);
    s.box('paint', '#6d7249', 0.6, 0.5, 0.95, [x + 1.0, 1.64, z], undefined, 0.08).box('paint', OLIVE2, 0.5, 0.36, 1.7, [x - 1.12, 1.68, z], undefined, 0.04);
    s.add('paint', lathe([[0, 0.1], [0.24, 0.1], [0.29, 0.04], [0.3, -0.06]], 22), OLIVE2, [x - 0.2, 2.06, z + 0.38]).add('paint', lathe([[0, 0.05], [0.24, 0.05], [0.26, -0.04]], 22), OLIVE2, [x - 0.2, 2.02, z - 0.45]);
    s.pipe('plain', '#22231d', 0.007, [[x - 0.8, 2.0, z + 0.6], [x - 0.84, 2.7, z + 0.62], [x - 0.98, 3.5, z + 0.66]], 4, 10);
    for (const dz of [-0.88, 0.88]) s.pipe('paint', OLIVE2, 0.016, [[x - 0.6, 1.62, z + dz], [x - 0.55, 1.72, z + dz * 1.12], [x + 0.35, 1.72, z + dz * 1.12], [x + 0.4, 1.62, z + dz]], 6, 14);
    s.print('flag', 0.42, 0.28, [x, 1.68, z + 1.225], [-0.55, 0, 0]);
    // The gun, wrapped in padding where it goes over the lanes
    const to = EDGE + 0.55, from = x + 1.2;
    s.rod('paint', OLIVE, 0.12, to - from, [(from + to) / 2, 1.62, z], [0, 0, FLAT], 0.12, 20).add('paint', lathe([[0.12, -0.3], [0.17, -0.27], [0.17, 0.27], [0.12, 0.3]], 20), OLIVE2, [-EDGE - 0.4, 1.62, z], [0, 0, FLAT]);
    for (const l of [-1, 0, 1]) s.wrap('bands', new CylinderGeometry(0.2, 0.2, W - 0.2, 24, 1).rotateY(0.4), '#ffffff', [l * W, 1.62, z], [0, 0, FLAT]).rod('plain', RUBBER, 0.21, 0.05, [l * W - (W - 0.2) / 2, 1.62, z], [0, 0, FLAT], 0.21, 20).rod('plain', RUBBER, 0.21, 0.05, [l * W + (W - 0.2) / 2, 1.62, z], [0, 0, FLAT], 0.21, 20);
    for (const l of [-1, 0, 1]) s.wrap('hazard', cyl(0.206, 0.34, 24).rotateZ(FLAT).rotateX(1), '#fff', [l * W, 1.62, z], undefined, 0.5);
    s.add('paint', lathe([[0.12, 0], [0.24, 0.03], [0.24, 0.38], [0.17, 0.4]], 20), STEEL, [to - 0.1, 1.62, z], [0, 0, -FLAT]);
    for (let i = 0; i < 13; i++) { const r = 0.1 + ((i * 7) % 5) * 0.022; s.add('plain', new SphereGeometry(r, 12, 9), '#f6f4ef', [to + 0.3 + ((i * 5) % 7) * 0.03, 1.62 - i * 0.045 + ((i * 3) % 4) * 0.05, z + ((i * 11) % 7 - 3) * 0.045]); }
    for (let i = 0; i < 12; i++) s.add('plain', new SphereGeometry(0.16 + ((i * 7) % 5) * 0.03, 12, 8), '#efece4', [to + 0.35 + (((i * 5) % 7) - 3) * 0.1, 0.05, z + (((i * 11) % 9) - 4) * 0.1], undefined, [1, 0.6, 1]);
    return s;
  },
  wall: () => {
    const s = new Shape(0.7), w = W - 0.16, rows = 9;
    for (let i = 0; i < rows; i++) { const v = (i * 7) % 5; s.box('timber', ['#a5825d', '#8f7355', '#b39069', '#967a5a', '#a98a66'][v]!, w - (v % 3) * 0.03, 0.275, 0.07, [(v - 2) * 0.008, 0.15 + i * 0.285, -0.2 - (v % 2) * 0.008], [0, 0, (v - 2) * 0.003], 0.01); }
    for (const x of [-1, 1]) {
      s.box('timber', DARK, 0.15, 2.85, 0.15, [x * (w / 2 - 0.09), 1.42, -0.31]).box('timber', DARK, 0.11, 2.7, 0.11, [x * (w / 2 - 0.09), 1.1, -0.95], [0.5, 0, 0]).box('timber', OLD, 0.1, 0.1, 1.4, [x * (w / 2 - 0.09), 0.1, -0.95]);
      for (let i = 0; i < rows; i++) bolt(s, x * (w / 2 - 0.09), 0.15 + i * 0.285, -0.155);
    }
    s.box('timber', OLD, w + 0.06, 0.07, 0.24, [0, 2.68, -0.24]);
    s.print('hazard', w - 0.24, 0.24, [0, 1.575, -0.158], undefined, 1).print('target', 0.5, 0.5, [0, 2.12, -0.156]);
    // Ropes to climb, which there is no time for
    for (const x of [-0.58, 0.58]) { s.pipe('sack', ROPE, 0.022, [[x, 2.72, -0.3], [x, 2.73, -0.14], [x + 0.02, 2.2, -0.12], [x - 0.02, 1.3, -0.12], [x + 0.03, 0.45, -0.11]], 7, 26); for (const y of [2.15, 1.7, 1.25, 0.8, 0.45]) s.add('sack', new SphereGeometry(0.042, 10, 8), ROPE, [x, y, -0.115]); }
    for (let i = 0; i < 5; i++) s.add('grass', tuft(0.55, 0.42), '#d4d6b4', [-0.9 + i * 0.45, 0, -0.1 + (i % 2) * 0.05], [0, i * 0.9, 0]);
    return s;
  },
  lorry: () => {
    // A small army truck with a canvas back, seen from behind
    const L = T.lorry.long, s = new Shape(0.8), w = 1.72, back = L * 0.66;
    s.box('paint', OLIVE2, w * 0.6, 0.16, L, [0, 0.56, -L / 2]).box('paint', OLIVE, w, 0.5, back, [0, 0.92, -back / 2], undefined, 0.03).box('paint', OLIVE, w - 0.04, 0.62, L - back, [0, 0.95, -(L + back) / 2], undefined, 0.05).box('paint', OLIVE2, w * 0.9, 0.62, 0.7, [0, 1.48, -back - 0.36], undefined, 0.06);
    // Canvas over hoops, which sinks a little between them
    const hoops = 4, tilt = new CylinderGeometry(1, 1, back - 0.04, 36, 32, true, -FLAT, Math.PI).rotateX(-FLAT), uv = tilt.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3.4, uv.getY(i) * back);
    const over = (x: number, y: number, sag: number): [number, number] => { const k = (Math.abs(x) ** 4 + Math.abs(y) ** 4) ** (-1 / 4); return [x * k * (w / 2 + 0.02) * (1 - sag * 0.035), 1.12 + y * k * 1.06 * (1 - sag * 0.045)]; };
    bend(tilt, (x, y, z) => { const sag = Math.sin((((z / back + 0.5) * hoops) % 1) * Math.PI) + 0.25 * lump(x * 3, y * 4, z * 6); const [a, b] = over(x, Math.abs(y), sag); return [a, b, z]; });
    s.add('canvas', tilt, '#8a8a60', [0, 0, -back / 2]);
    const end = new CylinderGeometry(1, 1, 0.012, 36, 1, false, -FLAT, Math.PI).rotateX(-FLAT), euv = end.getAttribute('uv') as BufferAttribute, ep = end.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < euv.count; i++) euv.setXY(i, ep.getX(i), ep.getY(i));
    bend(end, (x, y, z) => { if (Math.hypot(x, y) < 0.01) return [0, 1.12, z]; const [a, b] = over(x, Math.abs(y), 0); return [a * 0.985, 1.12 + (b - 1.12) * 0.985, z]; });
    s.add('canvas', end, '#7a7b55', [0, 0, -0.05]).add('canvas', end.clone(), '#7a7b55', [0, 0, -back + 0.03]);
    // The back flap, with straps, and a window
    for (const x of [-0.42, 0.42]) { s.box('kit', '#4b4a33', 0.045, 0.98, 0.012, [x, 1.62, -0.03], undefined, 0.004).box('plain', STEEL, 0.07, 0.05, 0.016, [x, 1.28, -0.02], undefined, 0.004); }
    s.box('plain', '#33352c', 0.5, 0.26, 0.012, [0, 1.8, -0.034], undefined, 0.005);
    s.box('paint', '#6d7249', w - 0.05, 0.42, 0.05, [0, 0.93, 0.02], undefined, 0.012).print('plate', 0.44, 0.11, [0.42, 0.86, 0.05]).print('hazard', w - 0.2, 0.1, [0, 1.09, 0.05], undefined, 1);
    for (const x of [-1, 1]) {
      s.box('paint', OLIVE2, 0.12, 0.3, 0.07, [x * (w / 2 - 0.08), 0.92, 0.055]).rod('plain', '#a81f16', 0.042, 0.03, [x * (w / 2 - 0.08), 0.99, 0.1], [FLAT, 0, 0], 0.036, 16).rod('plain', '#d98a1e', 0.036, 0.03, [x * (w / 2 - 0.08), 0.87, 0.1], [FLAT, 0, 0], 0.03, 16);
      for (const z of [0.52, 2.45]) { wheel(s, x * (w / 2 - 0.13), 0.38, -z, 0.38, 0.24, x); s.add('paint', new CylinderGeometry(0.5, 0.5, 0.3, 20, 1, true, 0, Math.PI).rotateZ(FLAT), OLIVE2, [x * (w / 2 - 0.12), 0.42, -z], [0, 0, 0]); }
      s.box('plain', '#1d1d1f', 0.26, 0.34, 0.02, [x * (w / 2 - 0.14), 0.42, 0.03], [0.08, 0, 0], 0).box('plain', '#1f2022', 0.04, 0.2, 0.14, [x * (w / 2 + 0.12), 1.55, -back - 0.6], undefined, 0.015);
    }
    s.box('paint', '#4a4d38', w + 0.04, 0.12, 0.1, [0, 0.56, 0.06], undefined, 0.02).add('paint', new TorusGeometry(0.06, 0.018, 8, 16), STEEL, [0, 0.52, 0.13]);
    // The spare wheel, and a spade strapped on
    s.add('plain', lathe([[0.17, -0.09], [0.31, -0.09], [0.345, 0], [0.31, 0.09], [0.17, 0.09]], 26), RUBBER, [-0.38, 0.92, 0.13], [FLAT, 0, 0]).add('paint', lathe([[0, 0.05], [0.12, 0.05], [0.18, 0.02]], 20), OLIVE2, [-0.38, 0.92, 0.13], [FLAT, 0, 0]);
    return s;
  },
  drum: () => {
    // It lies along x and turns, so there is no top or bottom to be dirty.
    const s = new Shape(), r = 0.42, l = 0.72, ribs: [number, number][] = [[0, -l + 0.03], [r - 0.05, -l + 0.03], [r - 0.045, -l], [r, -l], [r, -l + 0.03]];
    for (const y of [-0.24, 0.24]) ribs.push([r - 0.012, y - 0.05], [r + 0.012, y - 0.018], [r + 0.012, y + 0.018], [r - 0.012, y + 0.05]);
    ribs.push([r, l - 0.03], [r, l], [r - 0.045, l], [r - 0.05, l - 0.03], [0, l - 0.03]);
    s.add('paint', lathe(ribs, 36), '#c0392a', undefined, [0, 0, FLAT]);
    s.add('paint', cyl(r + 0.003, 0.34, 36), CREAM, undefined, [0, 0, FLAT]);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; s.wrap('hazard', new CylinderGeometry(r + 0.006, r + 0.006, 0.22, 10, 1, true, a, 1.3).rotateZ(FLAT), '#fff', [0, 0, 0], undefined, 0.55); }
    for (const x of [-1, 1]) s.rod('paint', STEEL, 0.05, 0.03, [x * (l - 0.02), 0.22, 0.1], [0, 0, FLAT], 0.05, 14).rod('paint', STEEL, 0.028, 0.03, [x * (l - 0.02), -0.2, -0.1], [0, 0, FLAT], 0.028, 12);
    return s;
  },
  bag: () => {
    // Hangs from the frame, from y = 0 at the top.
    const s = new Shape(), y = -3.1, body = lathe([[0, -0.76], [0.3, -0.76], [0.4, -0.7], [0.435, -0.5], [0.43, 0], [0.4, 0.45], [0.36, 0.66], [0.2, 0.76], [0, 0.78]], 32);
    bend(body, (a, b, c) => { const k = 1 + 0.045 * lump(a * 5, b * 5, c * 5) + 0.02 * Math.sin(b * 34 + a * 3) * Math.exp(-(((b - 0.5) / 0.2) ** 2)); return [a * k, b, c * k]; });
    s.add('canvas', body, '#a8935f', [0, y, 0]);
    for (const [at, r] of [[0.42, 0.42], [-0.52, 0.45]] as const) s.add('kit', lathe([[r - 0.02, -0.06], [r + 0.012, -0.055], [r + 0.012, 0.055], [r - 0.02, 0.06]], 32), '#4a3524', [0, y + at, 0]);
    s.add('paint', lathe([[0.442, -0.11], [0.45, -0.1], [0.446, 0.1], [0.436, 0.11]], 32), RED, [0, y - 0.08, 0]);
    s.print('target', 0.34, 0.34, [0, y - 0.08, 0.458]);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; s.pipe('kit', '#4a3524', 0.018, [[Math.cos(a) * 0.41, y + 0.4, Math.sin(a) * 0.41], [Math.cos(a) * 0.34, y + 0.72, Math.sin(a) * 0.34], [0, y + 1.12, 0]], 6, 10); }
    for (let i = 0; i < 7; i++) s.add('paint', new TorusGeometry(0.035, 0.011, 6, 12), STEEL, [0, y + 1.14 + i * 0.056, 0], [0, i % 2 ? FLAT : 0, 0], [1, 1.25, 1]);
    return s.rod('sack', ROPE, 0.032, 3.1 - 1.52, [0, -(3.1 - 1.52) / 2, 0], undefined, 0.032, 10);
  },
  mat: () => {
    const L = T.mat.long, s = new Shape(0.2), w = W - 0.3, y = 0.3;
    for (const z of [0.03, -L]) s.rod('paint', STEEL, 0.03, w, [0, y - 0.03, z], [0, 0, FLAT], 0.03, 12);
    for (const x of [-1, 1]) { s.rod('paint', STEEL, 0.03, L, [x * w / 2, y - 0.03, -L / 2], [FLAT, 0, 0], 0.03, 12); for (const z of [-0.1, -L + 0.1]) s.rod('paint', STEEL, 0.026, y, [x * (w / 2 - 0.02), y / 2 - 0.02, z], undefined, 0.026, 10); }
    // Black fabric in the middle, on springs, with padding round it
    s.add('plain', sheet(w - 0.3, L - 0.3, 10, 8, (x, z) => y - 0.04 * (1 - (x / w) ** 2 * 4) * (1 - (z / L) ** 2 * 4)), '#232427', [0, 0, -L / 2]);
    s.wrap('arrow', bend(new PlaneGeometry(0.86, 0.74, 8, 8).rotateX(-FLAT), (x, _, z) => [x, y + 0.008 - 0.04 * (1 - (x / w) ** 2 * 4) * (1 - (z / L) ** 2 * 4), z]), '#ffffff', [0, 0, -L / 2]);
    for (let i = 0; i < 13; i++) for (const z of [-0.09, -L + 0.12]) s.rod('paint', '#b9bec2', 0.012, 0.13, [-w / 2 + 0.14 + i * ((w - 0.28) / 12), y - 0.005, z], [FLAT, 0, 0], 0.012, 6);
    for (const z of [0.0, -L + 0.02]) s.box('canvas', '#2f6d9c', w + 0.1, 0.055, 0.17, [0, y + 0.015, z], undefined, 0.025);
    for (const x of [-1, 1]) s.box('canvas', '#2f6d9c', 0.17, 0.055, L, [x * (w / 2 - 0.02), y + 0.015, -L / 2], undefined, 0.025);
    return s.print('hazard', w, 0.13, [0, 0.16, 0.07], undefined, 1).box('timber', OLD, w, 0.15, 0.03, [0, 0.16, 0.05]);
  },
};
function lash2(s: Shape, x: number, y: number, z: number, r: number): void { for (let i = 0; i < 3; i++) s.add('sack', new TorusGeometry(r, 0.013, 5, 14).rotateX(FLAT), ROPE, [x, y - 0.03 + i * 0.026, z]); }

/** The points round a tank's track: along, up and which way it is leaning. */
function track(half: number, r: number, mid: number, n: number): [number, number, number][] {
  const round = Math.PI * r, total = half * 4 + round * 2;
  return Array.from({ length: n }, (_, i) => {
    let d = (i / n) * total;
    if (d < half * 2) return [-half + d, mid + r, 0];
    d -= half * 2;
    if (d < round) { const a = d / r; return [half + Math.sin(a) * r, mid + Math.cos(a) * r, a]; }
    d -= round;
    if (d < half * 2) return [half - d, mid - r, Math.PI];
    const a = (d - half * 2) / r + Math.PI;
    return [-half + Math.sin(a) * r, mid + Math.cos(a) * r, a];
  });
}
/** A shape seen from the side, as [towards the camera, up] points in order, and `wide` across. `lean` brings the top in. */
function slab(points: readonly (readonly [number, number])[], wide: number, lean = 0): BufferGeometry {
  const at: number[] = [], uv: number[] = [], low = Math.min(...points.map((p) => p[1])), high = Math.max(...points.map((p) => p[1])), half = (y: number) => (wide / 2) * (1 - (lean * (y - low)) / (high - low));
  const put = (x: number, [z, y]: readonly [number, number], u: number, v: number) => { at.push(x, y, z); uv.push(u, v); };
  const mid = [points.reduce((m, p) => m + p[0], 0) / points.length, points.reduce((m, p) => m + p[1], 0) / points.length] as const;
  // Which way round the points go, so that every face looks outwards
  const area = points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]!; return sum + p[0] * q[1] - q[0] * p[1]; }, 0), list = area < 0 ? points : [...points].reverse();
  let along = 0;
  list.forEach((p, i) => {
    const q = list[(i + 1) % list.length]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = half(p[1]), b = half(q[1]);
    put(-a, p, -a, along); put(b, q, b, along + l); put(a, p, a, along); put(-a, p, -a, along); put(-b, q, -b, along + l); put(b, q, b, along + l);
    along += l;
    const m = half(mid[1]);
    put(m, mid, mid[0], mid[1]); put(a, p, p[0], p[1]); put(b, q, q[0], q[1]);
    put(-m, mid, mid[0], mid[1]); put(-b, q, q[0], q[1]); put(-a, p, p[0], p[1]);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.computeVertexNormals();
  return g;
}
/** Three pieces of card crossed over, with a picture of grass on them. They are lit as if they were flat ground. */
function tuft(w: number, h: number): BufferGeometry {
  const at: number[] = [], uv: number[] = [], normal: number[] = [];
  for (let i = 0; i < 2; i++) {
    const a = (i * Math.PI) / 2 + 0.3, c = (Math.cos(a) * w) / 2, s = (Math.sin(a) * w) / 2;
    for (const [k, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]] as const) { at.push(c * k, y * h - 0.02, s * k); uv.push(k / 2 + 0.5, y * 0.98 + 0.01); normal.push(0, 1, 0); }
  }
  const g = new BufferGeometry();
  for (const [name, list, n] of [['position', at, 3], ['uv', uv, 2], ['normal', normal, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), n));
  return g;
}

const made = new Map<string, Group>();
/** Makes each thing once, and copies share it. */
const copy = (name: string, make: () => Shape): Group => { let g = made.get(name); if (!g) made.set(name, (g = make().group((s) => s !== 'grass' && s !== 'water'))); return g.clone(); };
export const thingMesh = (kind: Kind): Group => copy(kind, MAKE[kind]);
/** Makes one of everything, so that nothing has to be worked out while somebody is playing. */
export const everything = (): Group[] => [...(Object.keys(MAKE) as Kind[]).map(thingMesh), tagMesh()];

export const BAG_TOP = 4.4;
export const gantry = (): Group => copy('gantry', () => {
  const s = new Shape(0.6), out = EDGE + 0.75;
  s.rod('bark', '#94795c', 0.13, out * 2 + 0.7, [0, BAG_TOP + 0.12, 0], [0, 0, FLAT], 0.12, 16);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) s.rod('bark', POST, 0.11, BAG_TOP + 0.75, [x * out, BAG_TOP / 2 + 0.1, z * 0.52], [-z * 0.23, 0, 0], 0.09, 12);
    lash(s, x * out, BAG_TOP + 0.08, 0, 0.17, 7);
    s.rod('bark', DARK, 0.06, 1.35, [x * out, 1.25, 0], [FLAT, 0, 0], 0.06, 10).rod('bark', DARK, 0.055, 1.5, [x * (out - 0.5), BAG_TOP - 0.45, 0], [0, 0, x * 0.8], 0.055, 10);
    for (let i = 0; i < 4; i++) s.add('sack', sandbag(i + 20), SACKS[i]!, [x * (out + 0.02), 0.12 + (i > 2 ? 0.2 : 0), -0.75 + (i % 3) * 0.62], [0, i * 0.7, 0]);
  }
  for (const x of [-1, 1]) s.box('timber', WOOD, 1.6, 0.22, 0.03, [x * W, BAG_TOP - 0.22, 0.16]).print('hazard', 1.56, 0.19, [x * W, BAG_TOP - 0.22, 0.178], undefined, 0.75);
  return s;
});
/** A brass name tag on a loop of chain, bigger than a real one so that it can be seen. */
export const tagMesh = (): Group => copy('tag', () => {
  const s = new Shape(), G = '#ffc94a', plate = bend(new SphereGeometry(1, 32, 16), (x, y, z) => { const k = (Math.abs(x) ** 3.4 + Math.abs(y) ** 3.4) ** (-1 / 3.4), r = Math.min(1, Math.hypot(x, y) * 1.25); return [x * k * r * 0.17, y * k * r * 0.27, Math.sign(z) * 0.018 * Math.min(1, (1 - r) * 14)]; });
  s.add('gold', plate, G).pipe('gold', '#e2a52c', 0.012, [[0.12, 0.235, 0], [0.15, 0, 0], [0.12, -0.235, 0], [0, -0.262, 0], [-0.12, -0.235, 0], [-0.15, 0, 0], [-0.12, 0.235, 0], [0, 0.262, 0], [0.12, 0.235, 0]], 6, 48);
  for (const z of [-1, 1]) { for (const [y, w] of [[0.09, 0.18], [0.03, 0.14], [-0.03, 0.19], [-0.13, 0.1]] as const) s.box('gold', '#c98d22', w, 0.026, 0.01, [0, y, z * 0.018], undefined, 0.004); s.add('plain', new TorusGeometry(0.024, 0.007, 6, 16), '#6a4a14', [0, 0.195, z * 0.017]); }
  for (let i = 0; i < 17; i++) { const a = -0.35 + (i / 16) * (Math.PI + 0.7); s.add('gold', new SphereGeometry(0.0145, 8, 6), '#f0d080', [Math.cos(a) * 0.1, 0.27 + Math.sin(a) * 0.12, 0]); }
  return s;
});
/** Goes over the course every so often. */
export const flagMesh = (): Group => copy('flag', () => {
  const s = new Shape(0.6), out = EDGE + 0.62;
  for (const x of [-1, 1]) {
    for (const [dx, dz] of [[0, -0.25], [0, 0.25], [0.42, 0]] as const) s.rod('paint', STEEL, 0.035, 5.4, [x * (out + dx), 2.7, dz], undefined, 0.035, 10);
    for (let i = 0; i < 7; i++) { const y = 0.4 + i * 0.75; s.rod('paint', '#767d83', 0.018, 0.5, [x * out, y, 0], [FLAT, 0, 0], 0.018, 8).rod('paint', '#767d83', 0.016, 0.88, [x * (out + 0.21), y + 0.36, 0.12], [0.3, 0, x * (i % 2 ? 0.5 : -0.5)], 0.016, 8); }
    for (let i = 0; i < 6; i++) s.add('sack', sandbag(i + 40), SACKS[i % 4]!, [x * (out + 0.2), 0.12 + (i > 3 ? 0.2 : 0), -0.6 + (i % 4) * 0.4], [0, i * 0.6, 0]);
    s.box('canvas', '#8c2a22', 0.5, 1.1, 0.02, [x * (out + 0.21), 4.4, 0.27], undefined, 0);
  }
  s.rod('paint', STEEL, 0.035, out * 2, [0, 5.25, 0], [0, 0, FLAT], 0.035, 10).rod('paint', STEEL, 0.035, out * 2, [0, 4.0, 0], [0, 0, FLAT], 0.035, 10);
  const cloth = new PlaneGeometry(out * 2 - 0.2, 1.28, 48, 6);
  return s.wrap('checks', bend(cloth, (x, y, z) => [x, y - 0.035 * Math.abs(Math.sin(x * 2.1)) * (y > 0 ? 1 : 0.3), z + 0.05 * Math.sin(x * 4.2) * (0.6 - y) + 0.02 * lump(x * 3, y * 3, 0)]), '#fff', [0, 4.62, 0.05]);
});

// ---- beside the course ----

type Put = (s: Shape, x: number, z: number, turn: number, n: number) => void;
/** Draws something as if it were at 0 and moves it afterwards. */
const placed = (draw: (s: Shape) => void): Put => (s, x, z, turn) => { const own = new Shape(0.9); draw(own); for (const [kind, g] of own.parts()) s.take(kind, g, [x, 0, z], turn); };

const pine: Put = (s, x, z, turn, n) => {
  const tall = 7 + ((n * 37) % 10) * 0.42, own = new Shape(), layers = 14;
  own.rod('bark', '#77604c', 0.17, tall * 0.94, [0, tall * 0.47, 0], undefined, 0.03, 8);
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1), y = tall * (0.16 + t * 0.78), long = (1 - t) ** 0.85 * tall * 0.27 + 0.42, count = 8 - Math.floor(t * 3), tint = ['#eef2dc', '#dfe8cc', '#cbd8b8'][(i + n) % 3]!;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + i * 0.9 + n, g = new PlaneGeometry(long * 0.95, long, 1, 2).translate(0, long / 2, 0), p = g.getAttribute('position') as BufferAttribute;
      for (let v = 0; v < p.count; v++) { const e = p.getY(v) / long; p.setZ(v, -Math.abs(p.getX(v)) * 0.25 - e * e * long * 0.16); }
      g.rotateX(FLAT + 0.12 - t * 0.55).rotateY(a).translate(0, y, 0);
      // Lit as one big cone, rather than as lots of flat cards
      const q = g.getAttribute('position') as BufferAttribute, m = g.getAttribute('normal') as BufferAttribute;
      for (let v = 0; v < q.count; v++) { const l = Math.hypot(q.getX(v), q.getZ(v)) || 1; m.setXYZ(v, (q.getX(v) / l) * 0.8, 0.6, (q.getZ(v) / l) * 0.8); }
      own.add('pine', g, tint);
    }
  }
  for (const [kind, g] of own.parts()) s.take(kind, g, [x, 0, z], turn);
};
const bush: Put = (s, x, z, _, n) => {
  for (let i = 0; i < 26; i++) {
    const y = 1 - ((i + 0.5) / 26) * 1.5, a = i * 2.4 + n, r = Math.sqrt(Math.max(0, 1 - y * y)), g = new PlaneGeometry(0.75, 0.75).rotateX(((i * 53) % 63) / 10).rotateY(((i * 29) % 63) / 10), m = g.getAttribute('normal') as BufferAttribute;
    for (let v = 0; v < 4; v++) m.setXYZ(v, Math.cos(a) * r * 0.7, y * 0.5 + 0.6, Math.sin(a) * r * 0.7);
    s.add('leaves', g, i % 2 ? '#c9cfb4' : '#b4bf9c', [x + Math.cos(a) * r * 0.62, 0.55 + y * 0.5, z + Math.sin(a) * r * 0.62]);
  }
};
const tent = placed((s) => {
  const w = 2.3, h = 2.7, wall = 0.85, d = 5.6;
  for (const k of [-1, 1]) {
    const roof = new PlaneGeometry(d, 1, 24, 10), uv = roof.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * d, uv.getY(i) * 3);
    s.add('canvas', bend(roof, (x, y) => { const t = y + 0.5, sag = Math.sin(t * Math.PI) * 0.1 + 0.05 * Math.sin((x / d + 0.5) * Math.PI * 3) ** 2; return [k * (w + 0.18) * (1 - t), wall + (h - wall) * t - sag, -k * x]; }), '#8d8c63').add('canvas', bend(new PlaneGeometry(d - 0.1, wall, 20, 3), (x, y) => [k * (w + 0.05 * Math.sin(x * 5)), y + wall / 2, -k * x]), '#7f7f59');
    for (let i = 0; i < 4; i++) { const z = -d / 2 + 0.3 + i * ((d - 0.6) / 3); s.pipe('sack', ROPE, 0.012, [[k * (w + 0.15), wall + 0.05, z], [k * (w + 1.2), 0.02, z]], 4, 2).rod('timber', DARK, 0.025, 0.3, [k * (w + 1.2), 0.08, z], [0, 0, k * 0.4], 0.02, 6); }
  }
  for (const z of [-1, 1]) for (const k of [-1, 1]) {
    const flap = new BufferGeometry(), open = z > 0 ? 0.55 : 0;
    const a: V3 = [k * open, 0, z * (d / 2 - 0.02 + open * 0.3)], b: V3 = [k * w, 0, z * (d / 2 - 0.02)], c: V3 = [k * w, wall, z * (d / 2 - 0.02)], t: V3 = [0, h - 0.04, z * (d / 2 - 0.02)];
    flap.setAttribute('position', new BufferAttribute(new Float32Array(k * z > 0 ? [...a, ...b, ...c, ...a, ...c, ...t] : [...a, ...c, ...b, ...a, ...t, ...c]), 3));
    const p = flap.getAttribute('position') as BufferAttribute, uv = new Float32Array(12);
    for (let i = 0; i < 6; i++) { uv[i * 2] = p.getX(i); uv[i * 2 + 1] = p.getY(i); }
    flap.setAttribute('uv', new BufferAttribute(uv, 2)); flap.computeVertexNormals();
    s.add('canvas', flap, '#84845c');
  }
  s.box('plain', '#23241d', 1.4, 2.0, 0.02, [0, 0.95, d / 2 - 0.35], undefined, 0).rod('timber', OLD, 0.045, h + 0.25, [0, h / 2, d / 2 + 0.04], undefined, 0.04, 8);
  for (let i = 0; i < 3; i++) s.box('timber', ['#7d7a55', '#8a8560', '#767350'][i]!, 0.8, 0.45, 0.5, [-1.6 + (i === 2 ? 0.2 : i * 0.1), 0.23 + (i > 1 ? 0.46 : 0), d / 2 + 0.5 + (i === 1 ? 0.6 : 0)], [0, i * 0.2, 0]);
});
const tower = placed((s) => {
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) s.rod('bark', POST, 0.13, 7.4, [x * 1.35, 3.6, z * 1.35], [-z * 0.05, 0, x * 0.05], 0.1, 10);
    for (const [y, l] of [[1.4, 3.4], [3.2, 3.2]] as const) for (const k of [-1, 1]) s.box('timber', OLD, 0.06, l, 0.14, [x * 1.45, y + 0.3, 0], [k * 0.95, 0, 0]).box('timber', OLD, 0.14, l, 0.06, [0, y + 0.3, x * 1.45], [0, 0, k * 0.95]);
    for (let i = 0; i < 4; i++) s.box('timber', i % 2 ? WOOD : OLD, 2.9, 0.2, 0.05, [0, 5.15 + i * 0.24, x * 1.4]).box('timber', i % 2 ? OLD : WOOD, 0.05, 0.2, 2.9, [x * 1.4, 5.15 + i * 0.24, 0]);
    s.add('iron', new PlaneGeometry(4, 2.2).rotateX(-FLAT), '#b9bdb8', [x * 0.95, 7.55, 0], [0, FLAT, 0]);
  }
  for (let i = 0; i < 9; i++) s.box('timber', i % 2 ? WOOD : OLD, 0.32, 0.06, 3, [-1.36 + i * 0.34, 5, 0]);
  for (const x of [-0.26, 0.26]) s.box('timber', DARK, 0.07, 5.5, 0.09, [x, 2.7, 1.85], [0.09, 0, 0]);
  for (let i = 0; i < 14; i++) s.box('timber', OLD, 0.5, 0.05, 0.05, [0, 0.35 + i * 0.36, 2.07 - i * 0.033]);
  s.print('flag', 1.5, 1, [0, 5.55, 1.45]).add('paint', lathe([[0.02, 0], [0.24, 0.05], [0.26, 0.3], [0.2, 0.32]], 20), STEEL, [1.1, 6.35, 1.5], [1.7, 0, 0]);
  for (let i = 0; i < 9; i++) s.add('sack', sandbag(i + 60), SACKS[i % 4]!, [-1.2 + (i % 5) * 0.6, 0.12 + (i > 4 ? 0.2 : 0), -1.9], [0, i * 0.13, 0]);
});
const crates = placed((s) => {
  const crate = (w: number, h: number, d: number, [x, y, z]: V3, turn: number, tint: string) => {
    const c = Math.cos(turn), n = Math.sin(turn), at = (a: number, b: number, e: number): V3 => [x + a * c + e * n, y + b, z - a * n + e * c];
    s.box('timber', tint, w, h, d, [x, y, z], [0, turn, 0]);
    for (const k of [-1, 1]) for (const b of [-1, 1]) s.box('timber', OLIVE2, w + 0.04, 0.1, 0.04, at(0, b * (h / 2 - 0.05), k * (d / 2 + 0.01)), [0, turn, 0]).box('timber', OLIVE2, 0.1, h, 0.04, at(k * (w / 2 - 0.05), 0, b * (d / 2 + 0.01)), [0, turn, 0]);
    s.print('crate', Math.min(w - 0.24, (h - 0.24) * 2), Math.min((w - 0.24) / 2, h - 0.24), at(0, 0, d / 2 + 0.012), [0, turn, 0]);
  };
  crate(1.3, 0.85, 0.9, [0, 0.43, 0], 0.1, '#8d8a60'); crate(1.2, 0.8, 0.9, [1.45, 0.41, 0.2], -0.25, '#84805a'); crate(1.15, 0.75, 0.85, [0.6, 1.24, 0.05], 0.3, '#949168');
  for (const [x, z, tint] of [[-1.15, 0.3, '#a33a2b'], [-1.35, -0.45, OLIVE], [-1.75, 0.1, '#4b6170']] as const) s.add('paint', lathe([[0, 0.9], [0.27, 0.9], [0.275, 0.93], [0.3, 0.93], [0.3, 0.9], [0.288, 0.64], [0.303, 0.62], [0.303, 0.6], [0.288, 0.58], [0.288, 0.34], [0.303, 0.32], [0.303, 0.3], [0.288, 0.28], [0.3, 0.02], [0.3, 0]], 24), tint, [x, 0, z]);
});
const hut = placed((s) => {
  const r = 2.35, d = 7.2, skin = new CylinderGeometry(r, r, d, 30, 1, true, 0, Math.PI), uv = skin.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * d, uv.getX(i) * Math.PI * r);
  s.add('iron', skin.rotateZ(FLAT).rotateY(FLAT), '#a9ae9e', [0, 0.25, 0]);
  for (const z of [-1, 1]) {
    const end = new CylinderGeometry(r - 0.05, r - 0.05, 0.06, 30, 1, false, 0, Math.PI).rotateZ(FLAT).rotateY(FLAT), p = end.getAttribute('position') as BufferAttribute, e = end.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < e.count; i++) e.setXY(i, p.getX(i), p.getY(i));
    s.add('timber', end, '#8b8f6d', [0, 0.25, z * (d / 2 - 0.12)]);
  }
  s.box('paint', '#8d8a80', r * 2 + 0.2, 0.3, d + 0.1, [0, 0.13, 0]);
  const f = d / 2 - 0.06;
  s.box('timber', '#4f5a3c', 1.0, 1.95, 0.06, [0, 1.25, f]).box('timber', CREAM, 1.16, 0.09, 0.09, [0, 2.27, f]).box('timber', CREAM, 0.08, 2, 0.09, [-0.54, 1.25, f]).box('timber', CREAM, 0.08, 2, 0.09, [0.54, 1.25, f]).add('paint', new SphereGeometry(0.04, 10, 8), '#c9a13a', [0.38, 1.25, f + 0.06]).box('timber', OLD, 1.4, 0.14, 0.6, [0, 0.2, f + 0.35]);
  for (const x of [-1.22, 1.22]) { s.box('water', '#3b4b55', 0.7, 0.65, 0.05, [x, 1.5, f], undefined, 0).box('timber', CREAM, 0.8, 0.07, 0.09, [x, 1.14, f]).box('timber', CREAM, 0.8, 0.07, 0.09, [x, 1.86, f]).box('timber', CREAM, 0.05, 0.7, 0.08, [x, 1.5, f]); for (const k of [-1, 1]) s.box('timber', CREAM, 0.06, 0.75, 0.09, [x + k * 0.38, 1.5, f]); }
  s.rod('paint', '#5b5a55', 0.08, 1.3, [-0.9, 2.9, 1.5], undefined, 0.08, 12).add('paint', new ConeGeometry(0.15, 0.12, 12), '#5b5a55', [-0.9, 3.62, 1.5]);
});
const pole = placed((s) => {
  s.add('paint', lathe([[0.5, 0], [0.5, 0.18], [0.34, 0.2], [0.34, 0.36], [0, 0.38]], 20), '#cfc9bb').rod('paint', CREAM, 0.065, 8.2, [0, 4.3, 0], undefined, 0.035, 14).add('gold', new SphereGeometry(0.09, 14, 10), '#e2b040', [0, 8.45, 0]).pipe('sack', '#d8cfb8', 0.008, [[0.08, 1.1, 0], [0.07, 4.5, 0.02], [0.05, 8.2, 0]], 4, 6);
  s.wrap('flag', bend(new PlaneGeometry(2.1, 1.35, 26, 10), (x, y, z) => { const t = x / 2.1 + 0.5; return [x, y - t * t * 0.22, z + Math.sin(t * 8.5 + y * 0.9) * 0.15 * t]; }), '#fff', [1.12, 7.5, 0]);
});
const tyres = placed((s) => {
  const tyre = (x: number, y: number, z: number, turn: V3, tint = RUBBER) => s.add('plain', lathe([[0.2, -0.1], [0.33, -0.12], [0.385, -0.07], [0.395, 0], [0.385, 0.07], [0.33, 0.12], [0.2, 0.1], [0.23, 0], [0.2, -0.1]], 24), tint, [x, y, z], turn);
  for (let i = 0; i < 4; i++) tyre((i % 2) * 0.04, 0.12 + i * 0.235, 0, [0.02 * i, 0, 0.02], i % 2 ? '#2f3034' : RUBBER);
  for (let i = 0; i < 3; i++) tyre(0.86 + (i % 2) * 0.03, 0.12 + i * 0.235, 0.12, [0, 0, 0.015], i === 1 ? '#c9c4b6' : RUBBER);
  tyre(0.4, 0.38, 0.62, [1.2, 0.2, 0]);
});
const targets = placed((s) => {
  for (const x of [-1.1, 0, 1.1]) { for (const k of [-0.32, 0.32]) s.box('timber', DARK, 0.06, 1.9, 0.06, [x + k, 0.9, 0], [-0.06, 0, 0]); s.box('timber', WOOD, 0.86, 0.86, 0.03, [x, 1.4, 0.0], [-0.06, 0, 0]).print('target', 0.8, 0.8, [x, 1.4, 0.022], [-0.06, 0, 0]); }
});
const light = placed((s) => {
  s.rod('paint', '#7d8488', 0.08, 6.4, [0, 3.2, 0], undefined, 0.05, 10).box('paint', '#7d8488', 1.3, 0.07, 0.07, [0, 6.35, 0]);
  for (const x of [-0.45, 0.45]) s.box('paint', '#3c4042', 0.5, 0.34, 0.2, [x, 6.3, 0.16], [0.5, 0, 0], 0.03).box('water', '#cfd6d8', 0.42, 0.27, 0.02, [x, 6.25, 0.262], [0.5, 0, 0], 0);
});

/** How long each piece of the camp is, and what is in it: [what, how far out, how far along, which way it faces]. */
export const PATCH = 54;
type Item = readonly [Put, number, number, number];
const LAYOUT: readonly (readonly Item[])[] = [
  [[tent, 13.2, 10, -0.5], [crates, 8.4, 19, -0.3], [tower, 12, 32, -0.35], [tyres, 7.6, 41, 0], [tent, -14, 14, 0.5], [light, -9.6, 25, 0.6], [hut, -15, 40, 0.62]],
  [[hut, 14, 14, -0.65], [pole, 8.8, 26, 0], [targets, 10, 36, -0.4], [tent, 13.4, 47, -0.4], [tower, -13, 12, 0.35], [crates, -10.2, 24, 0.4], [tent, -14, 38, 0.45]],
  [[tyres, 7.8, 6, 0], [tent, 13, 16, -0.45], [light, 7.7, 27, -0.6], [hut, 14.4, 40, -0.6], [targets, -11, 10, 0.4], [pole, -10, 22, 0], [tent, -14.2, 33, 0.5], [crates, -10.2, 46, 0.3]],
  [[crates, 8.6, 8, -0.35], [tower, 12.4, 20, -0.3], [tent, 13.6, 36, -0.5], [tyres, 7.8, 46, 0.3], [hut, -15, 16, 0.6], [tyres, -9.8, 28, 0.2], [tower, -13, 43, 0.3]],
];
/** The camp for one stretch of the course, all in one. */
function patch(n: number): Group {
  const s = new Shape();
  let k = n * 1013 + 5;
  const r = () => { k = (k * 48271) % 2147483647; return k / 2147483647; };
  const items = LAYOUT[n]!;
  items.forEach(([put, x, z, turn], i) => put(s, x, -z, turn, i));
  // A forest behind, with nothing growing through the huts
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1, x = side * (18.5 + r() * 24), z = ((i + r()) / 26) * PATCH;
    pine(s, x, -z, 0, i + n * 26);
  }
  for (let i = 0; i < 9; i++) { const side = i % 2 ? 1 : -1, x = side * (side < 0 ? 9.4 + r() * 2 : 7.4 + r() * 2), z = r() * PATCH; if (items.every(([, ix, iz]) => Math.hypot(ix - x, iz - z) > 4)) bush(s, x, -z, 0, i); }
  // Edges of split logs, and stakes painted at the top
  for (const side of [-1, 1]) {
    for (let z = 0; z < PATCH; z += 2.7) { s.rod('bark', ['#8d755c', '#7d6751', '#9a8268'][Math.floor(r() * 3)]!, 0.085, 2.62, [side * (EDGE + 0.2), 0.05, -z - 1.35], [FLAT, 0, 0], 0.075, 9); s.rod('timber', DARK, 0.03, 0.24, [side * (EDGE + 0.31), 0.08, -z - 0.3], undefined, 0.03, 6); }
    for (let z = 1.5; z < PATCH; z += 6.75) s.rod('timber', OLD, 0.045, 0.95, [side * (EDGE + 0.42), 0.47, -z], undefined, 0.045, 8).rod('paint', RED, 0.048, 0.16, [side * (EDGE + 0.42), 0.86, -z], undefined, 0.048, 8).rod('paint', CREAM, 0.048, 0.12, [side * (EDGE + 0.42), 0.72, -z], undefined, 0.048, 8);
    // A wire fence. It is further out on the left, where the tank parks.
    const x = side < 0 ? -8.7 : 6.6;
    for (let z = 0; z < PATCH; z += 4.5) {
      s.rod('paint', '#8f9693', 0.035, 2.1, [x, 1.02, -z], undefined, 0.035, 8);
      const g = new PlaneGeometry(4.5, 1.75), uv = g.getAttribute('uv') as BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4.5, uv.getY(i) * 1.75);
      s.add('fence', g, '#c9cecb', [x, 1.0, -z - 2.25], [0, -side * FLAT, 0]);
    }
    s.rod('paint', '#8f9693', 0.02, PATCH, [x, 1.9, -PATCH / 2], [FLAT, 0, 0], 0.02, 6);
    // Grass, thickest by the edge and the fence
    for (let i = 0; i < 330; i++) { const out = i % 3 === 0 ? 0.36 + r() * 0.4 : i % 3 === 1 ? Math.abs(x) - EDGE + (r() - 0.5) * 0.9 : 0.5 + r() * 9, h = 0.2 + r() * 0.38, v = 0.75 + r() * 0.3; s.add('grass', tuft(h * 1.5, h), `rgb(${Math.round(235 * v)},${Math.round(238 * v)},${Math.round(205 * v)})`, [side * (EDGE + out), 0, -r() * PATCH], [0, r() * 6, 0]); }
  }
  for (let i = 0; i < 26; i++) { const side = r() > 0.5 ? 1 : -1, z = 0.07 + r() * 0.12; s.add('plain', bend(new SphereGeometry(1, 9, 7), (a, b, c) => { const l = 1 + 0.25 * lump(a * 2 + i, b * 2, c * 2); return [a * l, b * l * 0.7, c * l]; }), ['#8f887c', '#a29a8c', '#7c766c'][i % 3]!, [side * (EDGE + 0.5 + r() * 3), z * 0.3, -r() * PATCH], [0, r() * 6, 0], [z, z, z]); }
  return s.group((m) => m !== 'grass' && m !== 'fence');
}
export const camp = (): Group[] => LAYOUT.map((_, n) => patch(n));
