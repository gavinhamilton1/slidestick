import { CAMP } from './config';
import { Course, laneX, speedAt, type Thing } from './course';

const R = CAMP.runner, C = CAMP.course, T = CAMP.things;

export type Happening = 'jump' | 'land' | 'duck' | 'bounce' | 'tag' | 'chance' | 'knock' | 'out' | 'flag';

/** The runner and what they run into. There is nothing about the screen in here. */
export class CampWorld {
  z = 0; x = 0; y = 0; vy = 0;
  lane = 1;
  time = 0;
  tags = 0;
  chances: number = R.chances;
  /** Seconds left that nothing can knock them. */
  safe = 0;
  out = false;
  /** Seconds left of a duck, which holding it keeps topped up. */
  ducked = 0;
  course: Course;
  on: (what: Happening) => void = () => {};
  /** Part of full speed, which a knock takes away for a moment. */
  private pace = 1;
  private holding = false;
  private wantJump = 0;

  constructor(seed: number) { this.course = new Course(seed); this.course.upTo(C.seeM, -10); }

  get speed(): number { return speedAt(this.z) * this.pace; }
  get ducking(): boolean { return this.ducked > 0 && this.y < 0.3; }
  get rank(): string { return [...CAMP.ranks].reverse().find(([m]) => this.z >= m)![1]; }

  goTo(lane: number): void { this.lane = Math.min(R.lanes - 1, Math.max(0, lane)); }
  side(by: -1 | 1): void { this.goTo(this.lane + by); }
  jump(): void { this.wantJump = R.bufferS; }
  duck(on: boolean): void {
    if (on && !this.holding) { this.ducked = R.duckS; this.wantJump = 0; if (this.y > 0) this.vy = Math.min(this.vy, R.drop); this.on('duck'); }
    this.holding = on;
  }

  step(dt: number): void {
    if (this.out) return;
    this.time += dt;
    this.safe = Math.max(0, this.safe - dt);
    this.pace = Math.min(1, this.pace + ((1 - R.trip) * dt) / R.recoverS);
    const before = this.z;
    this.z += this.speed * dt;
    if (Math.floor(this.z / C.flagM) > Math.floor(before / C.flagM)) this.on('flag');
    this.x += (laneX(this.lane) - this.x) * (1 - Math.exp(-dt / R.sideS));

    this.ducked = this.holding ? Math.max(this.ducked - dt, 0.05) : Math.max(0, this.ducked - dt);
    if (this.wantJump > 0 && this.y === 0) { this.vy = R.jump; this.wantJump = 0; this.ducked = 0; this.on('jump'); }
    this.wantJump = Math.max(0, this.wantJump - dt);
    if (this.y > 0 || this.vy > 0) {
      this.y += this.vy * dt;
      this.vy -= R.gravity * dt;
      if (this.y <= 0) { this.y = 0; this.vy = 0; this.on('land'); }
    }

    for (const t of this.course.things) {
      if (t.kind === 'drum') { t.rolling ||= t.z - this.z < C.drum.from; if (t.rolling) t.z -= C.drum.speed * dt; }
      if (t.kind === 'bag') t.x = Math.sin((this.time / C.bag.period + t.swing) * Math.PI * 2) * C.bag.reach;
      if (!t.done && this.touches(t)) this.meet(t);
    }
    for (const g of this.course.tags) {
      if (g.got || Math.abs(g.z - this.z) > 0.6 || Math.abs(g.x - this.x) > C.tagReach || Math.abs(g.y - this.y - 0.9) > 1.1) continue;
      g.got = true;
      this.tags++;
      this.on('tag');
      if (this.tags % R.tagsForChance === 0 && this.chances < R.chances) { this.chances++; this.on('chance'); }
    }
    this.course.upTo(this.z + C.seeM, this.z - 10);
  }

  private touches(t: Thing): boolean {
    const k = T[t.kind];
    return this.z > t.z - R.long && this.z < t.z + k.long + R.long && (t.wide || Math.abs(t.x - this.x) < R.width);
  }

  private meet(t: Thing): void {
    const k = T[t.kind];
    if (k.by === 'bounce') { if (this.y < 0.6) { t.done = true; this.vy = R.bounce; this.y = Math.max(this.y, 0.01); this.ducked = 0; this.wantJump = 0; this.on('bounce'); } return; }
    if (this.safe > 0 || this.y >= k.h || (k.by === 'duck' && this.ducking)) return;
    t.done = true;
    this.chances--;
    this.pace = R.trip;
    this.safe = R.safeS;
    this.on('knock');
    if (this.chances <= 0) { this.out = true; this.on('out'); }
  }
}
