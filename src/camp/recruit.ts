import { Bone, BufferAttribute, BufferGeometry, CapsuleGeometry, Group, Skeleton, SkinnedMesh, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { bend, FLAT, lump, Shape, type V3 } from './shape';
import { stuff, type Stuff } from './surfaces';

/** The recruit is 1.8 m tall, standing up straight with arms by their sides, and faces -z. */
const HIP = 0.95, KNEE = 0.51, ANKLE = 0.1, WAIST = 1.06, CHEST = 1.26, NECK = 1.5, SHOULDER = 1.43, ELBOW = 1.16, WRIST = 0.93, LEG = 0.105, ARM = 0.225;
const BONES = ['hips', 'waist', 'chest', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR'] as const;
type Name = (typeof BONES)[number];
const WHERE: Record<Name, [Name | null, number, number, number]> = {
  hips: [null, 0, HIP, 0], waist: ['hips', 0, WAIST, 0], chest: ['waist', 0, CHEST, 0], head: ['chest', 0, NECK, 0],
  armL: ['chest', -ARM + 0.02, SHOULDER, 0], armR: ['chest', ARM - 0.02, SHOULDER, 0], foreL: ['armL', -ARM, ELBOW, 0], foreR: ['armR', ARM, ELBOW, 0],
  legL: ['hips', -LEG, HIP - 0.03, 0], legR: ['hips', LEG, HIP - 0.03, 0], shinL: ['legL', -LEG, KNEE, 0], shinR: ['legR', LEG, KNEE, 0], footL: ['shinL', -LEG, ANKLE, 0.02], footR: ['shinR', LEG, ANKLE, 0.02],
};
const nth = (n: Name) => BONES.indexOf(n);

/** Height, how far across and how far forwards its middle is, then half its width and half its depth. */
type Ring = readonly [y: number, x: number, z: number, wide: number, deep: number];
/** Bones from the top down, with the height where one hands over to the next and how gradually. */
type Joint = readonly [bone: Name, below: number, over: number];

/** A smooth sleeve through these rings, which bends at the joints. `square` makes it less round, and `fold` is how creased it is. */
function sleeve(rings: readonly Ring[], first: Name, joints: readonly Joint[], { rows = 40, sides = 20, square = 2, fold = 0, hem = 0 } = {}): BufferGeometry {
  const at: number[] = [], uv: number[] = [], bones: number[] = [], weights: number[] = [], shade: number[] = [], faces: number[] = [];
  const top = rings[0]![0], low = rings.at(-1)![0], round = rings.reduce((m, r) => Math.max(m, r[3] + r[4]), 0) * Math.PI;
  const value = (y: number, k: 1 | 2 | 3 | 4) => {
    const i = Math.max(1, rings.findIndex((r) => r[0] <= y + 1e-6)), a = rings[i - 1]!, b = rings[i]!, p = rings[Math.max(0, i - 2)]!, q = rings[Math.min(rings.length - 1, i + 1)]!, t = (a[0] - y) / (a[0] - b[0]);
    const m0 = ((b[k] - p[k]) / (p[0] - b[0] || 1)) * (a[0] - b[0]), m1 = ((q[k] - a[k]) / (a[0] - q[0] || 1)) * (a[0] - b[0]), t2 = t * t, t3 = t2 * t;
    return a[k] * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + b[k] * (3 * t2 - 2 * t3) + m1 * (t3 - t2);
  };
  for (let j = 0; j <= rows; j++) {
    const y = top + ((low - top) * j) / rows, x = value(y, 1), z = value(y, 2), w = value(y, 3), d = value(y, 4);
    // Creases gather above and below each joint, and at the hem.
    const near = joints.reduce((m, [, b]) => Math.max(m, Math.exp(-(((y - b) / 0.1) ** 2))), hem ? Math.exp(-(((y - hem) / 0.09) ** 2)) : 0);
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square);
      const crease = Math.sin(y * 95 + Math.sin(a + x * 9) * 2.6 + Math.sin(a * 2) * 1.1) * near + lump(c * 2 + x * 30, y * 13, s * 2) * 0.8, out = 1 + fold * crease;
      at.push(x + c * w * k * out, y + fold * 0.03 * near * s, z + s * d * k * out);
      uv.push((i / sides) * round, y);
      shade.push(...Array<number>(3).fill(1 - Math.max(0, -crease) * fold * 3.2));
      let bone = nth(first), next = bone, t = 0;
      for (const [b, below, over] of joints) {
        const f = Math.min(1, Math.max(0, (below + over - y) / (over * 2)));
        if (f >= 1) bone = next = nth(b); else if (f > 0) { next = nth(b); t = f * f * (3 - 2 * f); break; }
      }
      bones.push(bone, next, 0, 0); weights.push(1 - t, t, 0, 0);
    }
  }
  const n = sides + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const a = j * n + i; faces.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new BufferGeometry();
  for (const [name, list, size] of [['position', at, 3], ['uv', uv, 2], ['skinWeight', weights, 4], ['color', shade, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(bones), 4));
  g.setIndex(faces);
  g.computeVertexNormals();
  // The two edges of the join face the same way, so that it doesn't show.
  const normal = g.getAttribute('normal') as BufferAttribute, v = new Vector3(), w = new Vector3();
  for (let j = 0; j <= rows; j++) { v.fromBufferAttribute(normal, j * n).add(w.fromBufferAttribute(normal, j * n + sides)).normalize(); normal.setXYZ(j * n, v.x, v.y, v.z); normal.setXYZ(j * n + sides, v.x, v.y, v.z); }
  return g;
}

const SKIN = '#c98d68', STRAP = '#6f6a48', PACK = '#6c6e48', LEATHER = '#3b2a1e', SOLE = '#1b1917', GLOVE = '#4c4633', METAL = '#8d9088';

function body(): Shape {
  const s = new Shape();
  const hang = (b: Name) => { s.bone = nth(b); return s; }, skin = (kind: Stuff, g: BufferGeometry, tint: string) => { s.bone = -1; s.add(kind, g, tint); };

  // ---- the uniform ----
  skin('camo', sleeve([[1.535, 0, 0.012, 0.062, 0.064], [1.5, 0, 0.012, 0.085, 0.08], [1.465, 0, 0.012, 0.15, 0.1], [1.42, 0, 0.012, 0.19, 0.118], [1.3, 0, 0.008, 0.188, 0.128], [1.16, 0, 0, 0.168, 0.12], [1.06, 0, 0, 0.165, 0.12], [0.96, 0, 0.006, 0.178, 0.132], [0.87, 0, 0.012, 0.185, 0.14], [0.84, 0, 0.012, 0.18, 0.136]],
    'chest', [['waist', CHEST - 0.06, 0.07], ['hips', WAIST, 0.06]], { rows: 44, sides: 32, square: 2.3, fold: 0.03, hem: 0.88 }), '#ffffff');
  for (const [k, side] of [['L', -1], ['R', 1]] as const) {
    skin('camo', sleeve([[1.492, side * 0.165, 0.008, 0.012, 0.012], [1.485, side * 0.175, 0.008, 0.045, 0.045], [1.46, side * 0.195, 0.008, 0.067, 0.07], [1.4, side * 0.215, 0.006, 0.07, 0.076], [1.29, side * ARM, 0, 0.061, 0.067], [ELBOW, side * ARM, 0, 0.055, 0.06], [1.06, side * ARM, 0, 0.052, 0.056], [0.97, side * ARM, 0, 0.046, 0.05], [0.945, side * ARM, 0, 0.036, 0.04]],
      `arm${k}`, [[`fore${k}`, ELBOW, 0.05]], { rows: 34, sides: 18, fold: 0.06, hem: 0.98 }), '#ffffff');
    skin('camo', sleeve([[0.99, side * 0.085, 0.006, 0.09, 0.115], [0.9, side * 0.094, 0.01, 0.102, 0.132], [0.78, side * LEG, 0.006, 0.098, 0.118], [0.64, side * LEG, 0, 0.085, 0.098], [KNEE, side * LEG, 0, 0.077, 0.087], [0.4, side * LEG, 0.012, 0.079, 0.09], [0.3, side * LEG, 0.012, 0.079, 0.086], [0.235, side * LEG, 0.01, 0.076, 0.08], [0.205, side * LEG, 0.008, 0.05, 0.055]],
      `leg${k}`, [[`shin${k}`, KNEE, 0.07]], { rows: 46, sides: 20, fold: 0.06, hem: 0.27 }), '#e9e6da');
    // A pocket on the thigh
    hang(`leg${k}`).box('camo', '#d8d5c4', 0.035, 0.17, 0.13, [side * (LEG + 0.095), 0.7, 0.01], [0, 0, side * 0.05], 0.014).box('camo', '#c4c1b0', 0.042, 0.05, 0.138, [side * (LEG + 0.1), 0.775, 0.01], [0, 0, side * 0.05], 0.012);

    // ---- pads, boots and gloves ----
    hang(`shin${k}`).add('plain', bend(new SphereGeometry(1, 14, 10), (x, y, z) => [x * 0.066, y * 0.085, Math.min(z, 0.3) * 0.05]), '#2f3126', [side * LEG, KNEE - 0.005, -0.062]);
    s.add('kit', new TorusGeometry(1, 0.05, 6, 22).rotateX(FLAT), '#33352a', [side * LEG, KNEE - 0.085, 0.008], [0, 0, 0], [0.079, 0.26, 0.089]);
    s.rod('plain', LEATHER, 0.053, 0.17, [side * LEG, 0.16, 0.012], [0.03, 0, 0], 0.062, 16).add('plain', new TorusGeometry(0.06, 0.012, 6, 16).rotateX(FLAT), LEATHER, [side * LEG, 0.24, 0.01]);
    hang(`foot${k}`).add('plain', bend(new SphereGeometry(1, 18, 14), (x, y, z) => [x * (0.05 - z * 0.004), Math.max(y, -0.62) * (0.058 + Math.max(0, z) * 0.02), z * 0.14]), LEATHER, [side * LEG, 0.07, -0.035])
      .box('plain', SOLE, 0.1, 0.03, 0.17, [side * LEG, 0.018, -0.09], undefined, 0.015).box('plain', SOLE, 0.084, 0.042, 0.095, [side * LEG, 0.022, 0.055], undefined, 0.012).box('plain', SOLE, 0.088, 0.016, 0.28, [side * LEG, 0.038, -0.03], undefined, 0.008);
    for (let i = 0; i < 6; i++) s.box('plain', '#0f0e0d', 0.104, 0.012, 0.012, [side * LEG, 0.004, -0.155 + i * 0.025], undefined, 0);
    for (let i = 0; i < 4; i++) s.box('plain', '#8a7a58', 0.05, 0.006, 0.008, [side * LEG, 0.118 - i * 0.011, -0.045 - i * 0.024], [0.45, i % 2 ? 0.3 : -0.3, 0], 0);
    hang(`fore${k}`).rod('plain', GLOVE, 0.035, 0.05, [side * ARM, WRIST - 0.0, 0], undefined, 0.04, 14).box('plain', GLOVE, 0.052, 0.085, 0.088, [side * ARM, 0.868, -0.004], undefined, 0.022);
    for (let i = 0; i < 4; i++) s.add('plain', new CapsuleGeometry(0.0125, 0.04, 4, 8), '#5a5440', [side * (ARM - 0.012), 0.828, -0.036 + i * 0.024], [0, 0, side * -0.9]);
    s.add('plain', new CapsuleGeometry(0.0135, 0.036, 4, 8), '#5a5440', [side * (ARM - 0.028), 0.866, -0.047], [0.5, 0, side * 0.4]);
    // A badge on each arm
    hang(`arm${k}`).box('kit', '#c79a2e', 0.012, 0.05, 0.05, [side * (ARM + 0.057), 1.36, 0.002], [0.78, 0, side * -0.05], 0.004);
  }

  // ---- what they carry ----
  skin('kit', sleeve([[1.425, 0, 0.012, 0.15, 0.115], [1.4, 0, 0.012, 0.172, 0.14], [1.3, 0, 0.01, 0.198, 0.15], [1.17, 0, 0.004, 0.187, 0.142], [1.1, 0, 0.002, 0.182, 0.138], [1.09, 0, 0.002, 0.16, 0.115]], 'chest', [['waist', CHEST - 0.06, 0.07]], { rows: 20, sides: 28, square: 2.6, fold: 0.012 }), '#77774f');
  skin('kit', sleeve([[1.045, 0, 0.002, 0.16, 0.115], [1.04, 0, 0.002, 0.18, 0.137], [0.995, 0, 0.004, 0.186, 0.142], [0.99, 0, 0.004, 0.165, 0.12]], 'hips', [], { rows: 5, sides: 28, square: 2.3 }), '#4b4a33');
  hang('hips').box('plain', METAL, 0.05, 0.036, 0.012, [0, 1.017, -0.142], undefined, 0.004);
  for (const [x, z, a] of [[-0.185, 0.03, FLAT], [0.185, 0.03, FLAT], [-0.12, -0.12, 0.4], [0.12, -0.12, -0.4]] as const) s.box('kit', PACK, 0.085, 0.11, 0.05, [x, 0.985, z], [0, a, 0], 0.014).box('kit', STRAP, 0.09, 0.04, 0.056, [x, 1.03, z], [0, a, 0], 0.01);
  s.add('plain', new CapsuleGeometry(0.043, 0.075, 5, 14), '#565a3c', [0.13, 0.975, 0.135]).rod('plain', '#2a2b22', 0.02, 0.025, [0.13, 1.065, 0.135]); // a water bottle
  hang('chest');
  for (const x of [-0.085, 0, 0.085]) s.box('kit', PACK, 0.075, 0.13, 0.04, [x, 1.19, -0.155], undefined, 0.012).box('kit', STRAP, 0.08, 0.045, 0.046, [x, 1.24, -0.155], undefined, 0.01);
  // The pack: a big bag with a lid, a pocket on each side and one on the back, and a mat rolled up on top
  const packed = (w: number, h: number, d: number, puff: number) => bend(new SphereGeometry(1, 28, 22), (x, y, z) => {
    const k = (Math.abs(x) ** 5 + Math.abs(y) ** 5 + Math.abs(z) ** 5) ** (-1 / 5), l = 1 + puff * lump(x * 3 + w * 40, y * 4, z * 3);
    return [x * k * w * 0.5 * l * (1 - Math.max(0, y * k) * 0.08), y * k * h * 0.5, z * k * d * 0.5 * l];
  });
  const bag = (tint: string, w: number, h: number, d: number, at: V3, turn?: V3, puff = 0.05) => { const g = packed(w, h, d, puff), uv = g.getAttribute('uv') as BufferAttribute, p = g.getAttribute('position') as BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + p.getZ(i) * 0.9, p.getY(i)); s.add('kit', g, tint, at, turn); };
  bag(PACK, 0.33, 0.42, 0.19, [0, 1.25, 0.245]);
  bag('#5f6140', 0.35, 0.12, 0.215, [0, 1.445, 0.245], [0.08, 0, 0]);
  bag('#626443', 0.22, 0.2, 0.09, [0, 1.17, 0.352]);
  bag('#565839', 0.23, 0.06, 0.1, [0, 1.265, 0.354]);
  for (const side of [-1, 1]) { bag('#626443', 0.09, 0.24, 0.13, [side * 0.195, 1.2, 0.24]); bag('#565839', 0.1, 0.05, 0.14, [side * 0.197, 1.32, 0.24]); }
  s.rod('camo', '#d9d6c4', 0.066, 0.42, [0, 1.555, 0.235], [0, 0, FLAT], 0.066, 20);
  for (const side of [-1, 1]) {
    s.add('kit', new TorusGeometry(0.069, 0.008, 6, 20).rotateY(FLAT), '#33342a', [side * 0.13, 1.555, 0.235], undefined, [2, 1, 1]);
    for (let i = 1; i < 4; i++) s.add('camo', new TorusGeometry(i * 0.017, 0.006, 5, 18).rotateY(FLAT), '#8f8c78', [side * 0.21, 1.555, 0.235]);
    // Straps down the back, with buckles, and over the shoulders
    s.box('kit', '#3b3c2c', 0.024, 0.2, 0.01, [side * 0.075, 1.375, 0.35], [0.14, 0, 0], 0.003).box('plain', METAL, 0.034, 0.024, 0.014, [side * 0.075, 1.29, 0.405], undefined, 0.003);
    s.pipe('kit', STRAP, 0.017, [[side * 0.11, 1.4, 0.16], [side * 0.112, 1.478, 0.07], [side * 0.114, 1.468, -0.04], [side * 0.12, 1.39, -0.13], [side * 0.14, 1.28, -0.14], [side * 0.185, 1.17, -0.062], [side * 0.194, 1.13, 0.07]], 8, 28);
  }
  s.box('kit', '#b8322a', 0.075, 0.075, 0.008, [0, 1.17, 0.402], undefined, 0.003).box('kit', '#ece3cb', 0.045, 0.045, 0.01, [0, 1.17, 0.404], [0, 0, FLAT / 2], 0.003);
  s.rod('plain', '#5e6244', 0.05, 0.12, [-0.215, 1.09, 0.3], [0, 0, 0.12], 0.05, 16).rod('plain', '#7c8060', 0.052, 0.012, [-0.207, 1.15, 0.3], [0, 0, 0.12], 0.052, 16); // a mess tin

  // ---- the head ----
  hang('head').rod('plain', SKIN, 0.054, 0.12, [0, 1.545, 0.012], [-0.12, 0, 0], 0.052, 16);
  s.add('plain', bend(new SphereGeometry(1, 28, 22), (x, y, z) => { const jaw = Math.max(0, -y); return [x * 0.077 * (1 - jaw * 0.24), y * 0.122, z * 0.1 * (1 - jaw * 0.2) - jaw * 0.014 + (z > 0 ? -jaw * 0.02 : 0)]; }), SKIN, [0, 1.665, -0.006]);
  s.add('plain', bend(new SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, 2.05), (x, y, z) => [x * 0.081, y * 0.118, z * 0.1 + 0.006]), '#3a281c', [0, 1.673, 0.002]);
  s.add('plain', new SphereGeometry(1, 10, 8), SKIN, [0, 1.655, -0.108], [0.3, 0, 0], [0.013, 0.024, 0.018]).pipe('plain', '#7d4034', 0.0042, [[-0.029, 1.61, -0.082], [-0.014, 1.601, -0.0935], [0, 1.599, -0.097], [0.014, 1.601, -0.0935], [0.029, 1.61, -0.082]], 6, 12);
  for (const side of [-1, 1]) s.add('plain', new SphereGeometry(1, 10, 8), SKIN, [side * 0.079, 1.655, 0.006], [0, side * 0.3, 0], [0.011, 0.033, 0.021]).add('plain', new SphereGeometry(0.0125, 14, 10), '#e4ddd2', [side * 0.031, 1.68, -0.087], undefined, [1.15, 0.8, 1]).add('plain', new SphereGeometry(0.0068, 12, 8), '#3a2616', [side * 0.0305, 1.6795, -0.0945], undefined, [1, 1, 0.8])
    .add('plain', new SphereGeometry(0.0142, 14, 8, 0, Math.PI * 2, 0, 1.25), '#b87d5b', [side * 0.031, 1.6795, -0.087], [-0.25, 0, 0], [1.15, 0.85, 1]).box('plain', '#3a281c', 0.032, 0.007, 0.01, [side * 0.031, 1.701, -0.101], [0, 0, side * -0.12], 0.002);
  // The helmet comes down lower at the back and over the ears.
  const shell = (grow: number) => bend(new SphereGeometry(1, 36, 20, 0, Math.PI * 2, 0, 1.72), (x, y, z) => {
    const low = Math.max(0, 0.35 - y), front = Math.max(0, -z), side = Math.abs(x) * low;
    return [x * (0.122 + grow) * (1 + low * 0.09), y * (0.135 + grow) - low * (0.05 - front * 0.085) - side * 0.05, z * (0.143 + grow) * (1 + low * 0.1)];
  });
  s.add('camo', shell(0.004), '#f2efe0', [0, 1.708, 0.004]).add('plain', shell(-0.004), '#1d1d18', [0, 1.707, 0.004]);
  s.add('kit', new TorusGeometry(1, 0.055, 6, 36).rotateX(FLAT), '#4a4b34', [0, 1.728, 0.004], undefined, [0.126, 0.2, 0.147]);
  for (const side of [-1, 1]) s.box('kit', '#d8c84a', 0.022, 0.013, 0.006, [side * 0.032, 1.728, 0.158], undefined, 0.002).pipe('kit', '#4a4b34', 0.0065, [[side * 0.108, 1.68, -0.01], [side * 0.09, 1.61, -0.03], [side * 0.045, 1.553, -0.062], [0, 1.543, -0.07]], 6, 14);
  // Dust goggles pushed up on the front
  s.box('plain', '#23251f', 0.13, 0.05, 0.03, [0, 1.76, -0.138], [-0.35, 0, 0], 0.014).box('water', '#6a5a3a', 0.108, 0.032, 0.012, [0, 1.762, -0.152], [-0.35, 0, 0], 0.01);
  return s;
}

export interface Recruit { all: Group; bones: Record<Name, Bone> }
export const HIPS = HIP;
export function makeRecruit(): Recruit {
  const all = new Group(), bones = {} as Record<Name, Bone>;
  for (const n of BONES) {
    const [parent, x, y, z] = WHERE[n], b = (bones[n] = new Bone());
    if (!parent) { b.position.set(x, y, z); all.add(b); } else { const [, px, py, pz] = WHERE[parent]; b.position.set(x - px, y - py, z - pz); bones[parent].add(b); }
    b.rotation.order = 'YXZ';
  }
  all.updateMatrixWorld(true);
  const skeleton = new Skeleton(BONES.map((n) => bones[n]));
  for (const [s, g] of body().parts()) {
    if (!g.getAttribute('skinIndex')) continue;
    const m = new SkinnedMesh(g, stuff(s));
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false; // it is never off the screen
    m.bind(skeleton);
    all.add(m);
  }
  return { all, bones };
}
