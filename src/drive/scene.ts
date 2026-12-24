import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide,
  DynamicDrawUsage, Fog, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Quaternion, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry,
  Vector3, WebGLRenderer, type Material,
} from 'three';
import { clearTo, type City, type Kind } from './city';
import { DRIVE } from './config';
import type { Driving } from './reader';
import type { DriveWorld } from './world';

const C = DRIVE.car, K = DRIVE.camera, S = DRIVE.screen;
const ROAD = '#5c5a6e', LINE = '#f2e9d0', PAVEMENT = '#c4b8ae', GRASS = '#6f9a52', PARKING = '#6c6880';
/** Where the sun comes from, low in the west. */
const SUN = new Vector3(-0.5, 0.75, 0.42);
const WALLS: Record<Kind, readonly string[]> = {
  tower: ['#8f7f95', '#a3879a', '#7c7f9c', '#b0917f'], office: ['#c98f6b', '#b97f67', '#c9a37c', '#a9806f'],
  shop: ['#d9775f', '#e0a458', '#5f9ea0', '#c46a7a', '#e3c27a', '#7d9c6a'], hut: ['#e0a458'],
};
/** The size of a window with the wall round it, in metres. */
const BAY: Record<Kind, readonly [number, number]> = { tower: [3.2, 3.4], office: [4, 3.6], shop: [4.5, 4], hut: [3, 3] };

function picture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Four bays by four, so that the lit windows don't make too plain a pattern. The colour of the wall comes from the building. */
const windows = (kind: Kind) => picture(256, 256, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  const [w, h] = kind === 'shop' ? [40, 34] : kind === 'office' ? [50, 30] : [34, 40];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * 64 + 32 - w / 2, y = j * 64 + 32 - h / 2, lit = (i * 7 + j * 5 + i * j) % 6 === 0;
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - 3, y - 3, w + 6, h + 6);
    g.fillStyle = lit ? '#ffe2a0' : '#3d4668'; g.fillRect(x, y, w, h);
    if (!lit) { g.fillStyle = 'rgba(255,200,170,.35)'; g.fillRect(x, y, w, h * 0.35); }
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + w / 2 - 1, y, 2, h);
  }
});

