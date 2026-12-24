import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry,
  Quaternion, Vector3, type Material, type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { parkedCars } from './carModel';
import type { Building, City, Kind } from './city';
import { DRIVE } from './config';
import * as T from './textures';

type Flat = readonly [number, number, number, number];
type V = readonly [number, number, number];
const UP = new Vector3(0, 1, 0), P = DRIVE.city;

/** Four-sided pieces with their corners given, joined into one mesh. */
class Quads {
  private readonly at: number[] = []; private readonly uv: number[] = []; private readonly colour: number[] = [];
  add(a: V, b: V, c: V, d: V, [u0, v0, u1, v1]: Flat, k: Color): void {
    for (const p of [a, b, c, a, c, d]) { this.at.push(...p); this.colour.push(k.r, k.g, k.b); }
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  mesh(material: Material, shadow = true): Mesh {
    const g = new BufferGeometry();
    for (const [name, list, n] of [['position', this.at, 3], ['uv', this.uv, 2], ['color', this.colour, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), n));
    g.computeVertexNormals();
    const m = new Mesh(g, material);
    m.castShadow = shadow; m.receiveShadow = true;
    return m;
  }
}

/** Flat pieces of ground, with a texture that carries on from one to the next. */
function flats(list: readonly Flat[], y: number, material: Material, size: number): Mesh {
  const q = new Quads(), white = new Color('#fff');
  for (const [x0, z0, x1, z1] of list) q.add([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0 / size, -z1 / size, x1 / size, -z0 / size], white);
  return q.mesh(material, false);
}

const WALLS: Record<Kind, readonly string[]> = {
  tower: ['#e6ecef', '#cdd8df', '#e9e2d6', '#c3ccd0'], office: ['#f0e4cf', '#e3d5bd', '#d9d2c6', '#efe9de'],
  shop: ['#b8634a', '#a9563f', '#c98b62', '#d8c6a8', '#8f4a3a', '#c9a27c'], hut: ['#d9cfbd'],
};
/** A window with the wall round it, in metres. */
const BAY: Record<Kind, readonly [number, number]> = { tower: [3.4, 3.5], office: [4, 3.7], shop: [3.4, 3.3], hut: [3, 3] };
const GROUND = 4.1; // the height of the shop windows

export function buildCity(city: City): Group {
  const all = new Group(), m = new Matrix4(), c = new Color(), still = new Quaternion();
  const matt = (map: Texture | null, color = '#fff', roughness = 0.95, extra = {}) => new MeshStandardMaterial({ map, color, roughness, ...extra });
  const stone = T.concrete();
  const many = (g: BufferGeometry, material: Material | Material[], n: number, put: (i: number) => void, shadow = true): InstancedMesh => {
    const mesh = new InstancedMesh(g, material, n);
    for (let i = 0; i < n; i++) { put(i); mesh.setMatrixAt(i, m); }
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    all.add(mesh);
    return mesh;
  };
  const place = (x: number, y: number, z: number, w = 1, h = 1, d = 1, turn = 0) => m.compose(new Vector3(x, y, z), turn ? new Quaternion().setFromAxisAngle(UP, turn) : still, new Vector3(w, h, d));

  // ---- the ground ----
  const tar = T.tarmac(), slabs = T.paving(), block = (b: City['blocks'][number], inset: number): Flat => [b.x0 + inset, b.z0 + inset, b.x1 - inset, b.z1 - inset];
  all.add(flats([[-city.halfW, -city.halfD, city.halfW, city.halfD]], 0, matt(tar, '#c9c7c6', 0.92, { bumpMap: tar, bumpScale: 1.2 }), 8));
  // The pavements are only just above the road, because the car drives over them.
  all.add(flats(city.blocks.map((b) => block(b, 0)), 0.05, matt(stone, '#d6d0c6'), 3)); // the kerb
  all.add(flats(city.blocks.map((b) => block(b, 0.32)), 0.065, matt(slabs, '#d2cbc0', 0.93, { bumpMap: slabs, bumpScale: 1 }), 4));
  const of = (kind: string) => city.blocks.filter((b) => b.kind === kind).map((b) => block(b, P.pavement));
  all.add(flats(of('P'), 0.08, matt(T.grass()), 7), flats(of('C'), 0.08, matt(tar, '#b1aeab', 0.95), 9));

  // Darker where the wheels go, then the paint
  const worn: Flat[] = [], lines: Flat[] = [], half = P.road / 2, w = 0.07;
  for (const x of city.upX) for (const l of [-3.5, 3.5]) for (const s of [-0.8, 0.8]) worn.push([x + l + s - 0.28, -city.halfD, x + l + s + 0.28, city.halfD]);
  for (const z of city.acrossZ) for (const l of [-3.5, 3.5]) for (const s of [-0.8, 0.8]) worn.push([-city.halfW, z + l + s - 0.28, city.halfW, z + l + s + 0.28]);
  all.add(flats(worn, 0.012, matt(null, '#141312', 0.8, { transparent: true, opacity: 0.16, depthWrite: false }), 1));
  const inJunction = (v: number, mids: readonly number[]) => mids.some((mid) => Math.abs(v - mid) < half + 1);
  for (const x of city.upX) for (let z = -city.halfD + 2; z < city.halfD; z += 6) if (!inJunction(z + 1.5, city.acrossZ)) lines.push([x - w, z, x + w, z + 3]);
  for (const z of city.acrossZ) for (let x = -city.halfW + 2; x < city.halfW; x += 6) if (!inJunction(x + 1.5, city.upX)) lines.push([x, z - w, x + 3, z + w]);
  city.upX.forEach((x, i) => city.acrossZ.forEach((z, j) => {
    // On the left, coming up to each junction
    if (j < city.acrossZ.length - 1) lines.push([x - half + 0.5, z + half + 0.6, x - 0.4, z + half + 0.95]);
    if (j > 0) lines.push([x + 0.4, z - half - 0.95, x + half - 0.5, z - half - 0.6]);
    if (i > 0) lines.push([x - half - 0.95, z - half + 0.5, x - half - 0.6, z - 0.4]);
    if (i < city.upX.length - 1) lines.push([x + half + 0.6, z + 0.4, x + half + 0.95, z + half - 0.5]);
    // A zebra crossing on some of them
    if ((i + j * 2) % 3 === 0 && j < city.acrossZ.length - 1) for (let k = 0; k < 11; k++) lines.push([x - half + 1.1 + k * 1.12, z + half + 1.6, x - half + 1.66 + k * 1.12, z + half + 4.2]);
  }));
  for (const b of city.blocks) {
    if (b.kind === 'C') for (let x = b.x0 + 14; x < b.x1 - 5; x += 3.2) for (const z of [b.z0 + P.pavement, b.z1 - P.pavement - 5]) lines.push([x - 0.05, z, x + 0.05, z + 5]);
  }
  all.add(flats(lines, 0.09, matt(tar, '#ffffff', 0.7, { emissive: '#8c8a84', emissiveIntensity: 0.55 }), 4));

  // ---- the buildings ----
  const facades = { tower: T.glazing(), office: T.stone(), shop: T.bricks() }, clad = (f: T.Facade, bump: number) => new MeshStandardMaterial({ map: f.map, bumpMap: f.bumpMap, bumpScale: bump, roughnessMap: f.surface, metalnessMap: f.surface, roughness: 1, metalness: 1, vertexColors: true });
  const uppers = { tower: new Quads(), office: new Quads(), shop: new Quads() }, ground = new Quads(), signs = new Quads(), roofs = new Quads(), white = new Color('#fff');
  const ledges: [Building, number, number, number][] = [], boxes: [number, number, number, number, number, number][] = [], awnings: { x: number; z: number; w: number; s: number; shade: number }[] = [];
  for (const b of city.buildings) {
    const shades = WALLS[b.kind], style = b.kind === 'hut' ? 'shop' : b.kind, [bw, bh] = BAY[b.kind], base = b.kind === 'hut' ? 0 : GROUND;
    c.set(shades[Math.floor(b.shade * shades.length)]!).multiplyScalar(0.92 + ((b.shade * 97) % 1) * 0.14);
    const floors = Math.max(1, Math.round((b.h - base) / bh)), wide = b.x1 - b.x0, deep = b.z1 - b.z0, n = Math.floor(b.shade * 1000);
    for (const [xa, za, xb, zb] of [[b.x0, b.z1, b.x1, b.z1], [b.x1, b.z0, b.x0, b.z0], [b.x1, b.z1, b.x1, b.z0], [b.x0, b.z0, b.x0, b.z1]] as const) {
      const long = Math.hypot(xb - xa, zb - za), across = Math.max(1, Math.round(long / bw)) / 4;
      uppers[style].add([xa, base, za], [xb, base, zb], [xb, b.h, zb], [xa, b.h, za], [0, 0, across, floors / 4], c);
      if (base) ground.add([xa, 0, za], [xb, 0, zb], [xb, base, zb], [xa, base, za], [(n % 4) / 4, 0, (n % 4) / 4 + Math.max(1, Math.round(long / 4.6)) / 4, 0.5], c);
    }
    roofs.add([b.x0, b.h, b.z1], [b.x1, b.h, b.z1], [b.x1, b.h, b.z0], [b.x0, b.h, b.z0], [0, 0, wide / 4, deep / 4], white);
    if (base) ledges.push([b, base, 0.34, 0.16]);
    ledges.push([b, b.h - 0.1, 0.55, b.kind === 'tower' ? 0.12 : 0.34]);
    if (b.kind === 'office') ledges.push([b, b.h - bh, 0.25, 0.22]);
    if (b.kind !== 'hut') for (let k = 0; k < 3; k++) { const s = (b.shade * (k + 3) * 13) % 1, t = (b.shade * (k + 5) * 29) % 1; boxes.push([b.x0 + wide * (0.2 + s * 0.6), b.h, b.z0 + deep * (0.2 + t * 0.6), 1.4 + s * 2.4, 1 + t * 1.6, 1.4 + t * 2]); }
    if (b.kind === 'shop') for (const s of [1, -1]) {
      const z = (s > 0 ? b.z1 : b.z0) + s * 0.1, v = 1 - (((n + (s > 0 ? 3 : 0)) % T.SHOPS.length) + 1) / T.SHOPS.length, x = (b.x0 + b.x1) / 2, l = Math.min(4.4, wide / 2 - 0.6);
      signs.add([x - s * l, 3.35, z], [x + s * l, 3.35, z], [x + s * l, 4.15, z], [x - s * l, 4.15, z], [0, v, 1, v + 1 / T.SHOPS.length], white);
      if ((n + s) % 3) awnings.push({ x, z, w: l * 2, s, shade: n % 4 });
    }
  }
  for (const kind of ['tower', 'office', 'shop'] as const) all.add(uppers[kind].mesh(clad(facades[kind], kind === 'tower' ? 1.5 : 4)));
  const gravel = matt(stone, '#8d8881');
  all.add(ground.mesh(clad(T.shopfront(), 4)), roofs.mesh(gravel), signs.mesh(matt(T.boards(), '#fff', 0.5), false));
  const cube = new BoxGeometry(1, 1, 1);
  many(cube, matt(stone, '#ded7ca', 0.9), ledges.length, (i) => { const [b, y, h, out] = ledges[i]!; place((b.x0 + b.x1) / 2, y + h / 2, (b.z0 + b.z1) / 2, b.x1 - b.x0 + out * 2, h, b.z1 - b.z0 + out * 2); });
  many(cube, matt(stone, '#a3a5a5', 0.6, { metalness: 0.3 }), boxes.length, (i) => { const [x, y, z, a, h, d] = boxes[i]!; place(x, y + h / 2 + 0.4, z, a, h, d); });
  // Stripes on the awnings, which slope down over the pavement
  const stripes = T.texture(T.canvas(64, 8, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 8); g.fillStyle = '#8f8b85'; g.fillRect(0, 0, 32, 8); })), cloth = new PlaneGeometry(1, 1.5), uv = cloth.attributes.uv as BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 9);
  cloth.rotateX(-1.05).translate(0, 2.98, 0.65);
  const shades = many(cloth, matt(stripes, '#fff', 0.85, { side: DoubleSide }), awnings.length, (i) => { const a = awnings[i]!; place(a.x, 0, a.z, a.w, 1, 1, a.s > 0 ? 0 : Math.PI); });
  awnings.forEach((a, i) => shades.setColorAt(i, c.set(['#b23a34', '#2f6b57', '#345a86', '#c78a2f'][a.shade]!)));

  // ---- the street ----
  const quarter = (turn: number) => (-turn * Math.PI) / 2, iron = matt(null, '#2c3133', 0.45, { metalness: 0.7 });
  const pole = mergeGeometries([new CylinderGeometry(0.06, 0.09, 6.2, 8).translate(0, 3.1, 0), new CylinderGeometry(0.13, 0.16, 0.7, 8).translate(0, 0.35, 0), new BoxGeometry(0.07, 0.07, 1.7).translate(0, 6.15, -0.75), new BoxGeometry(0.26, 0.1, 0.7).translate(0, 6.12, -1.6)])!;
  many(pole, iron, city.posts.length, (i) => { const p = city.posts[i]!; place(p.x, 0, p.z, 1, 1, 1, quarter(p.turn)); });
  many(new BoxGeometry(0.2, 0.03, 0.56), new MeshStandardMaterial({ color: '#fff', emissive: '#ffe2ae', emissiveIntensity: 0.9 }), city.posts.length, (i) => { const p = city.posts[i]!, a = quarter(p.turn); place(p.x - Math.sin(a) * 1.6, 6.06, p.z - Math.cos(a) * 1.6, 1, 1, 1, a); }, false);

  // Each tree is a trunk with sprays of leaves round it, lit as if the whole top of it were one round shape.
  const sprays: BufferGeometry[] = [];
  const sprayed = 64;
  for (let i = 0; i < sprayed; i++) {
    const y = 1 - ((i + 0.5) / sprayed) * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y), k = 0.55 + ((i * 37) % 10) / 28, g = new PlaneGeometry(0.82, 0.82);
    g.rotateX(((i * 53) % 63) / 10).rotateY(((i * 29) % 63) / 10).translate(Math.cos(a) * r * k, y * k, Math.sin(a) * r * k);
    const p = g.attributes.position as BufferAttribute, n = g.attributes.normal as BufferAttribute;
    for (let v = 0; v < p.count; v++) { const l = Math.hypot(p.getX(v), p.getY(v), p.getZ(v)) || 1; n.setXYZ(v, p.getX(v) / l, p.getY(v) / l + 0.25, p.getZ(v) / l); }
    sprays.push(g);
  }
  const bark = matt(stone, '#6d5a48');
  many(new CylinderGeometry(0.6, 1, 1, 8), bark, city.trees.length, (i) => { const t = city.trees[i]!; place(t.x, t.h * 0.28, t.z, 0.2, t.h * 0.56, 0.2); });
  const tops = many(mergeGeometries(sprays)!, matt(T.leaves(), '#fff', 0.9, { alphaTest: 0.45, side: DoubleSide }), city.trees.length, (i) => { const t = city.trees[i]!; place(t.x, t.h * 0.68, t.z, t.h * 0.27, t.h * 0.31, t.h * 0.27, i); });
  city.trees.forEach((_, i) => tops.setColorAt(i, c.setHSL(0.17 + ((i * 7) % 10) / 160, 0.25, 0.78 + ((i * 3) % 7) / 40)));

  all.add(...parkedCars(city.parked));
  // Shade under each car, which the sun's shadow alone doesn't give
  many(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#000', map: T.soft(), transparent: true, opacity: 0.75, depthWrite: false }), city.parked.length, (i) => { const p = city.parked[i]!; place((p.x0 + p.x1) / 2, 0.1, (p.z0 + p.z1) / 2, p.x1 - p.x0 + 0.9, 1, p.z1 - p.z0 + 0.9); }, false);

  // ---- the edge ----
  // Concrete barriers with a stripe along them, and a skyline behind that nobody can get to
  const edge: { x: number; z: number; turn: number }[] = [], step = 4;
  for (let x = -city.halfW + step / 2; x < city.halfW; x += step) for (const s of [-1, 1]) edge.push({ x, z: s * (city.halfD + 0.3), turn: 0 });
  for (let z = -city.halfD + step / 2; z < city.halfD; z += step) for (const s of [-1, 1]) edge.push({ x: s * (city.halfW + 0.3), z, turn: Math.PI / 2 });
  const barrier = mergeGeometries([new BoxGeometry(step - 0.06, 0.35, 0.62).translate(0, 0.17, 0), new BoxGeometry(step - 0.06, 0.75, 0.3).translate(0, 0.7, 0)])!;
  many(barrier, matt(stone, '#cfc9be'), edge.length, (i) => { const e = edge[i]!; place(e.x, 0, e.z, 1, 1, 1, e.turn); });
  const reds = many(new BoxGeometry(step / 2, 0.2, 0.33), matt(null, '#fff', 0.6), edge.length, (i) => { const e = edge[i]!; place(e.x, 0.86, e.z, 1, 1, 1, e.turn); }, false);
  edge.forEach((_, i) => reds.setColorAt(i, c.set('#b5382c')));
  all.add(flats([[-900, -900, 900, 900]], -0.1, matt(stone, '#8f877c'), 30));
  const far = new Quads(), count = 90;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2, tall = 14 + ((i * 37) % 41), wide = 8 + ((i * 13) % 7);
    // Round a rectangle, so that it is as far from every side
    const k = 1 / Math.max(Math.abs(Math.cos(a)) / (city.halfW + 45), Math.abs(Math.sin(a)) / (city.halfD + 45)), x = Math.cos(a) * k, z = Math.sin(a) * k;
    c.set(['#d9d2c6', '#c7ced2', '#d3b8a0'][i % 3]!);
    for (const [xa, za, xb, zb] of [[-1, 1, 1, 1], [1, -1, -1, -1], [1, 1, 1, -1], [-1, -1, -1, 1]] as const) far.add([x + xa * wide, 0, z + za * wide], [x + xb * wide, 0, z + zb * wide], [x + xb * wide, tall, z + zb * wide], [x + xa * wide, tall, z + za * wide], [0, 0, Math.round(wide / 2) / 4, Math.round(tall / 3.6) / 4], c);
  }
  all.add(far.mesh(clad(facades.office, 0), false));
  return all;
}
