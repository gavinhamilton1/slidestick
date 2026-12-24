import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Group, Matrix4, Mesh, PlaneGeometry, Quaternion, TubeGeometry, Vector3, Euler,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PRINT, SIZE, stuff, type Print, type Stuff } from './surfaces';

export type V3 = readonly [number, number, number];
export const FLAT = Math.PI / 2;
const ZERO: V3 = [0, 0, 0], CARDS: ReadonlySet<Stuff> = new Set<Stuff>(['grass', 'pine', 'leaves']);
interface Bucket { at: number[]; normal: number[]; uv: number[]; colour: number[]; bones: number[]; weights: number[] }

/** Lays a picture over a shape by its size, looking at each face straight on. The picture goes up the longest side. */
function lay(g: BufferGeometry, offset: number): void {
  const p = g.getAttribute('position') as BufferAttribute, uv = new Float32Array(p.count * 2), a = new Vector3(), b = new Vector3(), c = new Vector3();
  g.computeBoundingBox();
  const s = g.boundingBox!.getSize(new Vector3()).toArray(), long = s.indexOf(Math.max(...s));
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a);
    const n = b.cross(c).toArray().map(Math.abs), face = n.indexOf(Math.max(...n)), sides = [0, 1, 2].filter((k) => k !== face);
    const v = sides.includes(long) ? long : sides[1]!, u = sides.find((k) => k !== v)!;
    for (let k = 0; k < 3; k++) { uv[(i + k) * 2] = p.getComponent(i + k, u) + offset; uv[(i + k) * 2 + 1] = p.getComponent(i + k, v) + offset * 1.7; }
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
}

/** Puts lots of simple shapes together, so that each surface is only drawn once. x is right, y is up and z is towards the camera. */
export class Shape {
  private readonly buckets = new Map<Stuff, Bucket>();
  private n = 0;
  /** Which bone the next shapes hang from, for the recruit. */
  bone = -1;
  /** `dirty` is how far up from the ground the mud has splashed. */
  constructor(private readonly dirty = 0) {}

  private bucket(s: Stuff): Bucket {
    let b = this.buckets.get(s);
    if (!b) this.buckets.set(s, (b = { at: [], normal: [], uv: [], colour: [], bones: [], weights: [] }));
    return b;
  }

