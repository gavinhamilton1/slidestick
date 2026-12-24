import {
  CanvasTexture, DirectionalLight, Fog, HemisphereLight, Mesh, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { CAMP } from './config';
import { BAG_TOP, flagMesh, gantry, makeRecruit, SCENERY, sceneryMesh, tagMesh, thingMesh } from './models';
import type { CampWorld } from './world';

const K = CAMP.camera, S = CAMP.screen, W = CAMP.runner.laneM, C = CAMP.course;
const SUN = new Vector3(0.45, 0.8, 0.4);
const TILE = 12, GAP = 9; // metres, for the ground's picture and between what stands beside it

function picture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
/** The same marks every time, so that it doesn't look different each go. */
function speckle(g: CanvasRenderingContext2D, w: number, h: number, colours: readonly string[], count: number, size: number): void {
  let n = 11;
  const r = () => { n = (n * 48271) % 2147483647; return n / 2147483647; };
  for (let i = 0; i < count; i++) {
    g.fillStyle = colours[i % colours.length]!;
    const x = r() * w, y = r() * h, a = (0.4 + r()) * size, b = a * (0.4 + r() * 0.6);
    for (const dy of [-h, 0, h]) { g.beginPath(); g.ellipse(x, y + dy, a, b, r() * 3, 0, Math.PI * 2); g.fill(); }
  }
}

export class CampScene {
  readonly renderer: WebGLRenderer;
  still = false;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(K.fov, 1, 0.2, K.far);
  private readonly sun = new DirectionalLight('#fff0cf', 2.7);
  private readonly man = makeRecruit();
  private readonly ground: Mesh[] = [];
  private readonly beside: Mesh[] = [];
  private readonly flag = flagMesh();
  private readonly meshes = new Map<number, Mesh>();
  private stride = 0; private low = 0; private air = 0; private shaking = 0; private camX = 0; private spin = 0;

  constructor(private world: CampWorld) {
    const r = (this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(S.maxPixelRatio, devicePixelRatio || 1));
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    const { scene, sun } = this;
    scene.background = picture(4, 256, (g) => {
      const f = g.createLinearGradient(0, 0, 0, 256);
      for (const [at, c] of [[0, '#4f9fe0'], [0.3, '#8fcbf0'], [0.48, '#dff0ea'], [1, '#dff0ea']] as const) f.addColorStop(at, c);
      g.fillStyle = f; g.fillRect(0, 0, 4, 256);
    });
    scene.fog = new Fog('#d5e8dc', 55, 150);
    scene.add(new HemisphereLight('#eaf4ff', '#a98f62', 2.4), sun, sun.target, this.man.all, this.flag);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 40, bottom: -24, near: 1, far: 140 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;

    const track = W * 3, long = 252;
    const floor = (w: number, y: number, map: CanvasTexture) => {
      const m = new Mesh(new PlaneGeometry(w, long).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map }));
      m.position.y = y;
      m.receiveShadow = true;
      this.ground.push(m);
      scene.add(m);
    };
    const grass = picture(256, 256, (g) => { g.fillStyle = '#8bab55'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, ['#7f9f4b', '#97b65f', '#84a450'], 160, 14); });
    grass.repeat.set(200 / TILE, long / TILE);
    floor(200, -0.02, grass);
    const mud = picture(512, 1024, (g) => {
      const lane = 512 / 3.24, edge = 512 * (0.12 / 3.24);
      g.fillStyle = '#b98d5c'; g.fillRect(0, 0, 512, 1024);
      speckle(g, 512, 1024, ['#ae8252', '#c49a69', '#a97d4e'], 220, 26);
      speckle(g, 512, 1024, ['#8f6a42', '#d3ad7d'], 130, 5);
      // Boot prints up the middle of each lane
      g.fillStyle = 'rgba(84,56,30,.32)';
      for (let l = 0; l < 3; l++) for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(edge + lane * (l + 0.5) + (i % 2 ? 16 : -16), i * 128 + 50 + l * 30, 9, 20, 0, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#fff3dc';
      for (const l of [1, 2]) for (let i = 0; i < 4; i++) g.fillRect(edge + lane * l - 5, i * 256 + 40, 10, 130);
      for (const x of [0, 512 - 16]) for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#e2483d' : '#fff3dc'; g.fillRect(x, i * 64, 16, 64); }
    });
    mud.repeat.set(1, long / TILE);
    floor(track * 1.08, 0, mud);
    for (let i = 0; i < 32; i++) { const m = sceneryMesh(SCENERY[(i * 5 + (i % 2) * 3) % SCENERY.length]!); this.beside.push(m); scene.add(m); }
    scene.add(this.beam);
  }

  private readonly beam = gantry();

  /** Starts again with another world. */
  show(world: CampWorld): void {
    this.world = world;
    for (const m of this.meshes.values()) this.scene.remove(m);
    this.meshes.clear();
    this.shaking = 0;
    this.camX = world.x;
  }

  knock(): void { if (!this.still) this.shaking = 1; }

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  draw(dt: number, now: number): void {
    const w = this.world, z = -w.z;
    this.pose(dt, now);
    for (const g of this.ground) g.position.z = Math.floor(z / TILE) * TILE - 90;
    this.beside.forEach((m, i) => {
      const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), round = (this.beside.length / 2) * GAP;
      const near = -14 + k * GAP, at = near + Math.ceil((w.z - 20 - near) / round) * round;
      m.position.set(side * (W * 1.5 + 5.2 + ((k * 7 + i) % 4) * 1.5), 0, -at);
      m.rotation.y = side * -0.25 + ((k * 13) % 5) * 0.06;
    });
    this.flag.position.z = -Math.ceil((w.z - 6) / C.flagM) * C.flagM || -C.flagM;

    const seen = new Set<number>(), place = (id: number, make: () => Mesh): Mesh => {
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
      } else if (t.kind === 'drum') { m.position.set(t.x, 0.45, -t.z - 0.35); m.rotation.x = t.rolling ? this.spin * 9 : 0; } else m.position.set(t.x, 0, -t.z);
    }
    for (const g of w.course.tags) if (!g.got) { const m = place(g.id, tagMesh); m.position.set(g.x, g.y, -g.z); m.rotation.y = this.still ? 0 : now * 3 + g.z; }
    for (const [id, m] of this.meshes) if (!seen.has(id)) { this.scene.remove(m); this.meshes.delete(id); }

    this.sun.target.position.set(0, 0, z - 12);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 60);
    const cam = this.camera, back = K.back * (cam.aspect < 1 ? K.tall : 1);
    this.camX += (w.x * K.side - this.camX) * (1 - Math.exp(-dt * 9));
    this.shaking *= Math.exp(-dt * 6);
    const j = this.shaking * K.shake;
    cam.position.set(this.camX + Math.sin(now * 71) * j, K.up * (cam.aspect < 1 ? K.tall : 1) + w.y * 0.25 + Math.sin(now * 93) * j, z + back);
    cam.lookAt(this.camX, K.lookUp + w.y * 0.15, z - K.ahead);
    this.renderer.render(this.scene, cam);
  }

  private pose(dt: number, now: number): void {
    const w = this.world, { all, body, arms, legs, shins, head } = this.man;
    const to = (v: number, t: number, fast: number) => v + (t - v) * (1 - Math.exp(-dt * fast));
    this.stride += w.y > 0 ? 0 : w.speed * dt * 1.15;
    this.low = to(this.low, w.ducking ? 1 : 0, 22);
    this.air = to(this.air, w.y > 0.05 ? 1 : 0, 18);
    const s = Math.sin(this.stride), run = (1 - this.low) * (1 - this.air), { low, air } = this;
    all.position.set(w.x, w.y, -w.z);
    all.rotation.y = 0;
    all.rotation.z = (w.x - (w.lane - 1) * W) * 0.16;
    // Low is a slide with the feet in front.
    body.position.y = 0.82 + Math.abs(Math.cos(this.stride)) * 0.07 * run - 0.6 * low;
    body.rotation.x = -0.16 * run - 0.1 * air + 1.12 * low;
    head.rotation.x = -0.75 * low + 0.1 * run;
    [0, 1].forEach((i) => {
      const k = i ? -s : s;
      legs[i]!.rotation.x = k * 0.95 * run + (i ? 1.15 : 0.55) * air + (0.45 - i * 0.25) * low;
      shins[i]!.rotation.x = -Math.max(0, -k * 1.2 + 0.35) * run - (i ? 1.5 : 1.1) * air - (i ? 0.35 : 0) * low;
      arms[i]!.rotation.x = -k * 0.95 * run + (i ? 2.5 : 2.2) * air - 0.9 * low;
      arms[i]!.rotation.z = (i ? 1 : -1) * (0.12 + 0.35 * air + 0.5 * low);
    });
    if (w.out) { body.position.y = 0.3; body.rotation.x = 0; legs[0]!.rotation.x = legs[1]!.rotation.x = 1.4; shins[0]!.rotation.x = shins[1]!.rotation.x = 0; head.rotation.x = 0.2; }
    // Flashes while nothing can knock them.
    all.visible = this.still || w.out || w.safe <= 0 || Math.floor(now * 9) % 3 !== 0;
  }
}
