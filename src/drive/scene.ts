import {
  ACESFilmicToneMapping, CylinderGeometry, DirectionalLight, DoubleSide, DynamicDrawUsage, EquirectangularReflectionMapping, Fog, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene, Sprite, SpriteMaterial, TorusGeometry, Vector3, WebGLRenderer, ConeGeometry,
} from 'three';
import { CarModel } from './carModel';
import { clearTo } from './city';
import { buildCity } from './cityModel';
import { DRIVE } from './config';
import type { Driving } from './reader';
import { sky, soft } from './textures';
import type { DriveWorld } from './world';

const C = DRIVE.car, K = DRIVE.camera, S = DRIVE.screen, HURT = C.damage;
/** Where the sun comes from, low in the west. */
const SUN = new Vector3(-0.42, 0.78, 0.36);

/** Smoke from the tyres or the engine. */
interface Puff { sprite: Sprite; age: number; life: number; size: number; dark: number; vx: number; vy: number; vz: number }

export class DriveScene {
  readonly renderer: WebGLRenderer;
  still = false;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(K.fov, 1, 0.3, K.far);
  private readonly sun = new DirectionalLight('#ffe0b8', 4.2);
  private readonly parts = new CarModel();
  private readonly marker = new Group();
  private readonly beam: Mesh;
  private readonly skids: InstancedMesh;
  private readonly puffs: Puff[];
  private readonly shade: Mesh;
  private slow = 0; private ratio = Math.min(S.maxPixelRatio, devicePixelRatio || 1); private lastDraw = 0; private engineIn = 0;
  private nextSkid = 0; private nextPuff = 0; private puffIn = 0;
  private lastSkid: { x: number; z: number }[] | null = null;
  private camHeading = 0; private shaking = 0; private spin = 0; private lean = 0; private dip = 0; private lastSpeed = 0;

