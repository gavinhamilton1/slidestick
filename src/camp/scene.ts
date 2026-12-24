import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, Color, DirectionalLight, EquirectangularReflectionMapping, Fog, Group, HemisphereLight, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Scene, Sprite, SpriteMaterial, Vector3, WebGLRenderer, type Material,
} from 'three';
import { soft } from '../drive/textures';
import { CAMP } from './config';
import { BAG_TOP, camp, everything, flagMesh, gantry, PATCH, tagMesh, thingMesh } from './models';
import { HIPS, makeRecruit } from './recruit';
import { FIELD, field, sky, TRACK, track } from './surfaces';
import type { CampWorld } from './world';

const K = CAMP.camera, S = CAMP.screen, W = CAMP.runner.laneM, C = CAMP.course, L = CAMP.light, G = CAMP.stride;
const SUN = new Vector3(...L.sun), BEHIND = 22; // metres of the camp that are kept behind the runner
const LONG = 201.6; // of ground at once, which is a whole number of both pictures

/** Dust, or mud from the boots. */
interface Puff { sprite: Sprite; age: number; life: number; size: number; vx: number; vy: number; vz: number }

/** Two rows of hills a long way off, with trees along the top. They keep up with the camera. */
function hills(): Mesh {
  const at: number[] = [], colour: number[] = [], add = (z: number, high: number, jag: number, top: string, low: string, seed: number) => {
    const a = new Color(top), b = new Color(low), n = 460, wide = 420, h = (i: number) => high * (0.55 + 0.25 * Math.sin(i * 0.021 + seed) + 0.2 * Math.sin(i * 0.049 + seed * 3)) + jag * (((i * 37 + seed * 11) % 13) / 13) * (i % 2 ? 1 : 0.25);
    for (let i = 0; i < n; i++) {
      const x0 = (i / n - 0.5) * wide, x1 = ((i + 1) / n - 0.5) * wide, y0 = h(i), y1 = h(i + 1);
      at.push(x0, -4, z, x1, -4, z, x1, y1, z, x0, -4, z, x1, y1, z, x0, y0, z);
      for (const c of [b, b, a, b, a, a]) colour.push(c.r, c.g, c.b);
    }
  };
  add(-162, 27, 0.7, '#a3b3b6', '#cbc8bb', 1);
  add(-152, 15, 2.1, '#8a9c92', '#c3c2b2', 5);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colour), 3));
  const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, fog: false }));
  m.frustumCulled = false;
  return m;
}

export class CampScene {
  readonly renderer: WebGLRenderer;
  still = false;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(K.fov, 1, 0.2, K.far);
  private readonly sun = new DirectionalLight('#ffe2b8', L.strength);
  private readonly man = makeRecruit();
  private readonly ground: Mesh[] = [];
  private readonly camp = camp();
  private readonly hills = hills();
  private readonly flag = flagMesh();
  private readonly beam = gantry();
  private readonly meshes = new Map<number, Group>();
  private readonly puffs: Puff[];
  private readonly shade: Mesh;
  private stride = 0; private low = 0; private air = 0; private down = 0; private shaking = 0; private camX = 0; private spin = 0; private lean = 0;
  private slow = 0; private ratio = Math.min(S.maxPixelRatio, devicePixelRatio || 1); private lastDraw = 0;
  private nextPuff = 0; private foot = 0; private wasUp = false;

