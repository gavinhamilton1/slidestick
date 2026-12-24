import type { City } from './city';
import { DRIVE } from './config';
import type { Driving, Gear } from './reader';

const C = DRIVE.car, H = C.handbrake;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const towards = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

const gearOf = (gear: Gear) => (gear === -1 ? C.reverse : C.forward);

export interface Place { x: number; z: number; heading: number }

/** The car and what it can hit. There is nothing about the screen in here. */
export class DriveWorld {
  x = 0; z = 0;
  /** Radians, clockwise from north, which is -z. */
  heading = 0;
  /** Over the ground, in m/s. */
  vx = 0; vz = 0;
  yawRate = 0;
  /** Where the front wheels point, in radians. */
  wheels = 0;
  throttle = 0;
  skidding = false;
  /** From 0, which is a car as good as new, to 1, which has broken down. */
  damage = 0;
  /** How long ago it broke down. */
  brokenS = 0;
  /** Whenever it hits something: how hard in m/s, where on the car, and which way that pushes it. All from the car, with x to its right and z to its back. */
  onCrash: ((speed: number, at: { x: number; z: number; nx: number; nz: number }) => void) | null = null;
  /** How long it has been pushing against something without getting anywhere. */
  stuck = 0;
  private touching = 0;
  /** Trees and lamp posts */
  private readonly round: readonly { x: number; z: number; r: number }[];

  constructor(readonly city: City, start: Place) { this.round = [...city.trees, ...city.posts]; this.put(start); }

  get broken(): boolean { return this.damage >= 1; }
  repair(): void { this.damage = this.brokenS = 0; }

  put(p: Place): void {
    Object.assign(this, { x: p.x, z: p.z, heading: p.heading, vx: 0, vz: 0, yawRate: 0, wheels: 0, throttle: 0, skidding: false, stuck: 0, touching: 0 });
    this.repair();
  }

  /** Forwards, in m/s. */
  get speed(): number { return this.vx * Math.sin(this.heading) - this.vz * Math.cos(this.heading); }
  /** Sideways, to the right. */
  get slide(): number { return this.vx * Math.cos(this.heading) + this.vz * Math.sin(this.heading); }

  /** How fast the engine is going, where 1 is as fast as it goes. */
  revs(gear: Gear): number { return Math.abs(this.speed) / gearOf(gear).top; }

  step(dt: number, d: Driving): void {
    const g = gearOf(d.gear), way = d.gear === -1 ? -1 : 1;
    let u = this.speed, v = this.slide;
    const brake = d.handbrake;
    this.throttle = towards(this.throttle, d.gear !== 0 && !this.broken ? 1 : 0, dt / C.throttleS);

    // ---- how fast ----
    // It eases off in a corner, because there is no pedal to do it with.
    const power = 1 - C.damage.power * this.damage;
    const top = g.top * power * (1 - (1 - C.cornerTop) * Math.abs(d.steer) * (d.gear === 1 ? 1 : 0)), revs = Math.max(0, u * way) / top;
    if (this.broken) this.brokenS += dt;
    else if (d.gear !== 0) {
      if (revs < 1) u += way * g.pull * power * (1 - revs ** 2) * this.throttle * Math.max(0, 1 - brake * 2.5) * dt; // the handbrake cuts the engine well before it is all the way on
      else u = way * Math.max(top, u * way - C.easeOff * dt);
    }
    const slow = C.coast * (1 - this.throttle) + H.slow * brake;
    u = towards(u, 0, (slow + C.drag * u * u) * dt);

    // ---- which way ----
    const fast = clamp(Math.abs(u) / C.fastAt, 0, 1);
    this.wheels = d.steer * (C.steer + (C.steerFast - C.steer) * Math.sqrt(fast));
    const sliding = brake * clamp((Math.abs(u) + Math.abs(v) - H.above) / 3, 0, 1);
    let turn = (u * Math.tan(this.wheels)) / C.wheelbase;
    const most = C.grip / Math.max(3, Math.abs(u));
    turn = clamp(turn, -most, most) * (1 + (H.turn - 1) * sliding);
    this.yawRate += (turn - this.yawRate) * (1 - Math.exp(-C.yaw * dt));

    // ---- the tyres ----
    // Turning leaves the car going the way that it was, and grip then brings that round to where it points.
    const grip = C.grip * 1.25 + (H.grip - C.grip * 1.25) * sliding, hold = C.hold + (H.hold - C.hold) * sliding;
    const vBefore = v;
    v = towards(v, 0, Math.min(Math.abs(v) * (1 - Math.exp(-hold * dt)), grip * dt));
    // Some of a slide that the tyres catch goes back into going forwards.
    if (u > 0.5) u += (Math.hypot(u, vBefore) - Math.hypot(u, v)) * 0.6 * (1 - sliding);
    this.skidding = Math.abs(v) > C.skid || (brake > 0.6 && Math.abs(u) > 3);

    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    this.vx = u * s + v * c;
    this.vz = -u * c + v * s;
    this.heading += this.yawRate * dt;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.collide();

    // ---- nose against a wall ----
    this.touching = Math.max(0, this.touching - dt);
    const pushing = !this.broken && d.gear === 1 && brake < 0.5 && this.touching > 0 && Math.abs(this.speed) < 0.8;
    this.stuck = pushing ? this.stuck + dt : 0;
  }

