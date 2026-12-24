import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial, SphereGeometry, TorusGeometry,
} from 'three';
import { CAMP } from './config';
import type { Kind } from './course';

const T = CAMP.things, W = CAMP.runner.laneM;
const COLOURS = { olive: '#6b7a3a', dark: '#46522a', sand: '#d8b878', sandDark: '#b8955a', wood: '#a9713f', woodDark: '#7d4f2b', steel: '#7f8a94', black: '#26282c', red: '#e2483d', cream: '#fff3dc', yellow: '#ffc93c', water: '#5b8fa8', mud: '#6d4c33', skin: '#e8b088', boot: '#3a2a20', canvas: '#8a8f55', leaf: '#5f8f45', foam: '#ff8fc0', blue: '#4aa3df' };
type Colour = keyof typeof COLOURS;
type V3 = readonly [number, number, number];
const material = new MeshLambertMaterial({ vertexColors: true });

/** Puts lots of simple shapes into one, so that each thing is only drawn once. x is right, y is up and z is towards the camera. */
class Shape {
  private readonly at: number[] = []; private readonly normal: number[] = []; private readonly colour: number[] = [];
  add(g: BufferGeometry, colour: Colour, [x, y, z]: V3, [rx, ry, rz]: V3 = [0, 0, 0]): this {
    const flat = g.index ? g.toNonIndexed() : g, c = new Color(COLOURS[colour]);
    flat.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    this.at.push(...(flat.getAttribute('position').array as Float32Array));
    this.normal.push(...(flat.getAttribute('normal').array as Float32Array));
    for (let i = flat.getAttribute('position').count; i > 0; i--) this.colour.push(c.r, c.g, c.b);
    return this;
  }
  box(colour: Colour, w: number, h: number, d: number, at: V3, turn?: V3): this { return this.add(new BoxGeometry(w, h, d), colour, at, turn); }
  /** Along y, unless it is turned. */
  rod(colour: Colour, r: number, long: number, at: V3, turn?: V3, top = r, sides = 12): this { return this.add(new CylinderGeometry(top, r, long, sides), colour, at, turn); }
  ball(colour: Colour, r: number, at: V3, squash = 1): this { return this.add(new SphereGeometry(r, 14, 10).scale(1, squash, 1), colour, at); }
  mesh(): Mesh {
    const g = new BufferGeometry();
    for (const [name, list] of [['position', this.at], ['normal', this.normal], ['color', this.colour]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), 3));
    const m = new Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}
const FLAT = Math.PI / 2;

