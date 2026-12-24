import {
  BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Parked } from './city';
import { canvas, texture } from './textures';

/** A coupé, drawn in metres from the ground under its middle. It points to -z. */
const LONG = 2.25, WHEEL = 0.34, FRONT = -1.4, BACK = 1.35;
type Curve = readonly (readonly [number, number])[];
const TOP: Curve = [[-2.25, 0.7], [-2.17, 0.77], [-1.9, 0.82], [-0.85, 0.92], [0.2, 0.95], [1.2, 0.97], [1.95, 0.97], [2.17, 0.94], [2.25, 0.87]];
const WIDE: Curve = [[-2.25, 0.74], [-2.16, 0.82], [-1.85, 0.89], [-1, 0.92], [1, 0.92], [1.85, 0.9], [2.16, 0.84], [2.25, 0.77]];
/** The roof above that. */
const ROOF: Curve = [[-0.78, 0], [-0.4, 0.25], [-0.02, 0.4], [0.3, 0.44], [0.75, 0.42], [1.15, 0.24], [1.62, 0]];

/** Smooth from one point to the next, with no overshoot. */
function along(c: Curve, z: number): number {
  if (z <= c[0]![0]) return c[0]![1];
  for (let i = 1; i < c.length; i++) {
    const [b, y1] = c[i]!, [a, y0] = c[i - 1]!;
    if (z > b) continue;
    const slope = (n: number) => { const p = c[Math.max(0, n - 1)]!, q = c[Math.min(c.length - 1, n + 1)]!, l = c[n]!, s0 = (l[1] - p[1]) / (l[0] - p[0] || 1), s1 = (q[1] - l[1]) / (q[0] - l[0] || 1); return s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1); };
    const d = b - a, t = (z - a) / d, t2 = t * t, t3 = t2 * t;
    return y0 * (2 * t3 - 3 * t2 + 1) + slope(i - 1) * d * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + slope(i) * d * (t3 - t2);
  }
  return c.at(-1)![1];
}