/** Lots of flat rectangles in one mesh, drawn from above. */
function flats(list: readonly (readonly [number, number, number, number])[], y: number, material: Material): Mesh {
  const at = new Float32Array(list.length * 12), index: number[] = [];
  list.forEach(([x0, z0, x1, z1], i) => {
    at.set([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], i * 12);
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new Mesh(g, material);
  m.receiveShadow = true;
  return m;
}

function buildCity(city: City): Group {
  const all = new Group(), P = DRIVE.city, plain = (c: string) => new MeshLambertMaterial({ color: c });
  const ground = (list: Parameters<typeof flats>[0], y: number, c: string) => { if (list.length) all.add(flats(list, y, plain(c))); };
  ground([[-city.halfW, -city.halfD, city.halfW, city.halfD]], 0, ROAD);
  // The pavements are only just above the road, because the car drives over them.
  const block = (b: City['blocks'][number], inset: number) => [b.x0 + inset, b.z0 + inset, b.x1 - inset, b.z1 - inset] as const;
  ground(city.blocks.map((b) => block(b, 0)), 0.05, PAVEMENT);
  ground(city.blocks.filter((b) => b.kind === 'P').map((b) => block(b, P.pavement)), 0.08, GRASS);
  ground(city.blocks.filter((b) => b.kind === 'C').map((b) => block(b, P.pavement)), 0.08, PARKING);

  // Dashes down the middle of the roads, and stop lines where they meet
  const lines: [number, number, number, number][] = [], half = P.road / 2, w = 0.16;
  const inJunction = (v: number, mids: readonly number[]) => mids.some((m) => Math.abs(v - m) < half + 1);
  for (const x of city.upX) for (let z = -city.halfD + 2; z < city.halfD; z += 6) if (!inJunction(z + 1.5, city.acrossZ)) lines.push([x - w, z, x + w, z + 3]);
  for (const z of city.acrossZ) for (let x = -city.halfW + 2; x < city.halfW; x += 6) if (!inJunction(x + 1.5, city.upX)) lines.push([x, z - w, x + 3, z + w]);
  city.upX.forEach((x, i) => city.acrossZ.forEach((z, j) => {
    // On the left, coming up to each junction
    if (j < city.acrossZ.length - 1) lines.push([x - half + 0.5, z + half + 0.6, x - 0.4, z + half + 1.2]);
    if (j > 0) lines.push([x + 0.4, z - half - 1.2, x + half - 0.5, z - half - 0.6]);
    if (i > 0) lines.push([x - half - 1.2, z - half + 0.5, x - half - 0.6, z - 0.4]);
    if (i < city.upX.length - 1) lines.push([x + half + 0.6, z + 0.4, x + half + 1.2, z + half - 0.5]);
  }));
  for (const b of city.blocks) if (b.kind === 'C') for (let x = b.x0 + 14; x < b.x1 - 5; x += 3.2) for (const z of [b.z0 + P.pavement, b.z1 - P.pavement - 5]) lines.push([x - 0.07, z, x + 0.07, z + 5]);
  ground(lines, 0.1, LINE);

  // One mesh for each kind of building, with its size and colour in the shape
  const m = new Matrix4();
  for (const kind of ['tower', 'office', 'shop', 'hut'] as const) {
    const list = city.buildings.filter((b) => b.kind === kind), at: number[] = [], uv: number[] = [], colour: number[] = [], normal: number[] = [], tops: [number, number, number, number, number][] = [];
    const [bw, bh] = BAY[kind], c = new Color();
    for (const b of list) {
      const shades = WALLS[kind];
      c.set(shades[Math.floor(b.shade * shades.length)]!).multiplyScalar(0.9 + ((b.shade * 97) % 1) * 0.2);
      const floors = Math.max(1, Math.round(b.h / bh));
      for (const [xa, za, xb, zb, nx, nz] of [[b.x0, b.z1, b.x1, b.z1, 0, 1], [b.x1, b.z0, b.x0, b.z0, 0, -1], [b.x1, b.z1, b.x1, b.z0, 1, 0], [b.x0, b.z0, b.x0, b.z1, -1, 0]] as const) {
        const across = Math.max(1, Math.round(Math.hypot(xb - xa, zb - za) / bw)) / 4, up = floors / 4;
        at.push(xa, 0, za, xb, 0, zb, xb, b.h, zb, xa, 0, za, xb, b.h, zb, xa, b.h, za);
        uv.push(0, 0, across, 0, across, up, 0, 0, across, up, 0, up);
        for (let i = 0; i < 6; i++) { normal.push(nx, 0, nz); colour.push(c.r, c.g, c.b); }
      }
      tops.push([b.x0, b.z0, b.x1, b.z1, b.h]);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(colour), 3));
    const walls = new Mesh(g, new MeshLambertMaterial({ map: windows(kind), vertexColors: true }));
    walls.castShadow = walls.receiveShadow = true;
    all.add(walls);
    // Roofs hang over the edge a little, and a strip of colour runs round the bottom of the shops.
    const roofs = new InstancedMesh(new BoxGeometry(1, 1, 1), plain('#5b5266'), tops.length);
    tops.forEach(([x0, z0, x1, z1, h], i) => roofs.setMatrixAt(i, m.compose(new Vector3((x0 + x1) / 2, h + 0.2, (z0 + z1) / 2), new Quaternion(), new Vector3(x1 - x0 + 0.5, 0.6, z1 - z0 + 0.5))));
    roofs.castShadow = true;
    all.add(roofs);
    if (kind === 'shop') {
      const signs = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial(), list.length);
      list.forEach((b, i) => {
        signs.setMatrixAt(i, m.compose(new Vector3((b.x0 + b.x1) / 2, 3.6, (b.z0 + b.z1) / 2), new Quaternion(), new Vector3(b.x1 - b.x0 + 0.4, 0.8, b.z1 - b.z0 + 0.9)));
        signs.setColorAt(i, c.set(['#f5306f', '#d3f531', '#5fd4ff', '#fb9a3c'][Math.floor(b.shade * 40) % 4]!));
      });
      all.add(signs);
    }
  }

  const trunks = new InstancedMesh(new CylinderGeometry(0.25, 0.4, 1, 7), plain('#6b4a3a'), city.trees.length);
  const leaves = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshLambertMaterial({ color: '#5d8a48', flatShading: true }), city.trees.length);
  city.trees.forEach((t, i) => {
    trunks.setMatrixAt(i, m.compose(new Vector3(t.x, t.h * 0.25, t.z), new Quaternion(), new Vector3(1, t.h * 0.5, 1)));
    leaves.setMatrixAt(i, m.compose(new Vector3(t.x, t.h * 0.7, t.z), new Quaternion(), new Vector3(t.h * 0.3, t.h * 0.36, t.h * 0.3)));
  });
  trunks.castShadow = leaves.castShadow = true;
  all.add(trunks, leaves);

  // A striped barrier round the edge, and a skyline behind it that nobody can get to
  const stripe = picture(64, 16, (g) => { g.fillStyle = '#f2e9d0'; g.fillRect(0, 0, 64, 16); g.fillStyle = '#e0533f'; g.fillRect(0, 0, 32, 16); });
  for (const [x, z, long, turn] of [[0, -city.halfD - 0.3, city.halfW * 2, 0], [0, city.halfD + 0.3, city.halfW * 2, 0], [-city.halfW - 0.3, 0, city.halfD * 2, 1], [city.halfW + 0.3, 0, city.halfD * 2, 1]] as const) {
    const map = stripe.clone();
    map.repeat.set(long / 6, 1);
    const wall = new Mesh(new BoxGeometry(long, 1.1, 0.6), new MeshLambertMaterial({ map }));
    wall.position.set(x, 0.55, z);
    wall.rotation.y = (turn * Math.PI) / 2;
    all.add(wall);
  }
  const far = flats([[-900, -900, 900, 900]], -0.1, plain('#8d7a72'));
  const count = 90, skyline = new InstancedMesh(new BoxGeometry(1, 1, 1), plain('#a88a9c'), count);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2, tall = 14 + ((i * 37) % 41), wide = 16 + ((i * 13) % 14);
    // Round a rectangle, so that it is as far from every side
    const k = 1 / Math.max(Math.abs(Math.cos(a)) / (city.halfW + 45), Math.abs(Math.sin(a)) / (city.halfD + 45));
    skyline.setMatrixAt(i, m.compose(new Vector3(Math.cos(a) * k, tall / 2, Math.sin(a) * k), new Quaternion(), new Vector3(wide, tall, wide)));
  }
  all.add(far, skyline);
  return all;
}