  constructor(private readonly world: DriveWorld) {
    const r = (this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(this.ratio);
    r.toneMapping = ACESFilmicToneMapping;
    r.toneMappingExposure = 1.12;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    const { scene, sun } = this;
    const above = sky(SUN.x, SUN.y, SUN.z), light = new PMREMGenerator(r);
    above.mapping = EquirectangularReflectionMapping;
    scene.background = above;
    scene.environment = light.fromEquirectangular(above).texture; // so that glass and paint reflect it
    scene.environmentIntensity = 1.15;
    light.dispose();
    scene.fog = new Fog('#d9cdbf', 70, 420);
    scene.add(new HemisphereLight('#cfdcf2', '#9c8b78', 0.9), sun, sun.target, buildCity(world.city), this.parts.car);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 260 });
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
    const blob = soft();
    this.puffs = Array.from({ length: S.puffs }, () => {
      const sprite = new Sprite(new SpriteMaterial({ map: blob, transparent: true, opacity: 0, depthWrite: false }));
      sprite.visible = false;
      return { sprite, age: 1, life: 1, size: 1, dark: 0, vx: 0, vy: 0, vz: 0 };
    });
    this.shade = new Mesh(new PlaneGeometry(2.8, 5.4).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: blob, color: '#000', transparent: true, opacity: 0.6, depthWrite: false }));
    this.shade.position.y = 0.105;
    this.parts.car.add(this.shade);
    scene.add(this.marker, this.skids, ...this.puffs.map((p) => p.sprite));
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
  jump(): void { this.camHeading = this.world.heading; this.shaking = 0; this.lastSpeed = this.world.speed; }

  /** Which way the camera looks, the same as the car's heading. */
  get facing(): number { return this.camHeading; }

  goal(at: { x: number; z: number } | null): void {
    this.marker.visible = at !== null;
    if (at) this.marker.position.set(at.x, 0, at.z);
  }

  /** Bends the car where it was hit. */
  dent(hard: number, at: Parameters<CarModel['dent']>[1]): void { this.parts.dent(hard, at); }
  /** How far the metal has been pushed at the worst place, in metres. */
  get bent(): number { return this.parts.bent; }
  repair(): void { this.parts.repair(); for (const p of this.puffs) p.age = 1; }

  shake(hard: number): void { if (!this.still) this.shaking = Math.min(1, this.shaking + hard / 14); }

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

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  draw(d: Driving, dt: number, now: number): void {
    const w = this.world, { car, body, front, wheels, stop, reversing } = this.parts, u = w.speed;
    if (dt > 0) this.keepUp(now);
    car.position.set(w.x, 0, w.z);
    car.rotation.y = -w.heading;
    for (const f of front) f.rotation.y = -w.wheels;
    this.spin -= (u * dt) / 0.34;
    wheels.forEach((o, i) => { if (i < 2 || d.handbrake < 0.6) o.rotation.x = this.spin; });
    // It leans out of a corner, and dips when it slows down.
    const ease = 1 - Math.exp(-dt * 8), push = dt > 0 ? (u - this.lastSpeed) / dt : 0;
    this.lastSpeed = u;
    this.lean += (Math.max(-0.07, Math.min(0.07, w.yawRate * u * 0.006)) - this.lean) * ease;
    this.dip += (Math.max(-0.04, Math.min(0.04, push * 0.004)) - this.dip) * ease;
    body.rotation.set(this.dip, 0, this.lean);
    stop.emissiveIntensity = w.broken ? 0 : d.handbrake > 0.1 ? 2.4 : 0.12;
    reversing.emissiveIntensity = d.gear === -1 && !w.broken ? 1.8 : 0;
    if (w.broken) this.parts.dead(true);
    this.mark(dt);
    this.smoke(dt);

    if (this.marker.visible) {
      (this.beam.material as MeshBasicMaterial).opacity = this.still ? 0.35 : 0.33 + 0.1 * Math.sin(now * 3);
      const arrow = this.marker.children[2]!;
      arrow.visible = Math.hypot(w.x - this.marker.position.x, w.z - this.marker.position.z) > 9; // or it fills the screen
      if (!this.still) { arrow.rotation.y = now * 2; arrow.position.y = 5 + Math.sin(now * 3) * 0.4; }
    }
    this.sun.target.position.set(w.x, 0, w.z);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 120);
    this.follow(dt, now);
    this.renderer.render(this.scene, this.camera);
  }

  private follow(dt: number, now: number): void {
    const w = this.world, cam = this.camera, fast = Math.min(1, Math.hypot(w.vx, w.vz) / C.fastAt);
    let off = w.heading - this.camHeading;
    off = Math.atan2(Math.sin(off), Math.cos(off));
    this.camHeading += off * (1 - Math.exp(-dt / K.followS));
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
      this.puffIn = 0.035;
      const at = now[this.nextPuff % 2]!;
      this.puff({ x: at.x, y: 0.25, z: at.z, life: 1.1, size: 2.6, dark: 0, vx: w.vx * 0.15, vy: 0.8, vz: w.vz * 0.15 });
    }
  }

  private puff({ x, y, z, ...how }: { x: number; y: number; z: number } & Omit<Puff, 'sprite' | 'age'>): void {
    const p = this.puffs[this.nextPuff]!;
    this.nextPuff = (this.nextPuff + 1) % this.puffs.length;
    p.sprite.position.set(x, y, z);
    p.sprite.material.rotation = Math.random() * 6;
    Object.assign(p, how, { age: 0 });
  }

  /** Steam from under the bonnet when it has had enough, and then black smoke. It says how the car is, so it shows with reduced motion too. */
  private smoke(dt: number): void {
    const w = this.world, bad = (w.damage - HURT.smoke) / (1 - HURT.smoke);
    this.engineIn -= dt;
    if (bad > 0 && dt > 0 && this.engineIn <= 0) {
      this.engineIn = w.broken ? 0.06 : 0.2 - bad * 0.12;
      const s = Math.sin(w.heading), c = Math.cos(w.heading), side = (Math.random() - 0.5) * 0.8;
      this.puff({ x: w.x + s * 1.6 + c * side, y: 0.95, z: w.z - c * 1.6 + s * side, life: 1.7, size: 1.6 + bad * 2, dark: w.broken ? 0.9 : w.damage > HURT.bad ? 0.65 : 0.1, vx: w.vx * 0.35 + 0.4, vy: 1.5 + bad, vz: w.vz * 0.35 });
    }
    for (const p of this.puffs) {
      p.age += dt / p.life;
      p.sprite.visible = p.age < 1;
      if (!p.sprite.visible) continue;
      p.sprite.position.x += p.vx * dt; p.sprite.position.y += p.vy * dt; p.sprite.position.z += p.vz * dt;
      p.sprite.scale.setScalar(p.size * (0.3 + p.age * 0.9));
      p.sprite.material.color.setScalar(0.85 - p.dark * 0.8);
      p.sprite.material.opacity = (0.34 + p.dark * 0.45) * (1 - p.age) * Math.min(1, p.age * 8);
    }
  }
}