type Section = (z: number) => [number, number][];
/** A skin over a row of outlines. Each one goes from the bottom of the right side to the middle of the top, and the left is the same. */
function skin(zs: readonly number[], section: Section, caps: number, split?: (z: number, row: number) => number): BufferGeometry {
  const at: number[] = [], uv: number[] = [], faces: number[][] = [[], [], []], half = section(zs[0]!).length, ring = half * 2 - 1;
  for (const z of zs) {
    const s = section(z);
    for (let j = 0; j < ring; j++) { const [x, y] = s[j < half ? j : ring - 1 - j]!; at.push(j < half ? -x : x, y, z); uv.push((z + LONG) / (LONG * 2), j / (ring - 1)); }
  }
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < ring - 1; j++) {
    const a = i * ring + j, c = a + ring;
    faces[split ? split((zs[i]! + zs[i + 1]!) / 2, j < half - 1 ? j : ring - 2 - j) : 0]!.push(a, c, a + 1, a + 1, c, c + 1);
  }
  if (caps) for (const [z, back] of [[zs[0]!, false], [zs.at(-1)!, true]] as const) {
    const s = section(z), first = at.length / 3, M = caps;
    for (const [x, y] of s) for (let k = 0; k <= M; k++) { at.push(x * ((k / M) * 2 - 1), y, z); uv.push(0.5, 0.5); }
    for (let j = 0; j < half - 1; j++) for (let k = 0; k < M; k++) {
      const a = first + j * (M + 1) + k, up = a + M + 1;
      if (back) faces[0]!.push(a, a + 1, up, a + 1, up + 1, up); else faces[0]!.push(a, up, a + 1, a + 1, up, up + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(faces.flat());
  let n = 0;
  faces.forEach((f, i) => { if (split && f.length) g.addGroup(n, f.length, i); n += f.length; });
  g.computeVertexNormals();
  return g;
}

const SIDE = 9, CORNER = 4, OVER = 7;
const arch = (z: number, zw: number) => { const d = 0.43 ** 2 - (z - zw) ** 2; return d > 0 ? WHEEL + 0.02 + Math.sqrt(d) : 0; };
const lower: Section = (z) => {
  const top = along(TOP, z), w = along(WIDE, z), base = 0.23 + Math.max(0, Math.abs(z) - 2) * 0.25, sill = Math.min(top - 0.1, Math.max(base, arch(z, FRONT), arch(z, BACK))), shoulder = top - 0.07;
  const flare = 0.03 * (Math.exp(-(((z - FRONT) / 0.4) ** 2)) + Math.exp(-(((z - BACK) / 0.45) ** 2)));
  const out: [number, number][] = [], side = (y: number) => { const q = (y - 0.23) / (shoulder - 0.23); return w * (1 - 0.075 * (1 - q) ** 2 - 0.02 * q * q) + 0.014 * Math.exp(-(((q - 0.68) / 0.09) ** 2)) + flare; };
  for (let i = 0; i <= SIDE; i++) { const y = sill + ((shoulder - sill) * i) / SIDE; out.push([side(y), y]); }
  const edge = side(shoulder), inner = edge - 0.1;
  for (let i = 1; i <= CORNER; i++) { const a = (i / CORNER) * (Math.PI / 2); out.push([inner + 0.1 * Math.cos(a), shoulder + 0.07 * Math.sin(a)]); }
  // A raised middle to the bonnet
  const bulge = 0.03 * Math.exp(-(((z + 1.35) / 0.55) ** 4));
  for (let i = 1; i <= OVER; i++) { const x = inner * (1 - i / OVER); out.push([x, top + 0.03 * (1 - (x / inner) ** 2) + bulge * Math.exp(-((x / 0.38) ** 6))]); }
  return out;
};
const upper: Section = (z) => {
  const base = along(TOP, z), up = along(ROOF, z), w = along(WIDE, z) * 0.93, lean = 0.5 * up, r = Math.min(0.07, up * 0.4), out: [number, number][] = [];
  for (let i = 0; i <= 5; i++) { const y = -0.03 + ((up - r + 0.03) * i) / 5; out.push([w - lean * Math.max(0, y / (up || 1)), base + y]); }
  const edge = out.at(-1)![0], y = out.at(-1)![1], inner = edge - r * 1.2;
  for (let i = 1; i <= 3; i++) { const a = (i / 3) * (Math.PI / 2); out.push([inner + r * 1.2 * Math.cos(a), y + r * Math.sin(a)]); }
  for (let i = 1; i <= 6; i++) { const x = inner * (1 - i / 6); out.push([x, y + r + 0.045 * (up / 0.44) * (1 - (x / inner) ** 2)]); }
  return out;
};
/** 0 is paint, 1 is glass and 2 is black. */
const cabin = (z: number, row: number) => {
  const slope = z < -0.02 || z > 0.8;
  if (row >= 8) return slope && z > -0.72 && z < 1.5 ? 1 : 0;
  if (row >= 5) return 0;
  if (z > 1.02 || z < -0.6) return 0;
  return z > 0.4 && z < 0.48 ? 2 : 1;
};

/** The rows that are enough for a parked car. */
const PLAIN = [0, 3, 6, 9, 11, 13, 16, 20];

type Part = 'body' | 'paint' | 'glass' | 'black' | 'chrome' | 'lampL' | 'lampR' | 'stop' | 'reverse' | 'plate';
const range = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** All of the car except its wheels, with the shapes for each material joined up. */
function shapes(fine: boolean): Map<Part, BufferGeometry> {
  const list = new Map<Part, BufferGeometry[]>();
  const add = (p: Part, g: BufferGeometry, x = 0, y = 0, z = 0) => { list.set(p, [...(list.get(p) ?? []), g.translate(x, y, z)]); };
  // More outlines at the ends, where it curves the most
  add('body', skin(fine ? [...range(-2.25, -1.9, 7), ...range(-1.85, 1.85, 74), ...range(1.9, 2.25, 7)] : [...range(-2.25, -1.9, 2), ...range(-1.82, 1.8, 30), ...range(1.9, 2.25, 2)], fine ? lower : (z) => lower(z).filter((_, i) => PLAIN.includes(i)), fine ? 16 : 2));
  const top = skin(range(-0.78, 1.62, fine ? 48 : 16), upper, 0, cabin);
  for (const { start, count, materialIndex } of top.groups) {
    const g = top.clone();
    g.clearGroups();
    g.setIndex([...top.index!.array.slice(start, start + count)]);
    add((['paint', 'glass', 'black'] as const)[materialIndex!]!, g);
  }
  add('black', new BoxGeometry(1.36, 0.42, 4.1, 6, 1, 14), 0, 0.42, 0); // underneath, and behind the wheels
  const bar = (p: Part, w: number, r: number, x: number, y: number, z: number, deep: number) => add(p, new CapsuleGeometry(r, w - r * 2, fine ? 4 : 2, fine ? 10 : 6, fine ? 14 : 1).rotateZ(Math.PI / 2).scale(1, 1, deep), x, y, z);
  bar('chrome', 1.74, 0.075, 0, 0.42, -2.27, 1.1);
  bar('chrome', 1.76, 0.075, 0, 0.46, 2.27, 1.1);
  add('black', new BoxGeometry(0.86, 0.15, 0.05, 8, 1, 1), 0, 0.6, -2.255);
  if (fine) for (let i = 0; i < 4; i++) add('chrome', new BoxGeometry(0.84, 0.008, 0.02, 8, 1, 1), 0, 0.55 + i * 0.034, -2.285);
  for (const s of [-1, 1]) {
    const x = s * 0.575;
    add(s < 0 ? 'lampL' : 'lampR', new SphereGeometry(0.082, fine ? 18 : 8, fine ? 10 : 4).scale(1, 1, 0.4), x, 0.605, -2.265);
    if (fine) add('chrome', new TorusGeometry(0.087, 0.012, 6, 20), x, 0.605, -2.265);
    add('black', new BoxGeometry(0.56, 0.17, 0.03, 4, 1, 1), s * 0.4, 0.71, 2.25);
    add('stop', new BoxGeometry(0.34, 0.12, 0.03, 4, 1, 1), s * 0.49, 0.71, 2.262);
    add('reverse', new BoxGeometry(0.12, 0.12, 0.03, 2, 1, 1), s * 0.22, 0.71, 2.262);
    add('paint', new SphereGeometry(0.1, fine ? 12 : 6, fine ? 8 : 4).scale(1.05, 0.62, 0.7), s * 0.98, 1.0, -0.42);
    add('black', new BoxGeometry(0.14, 0.03, 0.05), s * 0.9, 0.96, -0.42);
    if (fine) add('chrome', new CylinderGeometry(0.035, 0.035, 0.16, 12, 1, true).rotateX(Math.PI / 2), s * 0.52, 0.27, 2.24);
  }
  add('plate', new BoxGeometry(0.5, 0.115, 0.02), 0, 0.56, 2.265);
  return new Map([...list].map(([p, g]) => [p, mergeGeometries(g.map((one) => { one.clearGroups(); return one; }))!]));
}

function wheelShapes(n = 32): { rubber: BufferGeometry; metal: BufferGeometry; dark: BufferGeometry } {
  const r = WHEEL, half = 0.115, turned = (p: [number, number][], n: number) => new LatheGeometry(p.map(([a, b]) => new Vector2(a, b)), n).rotateZ(Math.PI / 2);
  const rubber = turned([[0.215, -half * 0.8], [0.25, -half], [r - 0.03, -half], [r, -half * 0.7], [r, half * 0.7], [r - 0.03, half], [0.25, half], [0.215, half * 0.8]], n);
  const rim = turned([[0.2, -half * 0.75], [0.222, -half * 0.95], [0.226, -half * 0.8], [0.226, half * 0.8], [0.222, half * 0.95], [0.2, half * 0.75], [0.2, -half * 0.75]], n);
  const spokes = Array.from({ length: 5 }, (_, i) => new BoxGeometry(0.16, 0.19, 0.055).translate(0, 0.115, 0).rotateX((i / 5) * Math.PI * 2));
  return {
    rubber, metal: mergeGeometries([rim, ...spokes, new CylinderGeometry(0.05, 0.05, 0.2, 14).rotateZ(Math.PI / 2)])!,
    dark: new CylinderGeometry(0.2, 0.2, 0.1, 22).rotateZ(Math.PI / 2),
  };
}

/** The gaps between the panels, for wrapping round the body. Scratches get drawn on it as well. */
const SHEET = { w: 1024, h: 512 };
function panels(g: CanvasRenderingContext2D): void {
  const { w, h } = SHEET, X = (z: number) => ((z + LONG) / (LONG * 2)) * w, rows = SIDE + CORNER + OVER, Y = (row: number) => (row / (rows * 2)) * h;
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(18,14,10,.85)'; g.lineWidth = 2;
  const lines = (up: (row: number) => number) => {
    const path = (p: [number, number][]) => { g.beginPath(); p.forEach(([z, r], i) => (i ? g.lineTo(X(z), up(r)) : g.moveTo(X(z), up(r)))); g.stroke(); };
    path([[-0.62, 12.6], [-0.66, 8], [-0.6, 1.2], [0.66, 1.2], [0.72, 6], [0.62, 12.6]]); // a door
    path([[-2.2, 13.4], [-0.86, 13.4]]); path([[1.66, 13.4], [2.2, 13.4]]);
    g.fillStyle = 'rgba(20,18,18,.9)'; g.fillRect(X(-2.25), Math.min(up(0), up(0.7)), w, Math.abs(up(0.7) - up(0))); // the sill
    g.fillStyle = '#2b2927'; g.fillRect(X(0.42), Math.min(up(8.1), up(7.5)), 32, Math.abs(up(8.1) - up(7.5)));
  };
  lines((r) => h - Y(r)); lines((r) => Y(r));
  for (const z of [-0.86, 1.66]) { g.beginPath(); g.moveTo(X(z), h - Y(13.4)); g.lineTo(X(z), Y(13.4)); g.stroke(); } // across the bonnet and the boot
}

const metal = (color: string, roughness: number, metalness = 1) => new MeshStandardMaterial({ color, roughness, metalness });
const common = () => ({
  glass: metal('#4a565c', 0.05, 0.92), black: metal('#141416', 0.7, 0), chrome: metal('#d6d9dc', 0.14), rubber: metal('#17171a', 0.92, 0), wheel: metal('#a9adb2', 0.28), dark: metal('#26272a', 0.6, 0.5),
});

/** Your car, which bends where it gets hit. */
export class CarModel {
  readonly car = new Group();
  readonly body = new Group();
  readonly front: Object3D[] = [];
  readonly wheels: Object3D[] = [];
  readonly stop = new MeshStandardMaterial({ color: '#6d0d12', emissive: '#ff1f1f', emissiveIntensity: 0.12, roughness: 0.25 });
  readonly reversing = new MeshStandardMaterial({ color: '#cfcac2', emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.25 });
  private readonly lamps = [0, 1].map(() => new MeshStandardMaterial({ color: '#f4f1e6', emissive: '#fff0cc', roughness: 0.1, metalness: 0.2 })) as [MeshStandardMaterial, MeshStandardMaterial];
  private readonly smashed = [false, false];
  private readonly sheet = canvas(SHEET.w, SHEET.h, panels);
  private readonly map = texture(this.sheet);
  private readonly skins: { mesh: Mesh; whole: Float32Array }[] = [];

  constructor() {
    const m = common(), paint = { color: '#e08a10', metalness: 0.3, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 0.6 };
    const plate = new MeshStandardMaterial({ map: texture(canvas(256, 64, (g) => { g.fillStyle = '#f0c93a'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#16140f'; g.font = '700 50px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAP 817S', 128, 35); })), roughness: 0.5 });
    const materials: Record<Part, Material> = {
      body: new MeshPhysicalMaterial({ ...paint, map: this.map }), paint: new MeshPhysicalMaterial(paint), glass: m.glass, black: m.black, chrome: m.chrome,
      lampL: this.lamps[0], lampR: this.lamps[1], stop: this.stop, reverse: this.reversing, plate,
    };
    for (const [part, g] of shapes(true)) {
      const at = g.attributes.position as BufferAttribute, mesh = new Mesh(g, materials[part]);
      at.setUsage(DynamicDrawUsage);
      mesh.castShadow = part === 'body' || part === 'paint' || part === 'glass';
      mesh.receiveShadow = true;
      this.skins.push({ mesh, whole: (at.array as Float32Array).slice() });
      this.body.add(mesh);
    }
    const w = wheelShapes();
    for (const [x, z] of [[-0.79, FRONT], [0.79, FRONT], [-0.79, BACK], [0.79, BACK]] as const) {
      const holder = new Group(), wheel = new Group(), rubber = new Mesh(w.rubber, m.rubber);
      rubber.castShadow = true;
      wheel.add(rubber, new Mesh(w.metal, m.wheel), new Mesh(w.dark, m.dark));
      holder.add(wheel);
      holder.position.set(x, WHEEL, z);
      if (z < 0) this.front.push(holder);
      this.wheels.push(wheel);
      this.car.add(holder);
    }
    this.car.add(this.body);
    this.lights();
  }

  /** How far the metal has been pushed at the worst place, in metres. */
  get bent(): number {
    return this.skins.reduce((worst, { mesh, whole }) => ((mesh.geometry.attributes.position as BufferAttribute).array as Float32Array).reduce((far, v, i) => Math.max(far, Math.abs(v - whole[i]!)), worst), 0);
  }

  /** Pushes the metal in round where it was hit. Harder knocks go deeper and further. */
  dent(hard: number, at: { x: number; z: number; nx: number; nz: number }): void {
    const deep = Math.min(0.26, (hard - 2) * 0.019), wide = 0.38 + hard * 0.026;
    if (deep <= 0) return;
    for (const { mesh, whole } of this.skins) {
      const p = mesh.geometry.attributes.position as BufferAttribute, a = p.array as Float32Array;
      let moved = false;
      for (let i = 0; i < a.length; i += 3) {
        const x = whole[i]!, y = whole[i + 1]!, z = whole[i + 2]!, far = (x - at.x) ** 2 + ((y - 0.6) * 0.7) ** 2 + (z - at.z) ** 2, near = Math.exp(-far / (wide * wide));
        if (near < 0.02) continue;
        // Metal folds, so some places go in more than others. It depends only on the place, so that the parts stay together.
        const fold = 0.75 + 0.45 * Math.sin(x * 17 + z * 5) * Math.cos(z * 19 + y * 13), by = deep * near * fold;
        const limit = (v: number, to: number) => Math.max(to - 0.36, Math.min(to + 0.36, v));
        a[i] = limit(a[i]! + at.nx * by, x);
        a[i + 1] = limit(a[i + 1]! + by * 0.35 * Math.sin(x * 11 + z * 9), y);
        a[i + 2] = limit(a[i + 2]! + at.nz * by, z);
        moved = true;
      }
      if (!moved) continue;
      p.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
    this.scratch(hard, at);
    if (at.z < -1.7 && hard > 4) { if (at.x < 0.45) this.smashed[0] = true; if (at.x > -0.45) this.smashed[1] = true; }
    this.lights();
  }

  private scratch(hard: number, at: { x: number; z: number }): void {
    const g = this.sheet.getContext('2d')!, { w, h } = SHEET, x = ((at.z + LONG) / (LONG * 2)) * w, wide = 40 + hard * 7, R = Math.random;
    const sides = Math.abs(at.x) < 0.45 ? [0, 1] : at.x < 0 ? [0] : [1]; // the left is at the bottom of the picture
    for (const s of sides) for (let i = 0; i < 8 + hard * 3; i++) {
      const sx = x + (R() - 0.5) * wide * 2, row = R() * 0.33, y = s ? row * h : h - row * h;
      g.strokeStyle = ['rgba(150,146,140,.75)', 'rgba(52,44,38,.7)', 'rgba(96,86,76,.6)'][Math.floor(R() * 3)]!;
      g.lineWidth = 0.6 + R() * 2.4; g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + (R() - 0.5) * wide, y + (R() - 0.5) * 12); g.stroke();
    }
    this.map.needsUpdate = true;
  }

  private lights(on = true): void { this.lamps.forEach((l, i) => { l.emissiveIntensity = on && !this.smashed[i] ? 1.6 : 0; l.color.set(this.smashed[i] ? '#3a3c3e' : '#f4f1e6'); }); }
  /** The lights go out when it breaks down. */
  dead(is: boolean): void { this.lights(!is); }

  repair(): void {
    for (const { mesh, whole } of this.skins) { const p = mesh.geometry.attributes.position as BufferAttribute; (p.array as Float32Array).set(whole); p.needsUpdate = true; mesh.geometry.computeVertexNormals(); }
    panels(this.sheet.getContext('2d')!);
    this.map.needsUpdate = true;
    this.smashed.fill(false);
    this.lights();
  }
}

/** Cars that nobody is in. They are all drawn together, so there can be a lot of them. */
export function parkedCars(list: readonly Parked[]): InstancedMesh[] {
  const m = common(), w = wheelShapes(14), order: Material[] = [], all: BufferGeometry[] = [];
  const lamp = metal('#e9e7df', 0.12, 0.3), stop = metal('#7a1016', 0.3, 0), paint = new MeshStandardMaterial({ roughness: 0.3, metalness: 0.4 });
  const use: Record<Part, Material> = { body: paint, paint, glass: m.glass, black: m.black, chrome: m.chrome, lampL: lamp, lampR: lamp, stop, reverse: lamp, plate: lamp };
  for (const [part, g] of shapes(false)) { all.push(g); order.push(use[part]); }
  for (const [g, material] of [[w.rubber, m.rubber], [w.metal, m.wheel]] as const) {
    all.push(mergeGeometries([[-0.79, FRONT], [0.79, FRONT], [-0.79, BACK], [0.79, BACK]].map(([x, z]) => g.clone().translate(x!, WHEEL, z!)))!);
    order.push(material);
  }
  const colours = ['#b9bcc0', '#2a2d33', '#7d1f22', '#24405e', '#e4e2dc', '#3f5a4a', '#6c6f73', '#8d7a5c'];
  const shape = mergeGeometries(all, true)!, up = new Vector3(0, 1, 0), c = new Color();
  // A few groups by where they are, so that the ones behind the camera don't get drawn
  const near = [0, 1, 2, 3, 4, 5].map((n) => list.filter((p) => (p.z0 > 0 ? 3 : 0) + (p.x0 < -60 ? 0 : p.x0 < 60 ? 1 : 2) === n)).filter((l) => l.length);
  return near.map((some) => {
    const cars = new InstancedMesh(shape, order, some.length);
    some.forEach((p, i) => {
      cars.setMatrixAt(i, new Matrix4().compose(new Vector3((p.x0 + p.x1) / 2, 0, (p.z0 + p.z1) / 2), new Quaternion().setFromAxisAngle(up, (-p.turn * Math.PI) / 2), new Vector3(1, 1, 1)));
      cars.setColorAt(i, c.set(colours[Math.floor(p.shade * colours.length)]!));
    });
    cars.castShadow = cars.receiveShadow = true;
    return cars;
  });
}