/** A big coupé, pointing north. */
function buildCar(): { car: Group; body: Group; front: Object3D[]; wheels: Object3D[]; stop: MeshBasicMaterial; reversing: MeshBasicMaterial } {
  const car = new Group(), body = new Group();
  const paint = new MeshLambertMaterial({ color: '#f2b632' }), glass = new MeshLambertMaterial({ color: '#27304f' }), dark = new MeshLambertMaterial({ color: '#23222e' }), chrome = new MeshLambertMaterial({ color: '#d9d9e6' });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: Material, taper = 1) => {
    const g = new BoxGeometry(w, h, d);
    if (taper !== 1) {
      const p = g.attributes.position as BufferAttribute;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * (0.5 + taper / 2)); p.setZ(i, p.getZ(i) * taper); }
      g.computeVertexNormals();
    }
    const b = new Mesh(g, m);
    b.position.set(x, y, z);
    b.castShadow = true;
    body.add(b);
  };
  box(1.82, 0.42, 4.5, 0, 0.55, 0, paint);
  box(1.84, 0.2, 1.7, 0, 0.84, -1.25, paint, 0.94); // bonnet
  box(1.84, 0.22, 1.0, 0, 0.85, 1.65, paint, 0.94); // boot
  box(1.62, 0.5, 2.1, 0, 1.16, 0.25, glass, 0.7);
  box(1.38, 0.07, 1.42, 0, 1.44, 0.25, paint);
  box(0.22, 0.03, 1.66, -0.3, 0.95, -1.25, dark); box(0.22, 0.03, 1.66, 0.3, 0.95, -1.25, dark); // stripes
  box(1.96, 0.16, 0.14, 0, 0.45, -2.26, chrome); box(1.96, 0.16, 0.14, 0, 0.45, 2.26, chrome);
  box(1.5, 0.2, 0.05, 0, 0.66, -2.26, dark);
  const lamp = new MeshBasicMaterial({ color: '#fff3c8' }), stop = new MeshBasicMaterial({ color: '#7a1d25' }), reversing = new MeshBasicMaterial({ color: '#a9927a' });
  for (const s of [-1, 1]) { box(0.32, 0.18, 0.06, s * 0.72, 0.67, -2.27, lamp); box(0.5, 0.16, 0.06, s * 0.62, 0.68, 2.27, stop); box(0.18, 0.16, 0.06, s * 0.26, 0.68, 2.27, reversing); }
  const wheels: Object3D[] = [], front: Object3D[] = [], tyre = new CylinderGeometry(0.36, 0.36, 0.28, 18).rotateZ(Math.PI / 2), hub = new CylinderGeometry(0.2, 0.2, 0.3, 6).rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.88, -1.4], [0.88, -1.4], [-0.88, 1.35], [0.88, 1.35]] as const) {
    const holder = new Group(), wheel = new Group(), t = new Mesh(tyre, dark);
    t.castShadow = true;
    wheel.add(t, new Mesh(hub, chrome));
    holder.add(wheel);
    holder.position.set(x, 0.36, z);
    if (z < 0) front.push(holder);
    wheels.push(wheel);
    car.add(holder);
  }
  body.position.y = 0.12;
  car.add(body);
  return { car, body, front, wheels, stop, reversing };
}