  /** The shape's own uv is in metres, or already in place for something printed. */
  add(s: Stuff, g: BufferGeometry, tint: string, at: V3 = ZERO, [rx, ry, rz]: V3 = ZERO, size: V3 = [1, 1, 1]): this {
    const flat = g.index ? g.toNonIndexed() : g, b = this.bucket(s), c = new Color(tint), per = s === 'print' ? 1 : SIZE[s];
    flat.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(...size)));
    const p = flat.getAttribute('position'), n = flat.getAttribute('normal'), uv = flat.getAttribute('uv'), own = flat.getAttribute('color'), bi = flat.getAttribute('skinIndex'), bw = flat.getAttribute('skinWeight');
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), d = this.dirty ? 0.55 + 0.45 * Math.min(1, Math.max(0, y / this.dirty)) : 1, o = own ? own.getX(i) : 1;
      b.at.push(p.getX(i), y, p.getZ(i)); b.normal.push(n.getX(i), n.getY(i), n.getZ(i)); b.uv.push(uv.getX(i) / per, uv.getY(i) / per);
      b.colour.push(c.r * d * o, c.g * (d * 0.98) * o, c.b * (d * 0.94) * o);
      // Leaves and grass have a back as well, which catches the light in the same way as the front.
      if (CARDS.has(s) && i % 3 === 2) for (const k of [i - 1, i - 2, i]) {
        b.at.push(p.getX(k), p.getY(k), p.getZ(k)); b.normal.push(n.getX(k), n.getY(k), n.getZ(k)); b.uv.push(uv.getX(k), uv.getY(k)); b.colour.push(c.r, c.g, c.b);
      }
      if (this.bone >= 0 || bi) for (let k = 0; k < 4; k++) { b.bones.push(bi ? bi.getComponent(i, k) : k ? 0 : this.bone); b.weights.push(bw ? bw.getComponent(i, k) : k ? 0 : 1); }
    }
    return this;
  }

  /** Adds something that another shape has finished with, somewhere else. */
  take(s: Stuff, g: BufferGeometry, [x, y, z]: V3, turn: number): void {
    const b = this.bucket(s), c = Math.cos(turn), n = Math.sin(turn), p = g.getAttribute('position'), m = g.getAttribute('normal'), uv = g.getAttribute('uv'), k = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      b.at.push(x + p.getX(i) * c + p.getZ(i) * n, y + p.getY(i), z - p.getX(i) * n + p.getZ(i) * c); b.normal.push(m.getX(i) * c + m.getZ(i) * n, m.getY(i), -m.getX(i) * n + m.getZ(i) * c);
      b.uv.push(uv.getX(i), uv.getY(i)); b.colour.push(k.getX(i), k.getY(i), k.getZ(i));
    }
  }

  /** `r` is how round its edges are. */
  box(s: Stuff, tint: string, w: number, h: number, d: number, at: V3, turn?: V3, r = 0.012): this {
    const g = (r ? new RoundedBoxGeometry(w, h, d, r > 0.03 ? 3 : 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new BoxGeometry(w, h, d)), flat = g.index ? g.toNonIndexed() : g;
    flat.clearGroups();
    lay(flat, (this.n++ * 0.37) % 1);
    return this.add(s, flat, tint, at, turn);
  }

  /** Along y, unless it is turned. */
  rod(s: Stuff, tint: string, r: number, long: number, at: V3, turn?: V3, top = r, sides = 12, open = false): this {
    const g = new CylinderGeometry(top, r, long, sides, 1, open), uv = g.getAttribute('uv') as BufferAttribute, round = Math.max(1, Math.round((Math.PI * 2 * r) / SIZE[s])) * SIZE[s], side = (sides + 1) * 2;
    for (let i = 0; i < uv.count; i++) if (i < side) uv.setXY(i, uv.getX(i) * round, uv.getY(i) * long + this.n * 0.31); else uv.setXY(i, uv.getX(i) * r * 2, uv.getY(i) * r * 2);
    this.n++;
    return this.add(s, g, tint, at, turn);
  }

  /** A rope or a pipe through these points. */
  pipe(s: Stuff, tint: string, r: number, through: readonly V3[], sides = 6, steps = through.length * 4): this {
    const curve = new CatmullRomCurve3(through.map((p) => new Vector3(...p))), g = new TubeGeometry(curve, steps, r, sides), uv = g.getAttribute('uv') as BufferAttribute, long = curve.getLength();
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * long, uv.getY(i) * r * 6);
    return this.add(s, g, tint);
  }

  /** Something out of the printed picture, on a flat piece that faces the camera. `part` is how much of its width to use. */
  print(what: Print, w: number, h: number, at: V3, turn?: V3, part = 1, tint = '#ffffff'): this { return this.wrap(what, new PlaneGeometry(w, h), tint, at, turn, part); }
  /** The same, wrapped round any shape that has a uv from 0 to 1. */
  wrap(what: Print, g: BufferGeometry, tint: string, at: V3, turn?: V3, part = 1): this {
    const [x, y, w, h] = PRINT[what], uv = g.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + 2 + uv.getX(i) * (w - 4) * part) / 1024, 1 - (y + 2 + (1 - uv.getY(i)) * (h - 4)) / 1024);
    return this.add('print', g, tint, at, turn);
  }

  /** Each surface and its shape. */
  parts(): [Stuff, BufferGeometry][] {
    return [...this.buckets].map(([s, b]) => {
      const g = new BufferGeometry();
      for (const [name, list, n] of [['position', b.at, 3], ['normal', b.normal, 3], ['uv', b.uv, 2], ['color', b.colour, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), n));
      if (b.bones.length) { g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(b.bones), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(b.weights), 4)); }
      return [s, g];
    });
  }

  group(shadow: (s: Stuff) => boolean = () => true): Group {
    const all = new Group();
    for (const [s, g] of this.parts()) { const m = new Mesh(g, stuff(s)); m.castShadow = shadow(s); m.receiveShadow = true; all.add(m); }
    return all;
  }
}

/** Smooth random lumps, the same every time. */
export function lump(x: number, y: number, z: number): number {
  return (Math.sin(x * 1.7 + y * 2.3 + 1.1) + Math.sin(y * 2.9 - z * 1.9 + 2.7) + Math.sin(z * 2.6 + x * 1.3 + 4.2) + Math.sin(x * 4.1 - y * 3.7 + z * 3.1) * 0.5) / 3.5;
}
/** Pushes every point of a shape somewhere else, then works out which way it faces again. */
export function bend(g: BufferGeometry, to: (x: number, y: number, z: number) => V3): BufferGeometry {
  const p = g.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...to(p.getX(i), p.getY(i), p.getZ(i)));
  g.computeVertexNormals();
  return g;
}