/** Each thing starts at z = 0 and goes back from there, the way that the runner is going. */
const MAKE: Record<Kind, () => Shape> = {
  sandbags: () => {
    const s = new Shape();
    for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - (row % 2); i++) for (const d of row === 2 ? [0.45] : [0.22, 0.66])
      s.add(new SphereGeometry(0.36, 10, 8).scale(1, 0.42, 0.62), (i + row) % 2 ? 'sand' : 'sandDark', [(i - (2 - (row % 2)) / 2) * 0.64, 0.14 + row * 0.25, -d]);
    return s;
  },
  log: () => {
    const s = new Shape().rod('wood', 0.3, W * 3 + 0.2, [0, 0.45, -0.35], [0, 0, FLAT]);
    for (const x of [-1, 1]) s.rod('sand', 0.24, 0.03, [x * (W * 1.5 + 0.12), 0.45, -0.35], [0, 0, FLAT]).box('woodDark', 0.22, 0.9, 0.5, [x * (W * 1.5 - 0.1), 0.3, -0.35]);
    for (const x of [-W / 2, W / 2]) s.box('woodDark', 0.16, 0.5, 0.3, [x, 0.12, -0.35]);
    for (const x of [-2.2, 0, 2.2]) s.rod('cream', 0.31, 0.24, [x, 0.45, -0.35], [0, 0, FLAT]);
    return s;
  },
  trench: () => {
    const L = T.trench.long, s = new Shape().box('water', W - 0.35, 0.03, L, [0, 0.03, -L / 2]);
    for (const z of [0, -L]) s.box('woodDark', W - 0.1, 0.12, 0.2, [0, 0.05, z]);
    for (const x of [-1, 1]) s.box('mud', 0.2, 0.1, L, [x * (W / 2 - 0.12), 0.04, -L / 2]);
    for (const [x, z] of [[-0.4, -0.8], [0.45, -1.6], [-0.2, -2.2]] as const) s.add(new TorusGeometry(0.2, 0.02, 6, 18).rotateX(FLAT), 'cream', [x, 0.05, z]);
    return s.ball('yellow', 0.13, [0.35, 0.13, -1]).ball('yellow', 0.08, [0.35, 0.28, -0.96]).box('red', 0.06, 0.03, 0.08, [0.35, 0.27, -0.86]);
  },
  wire: () => {
    const L = T.wire.long, s = new Shape();
    for (let z = 0; z <= L; z += L / 3) { for (const x of [-1, 1]) s.box('wood', 0.12, 1.2, 0.12, [x * 0.95, 0.6, -z]); s.box('wood', 2.0, 0.09, 0.09, [0, 1.2, -z]); }
    // A net rather than barbs, because it is for children.
    for (let i = 0; i <= 6; i++) s.box('sand', 0.045, 0.045, L, [-0.95 + i * 0.317, 1.24, -L / 2]);
    for (let i = 0; i <= 13; i++) s.box('sand', 1.9, 0.045, 0.045, [0, 1.25, (-i * L) / 13]);
    return s.box('mud', 1.85, 0.03, L, [0, 0.02, -L / 2]);
  },
  tank: () => {
    // It is parked beside the course, with a foam gun that reaches right across.
    const x = -W * 1.5 - 2.5, s = new Shape().box('olive', 2.6, 0.9, 4.2, [x, 0.95, -0.3]).box('dark', 3.0, 0.7, 4.6, [x, 0.4, -0.3]).box('olive', 1.9, 0.75, 2.1, [x, 1.75, -0.3]);
    for (let i = 0; i < 5; i++) for (const side of [-1, 1]) s.rod('black', 0.32, 0.2, [x + side * 1.45, 0.4, 1.5 - i * 0.9], [0, 0, FLAT]);
    return s.rod('steel', 0.2, W * 3 + 1.9, [-0.25, 1.62, -0.3], [0, 0, FLAT]).rod('foam', 0.32, 0.5, [W * 1.5 + 0.75, 1.62, -0.3], [0, 0, FLAT]).ball('foam', 0.3, [W * 1.5 + 1.05, 1.6, -0.3])
      .box('red', 0.5, 0.34, 0.1, [0, 1.62, -0.06]).box('red', 0.5, 0.34, 0.1, [-W, 1.62, -0.06]).box('red', 0.5, 0.34, 0.1, [W, 1.62, -0.06])
      .rod('yellow', 0.36, 0.06, [x, 1.0, 1.83], [FLAT, 0, 0], 0.36, 24).rod('foam', 0.2, 0.08, [x, 1.0, 1.84], [FLAT, 0, 0], 0.2, 24);
  },
  wall: () => {
    const s = new Shape();
    for (let i = 0; i < 6; i++) s.box(i % 2 ? 'wood' : 'woodDark', W - 0.25, 0.42, 0.22, [0, 0.21 + i * 0.44, -0.2]);
    for (const x of [-1, 1]) s.box('woodDark', 0.18, 2.8, 0.34, [x * (W / 2 - 0.2), 1.4, -0.25]).box('woodDark', 0.12, 2.6, 0.12, [x * 0.8, 1.1, -0.95], [0.55, 0, 0]);
    return s.box('yellow', W - 0.7, 0.3, 0.03, [0, 1.5, -0.07]).box('black', 0.2, 0.31, 0.04, [-0.45, 1.5, -0.07]).box('black', 0.2, 0.31, 0.04, [0, 1.5, -0.07]).box('black', 0.2, 0.31, 0.04, [0.45, 1.5, -0.07]);
  },
  lorry: () => {
    const L = T.lorry.long, s = new Shape().box('dark', 1.7, 0.3, L, [0, 0.7, -L / 2]).box('canvas', 1.8, 1.35, L * 0.68, [0, 1.5, -L * 0.34]).box('olive', 1.7, 1.2, L * 0.28, [0, 1.35, -L * 0.85]);
    for (const x of [-1, 1]) for (const z of [0.5, 2.4]) s.rod('black', 0.4, 0.28, [x * 0.78, 0.4, -z], [0, 0, FLAT]);
    for (const z of [0.05, 1, 2]) s.box('dark', 1.86, 1.4, 0.07, [0, 1.5, -z]);
    return s.box('woodDark', 1.7, 0.5, 0.06, [0, 1.05, 0.02]).box('red', 0.2, 0.14, 0.05, [-0.7, 0.72, 0.03]).box('red', 0.2, 0.14, 0.05, [0.7, 0.72, 0.03]);
  },
  drum: () => {
    const s = new Shape().rod('red', 0.42, 1.5, [0, 0, 0], [0, 0, FLAT], 0.42, 18);
    for (const x of [-0.74, -0.25, 0.25, 0.74]) s.rod('cream', 0.45, 0.07, [x, 0, 0], [0, 0, FLAT], 0.45, 18);
    return s.box('yellow', 1.4, 0.1, 0.87, [0, 0, 0]);
  },
  bag: () => {
    // Hangs from a frame that is drawn with it, from y = 0 at the top.
    return new Shape().rod('sand', 0.05, 2.6, [0, -1.3, 0]).rod('blue', 0.42, 1.5, [0, -3.1, 0], [0, 0, 0], 0.36, 16).rod('cream', 0.44, 0.12, [0, -2.8, 0], [0, 0, 0], 0.43, 16).rod('cream', 0.45, 0.12, [0, -3.4, 0], [0, 0, 0], 0.44, 16);
  },
  mat: () => {
    const L = T.mat.long, s = new Shape().box('blue', W - 0.5, 0.3, L, [0, 0.15, -L / 2]).box('yellow', W - 0.8, 0.04, L - 0.3, [0, 0.31, -L / 2]);
    for (const x of [-0.38, 0.38]) s.box('red', 0.62, 0.05, 0.18, [x * 0.7, 0.33, -L / 2], [0, x > 0 ? -0.7 : 0.7, 0]);
    return s;
  },
};