  constructor(private world: CampWorld) {
    const r = (this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(this.ratio);
    r.toneMapping = ACESFilmicToneMapping;
    r.toneMappingExposure = L.exposure;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    const { scene, sun } = this, above = sky(SUN.x, SUN.y, SUN.z), light = new PMREMGenerator(r);
    above.mapping = EquirectangularReflectionMapping;
    scene.background = above;
    scene.environment = light.fromEquirectangular(above).texture; // so that puddles and paint reflect it
    light.dispose();
    scene.fog = new Fog('#cfcdc0', L.fogFrom, L.fogTo);
    scene.add(new HemisphereLight('#cfdff5', '#8d7a5c', 0.75), sun, sun.target, this.man.all, this.flag, this.beam, this.hills, ...this.camp);
    sun.castShadow = true;
    sun.shadow.mapSize.set(S.shadow, S.shadow);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 26, bottom: -20, near: 1, far: 120 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;

    const floor = (w: number, y: number, material: Material, wide: number, long: number) => {
      const g = new PlaneGeometry(w, LONG).rotateX(-Math.PI / 2), uv = g.getAttribute('uv') as BufferAttribute, m = new Mesh(g, material);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * (w / wide) + 0.5, uv.getY(i) * (LONG / long));
      m.position.y = y;
      m.receiveShadow = true;
      m.userData.tile = long;
      this.ground.push(m);
      scene.add(m);
    };
    floor(320, -0.02, field(), FIELD, FIELD);
    floor(TRACK.wide, 0, track(W), TRACK.wide, TRACK.long);

    const blob = soft();
    this.puffs = Array.from({ length: S.puffs }, () => {
      const sprite = new Sprite(new SpriteMaterial({ map: blob, color: '#b99a72', transparent: true, opacity: 0, depthWrite: false }));
      sprite.visible = false;
      return { sprite, age: 1, life: 1, size: 1, vx: 0, vy: 0, vz: 0 };
    });
    this.shade = new Mesh(new PlaneGeometry(1.1, 1.3).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: blob, color: '#120c06', transparent: true, opacity: 0.55, depthWrite: false }));
    scene.add(this.shade, ...this.puffs.map((p) => p.sprite));

    // Everything is sent to the graphics chip now, so that it doesn't stutter the first time that each thing turns up.
    const all = everything();
    scene.add(...all);
    r.compile(scene, this.camera);
    scene.remove(...all);
  }

  /** Starts again with another world. */
  show(world: CampWorld): void {
    this.world = world;
    for (const m of this.meshes.values()) this.scene.remove(m);
    this.meshes.clear();
    this.shaking = 0; this.down = 0; this.lean = 0;
    this.camX = world.x;
    for (const p of this.puffs) p.age = 1;
  }

  knock(): void { if (!this.still) this.shaking = 1; this.dust(9, 1.1); }

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Draws fewer pixels when it can't keep up. It never goes back, so that it doesn't keep changing. */
  private keepUp(now: number): void {
    const ms = (now - this.lastDraw) * 1000;
    this.lastDraw = now;
    if (ms > 200) return; // it was in the background
    this.slow += (ms - this.slow) * 0.03;
    if (this.slow < S.slowMs || this.ratio <= S.leastPixelRatio) return;
    this.ratio = Math.max(S.leastPixelRatio, this.ratio * 0.82);
    this.slow = 0;
    this.renderer.setPixelRatio(this.ratio);
  }

  draw(dt: number, now: number): void {
    const w = this.world, z = -w.z;
    if (dt > 0) this.keepUp(now);
    this.pose(dt, now);
    for (const g of this.ground) { const t = g.userData.tile as number; g.position.z = Math.floor(z / t) * t - LONG / 2 + BEHIND + t; }
    const round = PATCH * this.camp.length;
    this.camp.forEach((g, i) => { g.position.z = -(i * PATCH + Math.ceil((w.z - BEHIND - (i + 1) * PATCH) / round) * round); });
    this.flag.position.z = -Math.ceil((w.z - 6) / C.flagM) * C.flagM || -C.flagM;

    const seen = new Set<number>(), place = (id: number, make: () => Group): Group => {
      let m = this.meshes.get(id);
      if (!m) { this.meshes.set(id, (m = make())); this.scene.add(m); }
      seen.add(id);
      return m;
    };
    this.spin += dt;
    this.beam.visible = false;
    for (const t of w.course.things) {
      const m = place(t.id, () => thingMesh(t.kind));
      if (t.kind === 'bag') {
        // The rope is as long as it needs to be for the bag to be where it is.
        m.position.set(0, BAG_TOP, -t.z - 0.25);
        m.rotation.z = Math.asin(Math.max(-1, Math.min(1, t.x / 3.1)));
        if (!this.beam.visible) { this.beam.visible = true; this.beam.position.z = m.position.z; }
      } else if (t.kind === 'drum') { m.position.set(t.x, 0.42, -t.z - 0.35); m.rotation.x = t.rolling ? this.spin * 9 : 0; } else m.position.set(t.x, 0, -t.z);
    }
    for (const g of w.course.tags) if (!g.got) { const m = place(g.id, tagMesh); m.position.set(g.x, g.y, -g.z); m.rotation.y = this.still ? 0.3 : now * 2.6 + g.z; }
    for (const [id, m] of this.meshes) if (!seen.has(id)) { this.scene.remove(m); this.meshes.delete(id); }
    this.drift(dt);

    this.sun.target.position.set(0, 0, z - 13);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 60);
    const cam = this.camera, back = K.back * (cam.aspect < 1 ? K.tall : 1);
    this.camX += (w.x * K.side - this.camX) * (1 - Math.exp(-dt * 9));
    this.shaking *= Math.exp(-dt * 6);
    const j = this.shaking * K.shake;
    cam.position.set(this.camX + Math.sin(now * 71) * j, K.up * (cam.aspect < 1 ? K.tall : 1) + w.y * 0.25 + Math.sin(now * 93) * j, z + back);
    cam.lookAt(this.camX, K.lookUp + w.y * 0.15, z - K.ahead);
    this.hills.position.z = z;
    this.renderer.render(this.scene, cam);
  }

  /** Kicks up some dust at the runner's feet. */
  private dust(n: number, size: number): void {
    if (this.still) return;
    for (let i = 0; i < n; i++) {
      const p = this.puffs[this.nextPuff]!, w = this.world;
      this.nextPuff = (this.nextPuff + 1) % this.puffs.length;
      p.sprite.position.set(w.x + (Math.random() - 0.5) * 0.35 * size, 0.08, -w.z + 0.15);
      p.sprite.material.rotation = Math.random() * 6;
      Object.assign(p, { age: 0, life: 0.45 + Math.random() * 0.35, size: size * (0.5 + Math.random() * 0.5), vx: (Math.random() - 0.5) * 1.4 * size, vy: 0.5 + Math.random() * 0.8, vz: -w.speed * 0.35 });
    }
  }
  private drift(dt: number): void {
    for (const p of this.puffs) {
      p.age += dt / p.life;
      p.sprite.visible = p.age < 1;
      if (!p.sprite.visible) continue;
      p.sprite.position.x += p.vx * dt; p.sprite.position.y += p.vy * dt; p.sprite.position.z += p.vz * dt;
      p.sprite.scale.setScalar(p.size * (0.3 + p.age * 0.9));
      p.sprite.material.opacity = 0.42 * (1 - p.age) * Math.min(1, p.age * 8);
    }
  }

  private pose(dt: number, now: number): void {
    const w = this.world, { all, bones: b } = this.man, up = w.y > 0.05;
    const to = (v: number, t: number, fast: number) => v + (t - v) * (1 - Math.exp(-dt * fast));
    this.stride += up ? 0 : w.speed * dt * G.perM;
    this.low = to(this.low, w.ducking ? 1 : 0, 20);
    this.air = to(this.air, up ? 1 : 0, 16);
    this.down = to(this.down, w.out ? 1 : 0, 9);
    this.lean = to(this.lean, Math.max(-0.3, Math.min(0.3, (w.x - (w.lane - 1) * W) * 0.24)), 14);
    if (this.wasUp && !up) this.dust(8, 1);
    this.wasUp = up;
    const step = Math.floor(this.stride / Math.PI);
    if (step !== this.foot) { this.foot = step; if (!up && dt > 0) this.dust(w.ducking ? 3 : 1, w.ducking ? 0.9 : 0.55); }

    const { low, air, down } = this, run = (1 - low) * (1 - air) * (1 - down), s = Math.sin(this.stride), c2 = Math.cos(this.stride * 2);
    const mix = (r: number, a: number, l: number, d: number) => r * run + a * air * (1 - down) + l * low * (1 - air) * (1 - down) + d * down;
    all.position.set(w.x, w.y, -w.z);
    all.rotation.z = this.lean;
    // Ducking is a slide on one hip with the feet in front, and when they are out they sit down.
    b.hips.position.y = HIPS + mix(-0.005 - c2 * G.lift, 0, -0.7, -0.79);
    b.hips.rotation.set(mix(-G.lean * 0.5, -0.15, 0.95, 0.1), mix(s * 0.13, 0, 0.12, 0), mix(Math.cos(this.stride) * G.sway * 0.6, 0, 0.1, 0));
    b.waist.rotation.set(mix(-G.lean * 0.6, -0.22, -0.18, -0.1), mix(-s * 0.16, 0, 0, 0), mix(-Math.cos(this.stride) * G.sway * 0.5, 0, -0.06, 0));
    b.chest.rotation.set(mix(-0.05, -0.12, -0.3, -0.12), mix(-s * 0.16, 0.08, -0.1, 0), 0);
    b.head.rotation.set(mix(0.24 + c2 * 0.02, 0.36, -0.42, -0.35 + Math.sin(now * 2) * 0.03), mix(s * 0.19, 0, 0, Math.sin(now * 1.3) * 0.25), 0);
    for (const [side, k] of [['L', 1], ['R', -1]] as const) {
      const p = this.stride + (k < 0 ? Math.PI : 0), sin = Math.sin(p), left = k > 0;
      // The knee folds as the leg comes through, and is nearly straight when the foot lands.
      const fold = 0.28 + 1.55 * Math.max(0, Math.cos(p + 0.35)) ** 1.5;
      b[`leg${side}`].rotation.set(mix(0.28 + sin * 0.78, left ? 1.5 : -0.35, left ? 0.62 : 0.95, 1.8), 0, mix(0, left ? -0.1 : 0.12, left ? -0.12 : 0.1, k * -0.22));
      b[`shin${side}`].rotation.x = -mix(fold, left ? 1.25 : 1.15, left ? 0.12 : 1.25, 0.85);
      b[`foot${side}`].rotation.x = mix(-0.15 - Math.max(0, -sin) * 0.55 + Math.max(0, sin) * 0.2, -0.45, -0.1, 0.1);
      b[`arm${side}`].rotation.set(mix(-sin * 0.82 - 0.08, left ? 0.5 : 1.5, left ? -0.75 : 0.9, 0.45), 0, -k * mix(0.13, left ? 0.75 : 0.35, 0.55, 0.12));
      b[`fore${side}`].rotation.x = mix(1.5 - sin * 0.28, left ? 0.7 : 0.8, left ? 0.2 : 1.1, 0.5);
    }
    this.shade.position.set(w.x, 0.02, -w.z);
    this.shade.scale.setScalar(1 + low * 0.5 - Math.min(0.5, w.y * 0.2));
    // Flashes while nothing can knock them.
    all.visible = this.still || w.out || w.safe <= 0 || Math.floor(now * 9) % 3 !== 0;
  }
}