export class DriveScene {
  readonly renderer: WebGLRenderer;
  still = false;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(K.fov, 1, 0.3, K.far);
  private readonly sun = new DirectionalLight('#ffd9a8', 3);
  private readonly parts = buildCar();
  private readonly marker = new Group();
  private readonly beam: Mesh;
  private readonly skids: InstancedMesh;
  private readonly puffs: { mesh: Mesh<SphereGeometry, MeshBasicMaterial>; age: number; vx: number; vz: number }[];
  private nextSkid = 0; private nextPuff = 0; private puffIn = 0;
  private lastSkid: { x: number; z: number }[] | null = null;
  /** Looking out of the back, for reversing. */
  private behind = false;
  private camHeading = 0; private shaking = 0; private spin = 0; private lean = 0; private dip = 0; private lastSpeed = 0;

  constructor(private readonly world: DriveWorld) {
    const r = (this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(S.maxPixelRatio, devicePixelRatio || 1));
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    const { scene, sun } = this;
    scene.background = picture(4, 256, (g) => {
      const f = g.createLinearGradient(0, 0, 0, 256);
      for (const [at, c] of [[0, '#4d62b0'], [0.2, '#9a7fc0'], [0.36, '#f59a8a'], [0.47, '#ffcf94'], [1, '#ffcf94']] as const) f.addColorStop(at, c);
      g.fillStyle = f; g.fillRect(0, 0, 4, 256);
    });
    scene.fog = new Fog('#eeb296', 90, 380);
    scene.add(new HemisphereLight('#e6dcff', '#c09a80', 3), sun, sun.target, buildCity(world.city), this.parts.car);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 260 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;

    const glow = new MeshBasicMaterial({ color: '#ffe14a', transparent: true, opacity: 0.4, side: DoubleSide, depthWrite: false, fog: false });
    const R = DRIVE.mission.ringM;
    this.beam = new Mesh(new CylinderGeometry(R * 0.8, R * 0.8, 60, 32, 1, true), glow);
    this.beam.position.y = 30;
    const ring = new Mesh(new TorusGeometry(R, 0.22, 8, 48), new MeshBasicMaterial({ color: '#ffe14a' }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.3;
    const arrow = new Mesh(new ConeGeometry(1, 2, 4), new MeshBasicMaterial({ color: '#ffe14a' }));
    arrow.rotation.x = Math.PI;
    arrow.position.y = 5;
    this.marker.add(this.beam, ring, arrow);
    this.marker.visible = false;

    this.skids = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#15131d', transparent: true, opacity: 0.55, depthWrite: false }), S.skids);
    this.skids.instanceMatrix.setUsage(DynamicDrawUsage);
    this.skids.frustumCulled = false;
    this.clear();
    const puff = new SphereGeometry(0.5, 14, 10);
    this.puffs = Array.from({ length: S.puffs }, () => {
      const mesh = new Mesh(puff, new MeshBasicMaterial({ color: '#e9dfe6', transparent: true, opacity: 0, depthWrite: false }));
      mesh.visible = false;
      return { mesh, age: 1, vx: 0, vz: 0 };
    });
    scene.add(this.marker, this.skids, ...this.puffs.map((p) => p.mesh));
    this.jump();
  }

  /** Takes the marks off the road, for starting again. */
  clear(): void {
    const none = new Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < S.skids; i++) this.skids.setMatrixAt(i, none);
    this.skids.instanceMatrix.needsUpdate = true;
    this.lastSkid = null;
  }

  /** Puts the camera straight behind the car. */
  jump(): void { this.behind = false; this.camHeading = this.world.heading; this.shaking = 0; this.lastSpeed = this.world.speed; }

  /** Which way the camera looks, the same as the car's heading. */
  get facing(): number { return this.camHeading; }

  goal(at: { x: number; z: number } | null): void {
    this.marker.visible = at !== null;
    if (at) this.marker.position.set(at.x, 0, at.z);
  }

  shake(hard: number): void { if (!this.still) this.shaking = Math.min(1, this.shaking + hard / 14); }

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  draw(d: Driving, dt: number, now: number): void {
    const w = this.world, { car, body, front, wheels, stop, reversing } = this.parts, u = w.speed;
    car.position.set(w.x, 0, w.z);
    car.rotation.y = -w.heading;
    for (const f of front) f.rotation.y = -w.wheels;
    this.spin -= (u * dt) / 0.36;
    wheels.forEach((o, i) => { if (i < 2 || d.handbrake < 0.6) o.rotation.x = this.spin; });
    // It leans out of a corner, and dips when it slows down.
    const ease = 1 - Math.exp(-dt * 8), push = dt > 0 ? (u - this.lastSpeed) / dt : 0;
    this.lastSpeed = u;
    this.lean += (Math.max(-0.07, Math.min(0.07, w.yawRate * u * 0.006)) - this.lean) * ease;
    this.dip += (Math.max(-0.04, Math.min(0.04, push * 0.004)) - this.dip) * ease;
    body.rotation.set(this.dip, 0, this.lean);
    stop.color.set(d.handbrake > 0.1 ? '#ff4a4a' : '#7a1d25');
    reversing.color.set(d.gear === -1 ? '#ffffff' : '#a9927a');
    this.mark(dt);

    if (this.marker.visible) {
      (this.beam.material as MeshBasicMaterial).opacity = this.still ? 0.35 : 0.33 + 0.1 * Math.sin(now * 3);
      const arrow = this.marker.children[2]!;
      arrow.visible = Math.hypot(w.x - this.marker.position.x, w.z - this.marker.position.z) > 9; // or it fills the screen
      if (!this.still) { arrow.rotation.y = now * 2; arrow.position.y = 5 + Math.sin(now * 3) * 0.4; }
    }
    this.sun.target.position.set(w.x, 0, w.z);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 120);
    // It turns round once the car has stopped going forwards, so that you can look before you back up.
    this.behind = d.gear === -1 && (this.behind || u < 0.5);
    this.follow(dt, now);
    this.renderer.render(this.scene, this.camera);
  }