const made = new Map<string, Mesh>();
/** Makes each shape once, and copies share it. */
function copy(name: string, make: () => Shape): Mesh {
  let m = made.get(name);
  if (!m) made.set(name, (m = make().mesh()));
  const c = new Mesh(m.geometry, m.material);
  c.castShadow = c.receiveShadow = true;
  return c;
}
export const thingMesh = (kind: Kind): Mesh => copy(kind, MAKE[kind]);
export const BAG_TOP = 4.4;
export const gantry = (): Mesh => copy('gantry', () => {
  const s = new Shape().box('woodDark', W * 3 + 1.6, 0.22, 0.22, [0, BAG_TOP + 0.1, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.box('wood', 0.18, BAG_TOP + 0.4, 0.18, [x * (W * 1.5 + 0.7), BAG_TOP / 2, z * 0.5], [z * 0.2, 0, 0]);
  return s;
});
export const tagMesh = (): Mesh => copy('tag', () => new Shape().add(new CylinderGeometry(0.27, 0.27, 0.07, 20).rotateX(FLAT), 'yellow', [0, 0, 0]).add(new CylinderGeometry(0.18, 0.18, 0.09, 5).rotateX(FLAT), 'cream', [0, 0, 0]));
export const flagMesh = (): Mesh => copy('flag', () => {
  const s = new Shape();
  for (const x of [-1, 1]) s.rod('cream', 0.09, 5, [x * (W * 1.5 + 0.5), 2.5, 0]);
  for (let i = 0; i < 10; i++) for (const row of [0, 1]) s.box((i + row) % 2 ? 'cream' : 'red', 0.76, 0.45, 0.06, [(i - 4.5) * 0.76, 4.75 - row * 0.45, 0]);
  return s;
});

/** What stands beside the course. */
export const SCENERY = ['tent', 'pine', 'tower', 'pine', 'crates', 'hut', 'pine', 'pole'] as const;
const BESIDE: Record<(typeof SCENERY)[number], () => Shape> = {
  tent: () => new Shape().add(new CylinderGeometry(2.3, 2.3, 5, 3).rotateX(FLAT).rotateZ(Math.PI), 'canvas', [0, 1.05, 0]).box('dark', 0.9, 1.7, 0.05, [0, 0.85, 2.52]).rod('woodDark', 0.07, 3.6, [0, 1.8, 2.5]),
  pine: () => new Shape().rod('woodDark', 0.22, 1.6, [0, 0.8, 0]).add(new ConeGeometry(1.7, 2.6, 9), 'dark', [0, 2.4, 0]).add(new ConeGeometry(1.35, 2.3, 9), 'leaf', [0, 3.7, 0]).add(new ConeGeometry(0.95, 1.9, 9), 'leaf', [0, 5, 0]),
  tower: () => {
    const s = new Shape().box('wood', 2.6, 0.2, 2.6, [0, 5, 0]).add(new ConeGeometry(2.3, 1.2, 4).rotateY(Math.PI / 4), 'olive', [0, 7.6, 0]);
    for (const x of [-1, 1]) { for (const z of [-1, 1]) s.box('woodDark', 0.2, 7.2, 0.2, [x * 1.1, 3.6, z * 1.1]); s.box('wood', 2.5, 0.7, 0.08, [0, 5.5, x * 1.2]).box('wood', 0.08, 0.7, 2.5, [x * 1.2, 5.5, 0]).box('wood', 0.12, 4.9, 0.12, [0, 2.6, x * 1.1], [0, 0, x * 0.42]); }
    return s;
  },
  crates: () => new Shape().box('wood', 1.3, 1.2, 1.3, [0, 0.6, 0]).box('woodDark', 1.2, 1.1, 1.2, [1.4, 0.55, 0.3], [0, 0.3, 0]).box('olive', 1.1, 0.8, 1.1, [0.5, 1.6, 0.1], [0, 0.5, 0]).box('cream', 0.5, 0.3, 0.02, [0, 0.7, 0.66]).rod('red', 0.4, 1.1, [-1.2, 0.55, 0.4]).rod('steel', 0.4, 1.1, [-1.3, 0.55, -0.6]),
  hut: () => new Shape().box('sand', 4, 2.4, 6, [0, 1.2, 0]).add(new CylinderGeometry(2.25, 2.25, 6.3, 20, 1, false, 0, Math.PI).rotateX(FLAT).rotateZ(FLAT), 'steel', [0, 2.2, 0]).box('woodDark', 1.1, 1.9, 0.06, [0, 0.95, 3.02]).box('blue', 0.8, 0.7, 0.06, [-1.3, 1.5, 3.02]).box('blue', 0.8, 0.7, 0.06, [1.3, 1.5, 3.02]),
  pole: () => new Shape().rod('cream', 0.08, 7, [0, 3.5, 0]).box('blue', 1.9, 1.1, 0.05, [1, 6.3, 0]).add(new IcosahedronGeometry(0.32), 'yellow', [1, 6.3, 0.03]).ball('yellow', 0.16, [0, 7.05, 0]),
};
export const sceneryMesh = (name: (typeof SCENERY)[number]): Mesh => copy(`beside-${name}`, BESIDE[name]);

/** The recruit, facing away from the camera, in parts that move. */
export interface Recruit { all: Group; body: Group; arms: [Group, Group]; legs: [Group, Group]; shins: [Group, Group]; head: Group }
export function makeRecruit(): Recruit {
  const all = new Group(), body = new Group(), head = new Group();
  const joint = (parent: Group, [x, y, z]: V3, shape: Shape): Group => { const g = new Group(); g.position.set(x, y, z); g.add(shape.mesh()); parent.add(g); return g; };
  all.add(body);
  body.position.y = 0.82; // the hips
  body.add(new Shape().box('dark', 0.5, 0.22, 0.32, [0, 0.02, 0]).box('olive', 0.6, 0.6, 0.36, [0, 0.42, 0]).box('boot', 0.62, 0.09, 0.38, [0, 0.13, 0])
    .box('canvas', 0.48, 0.5, 0.24, [0, 0.45, 0.29]).rod('sand', 0.11, 0.56, [0, 0.76, 0.28], [0, 0, FLAT]).box('red', 0.12, 0.12, 0.02, [0, 0.45, 0.42]).mesh());
  head.position.set(0, 0.76, 0);
  head.add(new Shape().rod('skin', 0.1, 0.14, [0, 0.02, 0]).ball('skin', 0.23, [0, 0.24, -0.01]).ball('dark', 0.3, [0, 0.33, 0], 0.78).rod('dark', 0.34, 0.05, [0, 0.27, 0]).ball('olive', 0.1, [0.2, 0.42, 0.1]).ball('olive', 0.12, [-0.12, 0.47, 0.12]).mesh());
  body.add(head);
  const arm = () => new Shape().box('olive', 0.17, 0.36, 0.19, [0, -0.16, 0]).box('olive', 0.15, 0.17, 0.3, [0, -0.32, -0.12]).ball('skin', 0.1, [0, -0.3, -0.32]);
  const arms: Recruit['arms'] = [joint(body, [-0.4, 0.66, 0], arm()), joint(body, [0.4, 0.66, 0], arm())];
  const legs = [-1, 1].map((s) => joint(body, [s * 0.15, 0, 0], new Shape().box('dark', 0.22, 0.44, 0.25, [0, -0.2, 0]))) as Recruit['legs'];
  const shins = legs.map((l) => joint(l, [0, -0.4, 0], new Shape().box('dark', 0.19, 0.26, 0.21, [0, -0.1, 0]).box('boot', 0.21, 0.2, 0.24, [0, -0.28, 0]).box('boot', 0.21, 0.1, 0.38, [0, -0.36, -0.06]))) as Recruit['shins'];
  return { all, body, arms, legs, shins, head };
}