  private collide(): void {
    const { r, out } = C.hit;
    for (const end of [1, -1]) {
      for (let i = 0; i < 2; i++) { // twice, for corners between two walls
        const x = this.x + Math.sin(this.heading) * out * end, z = this.z - Math.cos(this.heading) * out * end;
        for (const b of this.city.solid) {
          const px = clamp(x, b.x0, b.x1), pz = clamp(z, b.z0, b.z1), far = Math.hypot(x - px, z - pz);
          if (far >= r) continue;
          if (far > 1e-6) this.hit((x - px) / far, (z - pz) / far, r - far, end);
          else {
            // Its middle has got inside, so it goes out of the nearest side.
            const sides = [[x - b.x0, -1, 0], [b.x1 - x, 1, 0], [z - b.z0, 0, -1], [b.z1 - z, 0, 1]] as const;
            const [deep, nx, nz] = sides.reduce((a, c) => (c[0] < a[0] ? c : a));
            this.hit(nx, nz, deep + r, end);
          }
          break;
        }
        for (const t of this.round) {
          const far = Math.hypot(x - t.x, z - t.z);
          if (far < r + t.r && far > 1e-6) { this.hit((x - t.x) / far, (z - t.z) / far, r + t.r - far, end); break; }
        }
      }
    }
  }

  /** Pushes the car out along nx, nz and takes away the speed that it hit with. */
  private hit(nx: number, nz: number, deep: number, end: number): void {
    this.x += nx * deep;
    this.z += nz * deep;
    if (end > 0) this.touching = 0.1;
    const into = -(this.vx * nx + this.vz * nz);
    if (into <= 0) return;
    this.vx += nx * into * (1 + C.bounce);
    this.vz += nz * into * (1 + C.bounce);
    // Rubbing along it
    const tx = -nz, tz = nx, along = this.vx * tx + this.vz * tz, rub = clamp(along, -into * C.scrape, into * C.scrape);
    this.vx -= tx * rub;
    this.vz -= tz * rub;
    // The end that hit gets pushed round
    const s = Math.sin(this.heading), c = Math.cos(this.heading), right = nx * c + nz * s, back = -nx * s + nz * c;
    this.yawRate += clamp(right * end * into * C.spin, -3, 3);
    this.damage = Math.min(1, this.damage + Math.max(0, into - C.damage.from) * C.damage.each);
    if (into > 1.5) this.onCrash?.(into, { x: -right * C.hit.r, z: -end * C.hit.out - back * C.hit.r, nx: right, nz: back });
  }
}