  private follow(dt: number, now: number): void {
    const w = this.world, cam = this.camera, fast = Math.min(1, Math.hypot(w.vx, w.vz) / C.fastAt);
    let off = w.heading + (this.behind ? Math.PI : 0) - this.camHeading;
    off = Math.atan2(Math.sin(off), Math.cos(off));
    // With reduced motion it cuts to the other side instead of swinging round.
    this.camHeading += this.still && Math.abs(off) > 2 ? off : off * (1 - Math.exp(-dt / K.followS));
    const s = Math.sin(this.camHeading), c = Math.cos(this.camHeading), back = K.back * (cam.aspect < 1.1 ? K.tall : 1);
    // It comes in closer rather than going through a building.
    const clear = clearTo(w.city.buildings, w.x, w.z, w.x - s * back, w.z + c * back, K.clear), far = Math.max(K.nearest, back * clear);
    const up = K.up + (back - far) * 0.35;
    this.shaking *= Math.exp(-dt * 6);
    const j = this.shaking * K.shake;
    cam.position.set(w.x - s * far + Math.sin(now * 71) * j, up + Math.sin(now * 93) * j, w.z + c * far + Math.sin(now * 83) * j);
    cam.lookAt(w.x + s * K.ahead, K.lookUp, w.z - c * K.ahead);
    const fov = this.still ? K.fov : K.fov + (K.fovFast - K.fov) * fast * fast;
    if (Math.abs(fov - cam.fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  /** Black lines and smoke from the back wheels when they slide. */
  private mark(dt: number): void {
    const w = this.world, s = Math.sin(w.heading), c = Math.cos(w.heading);
    const now = [-0.86, 0.86].map((x) => ({ x: w.x + c * x - s * 1.35, z: w.z + s * x + c * 1.35 }));
    if (!w.skidding) this.lastSkid = null;
    else if (!this.lastSkid) this.lastSkid = now;
    else if (Math.hypot(now[0]!.x - this.lastSkid[0]!.x, now[0]!.z - this.lastSkid[0]!.z) > 0.5) {
      now.forEach((p, i) => {
        const q = this.lastSkid![i]!, dx = p.x - q.x, dz = p.z - q.z;
        const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(dx, dz));
        this.skids.setMatrixAt(this.nextSkid, new Matrix4().compose(new Vector3((p.x + q.x) / 2, 0.12, (p.z + q.z) / 2), turn, new Vector3(0.26, 1, Math.hypot(dx, dz))));
        this.nextSkid = (this.nextSkid + 1) % S.skids;
      });
      this.skids.instanceMatrix.needsUpdate = true;
      this.lastSkid = now;
    }
    this.puffIn -= dt;
    if (w.skidding && !this.still && this.puffIn <= 0) {
      this.puffIn = 0.04;
      const p = this.puffs[this.nextPuff]!, at = now[this.nextPuff % 2]!;
      this.nextPuff = (this.nextPuff + 1) % this.puffs.length;
      p.mesh.position.set(at.x, 0.25, at.z);
      p.vx = w.vx * 0.15; p.vz = w.vz * 0.15; p.age = 0;
    }
    for (const p of this.puffs) {
      p.age += dt / 0.9;
      p.mesh.visible = p.age < 1;
      if (!p.mesh.visible) continue;
      p.mesh.position.x += p.vx * dt; p.mesh.position.z += p.vz * dt; p.mesh.position.y += dt * 0.9;
      p.mesh.scale.setScalar(0.5 + p.age * 1.7);
      p.mesh.material.opacity = 0.26 * (1 - p.age);
    }
  }
}
