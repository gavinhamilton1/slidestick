import { toScreen, toWorld, turn, type Pose, type Size, type Vec } from './layout';

/** A ball that rolls across linked screens. Positions are in mm, shared by every screen. */
export interface Ball extends Vec { vx: number; vy: number }
export interface Screen { pose: Pose; size: Size }
export interface BallConfig {
  radius: number;
  stepHz: number;
  friction: number; // mm/s lost each second
  minGapSpeed: number; // so it can't stop where nobody can see it
  maxGapMm: number;
}

const contains = (s: Screen, p: Vec): boolean => {
  const q = toScreen(p, s.pose);
  return q.x >= 0 && q.y >= 0 && q.x <= s.size.width && q.y <= s.size.height;
};

/**
 * How far along a direction the ball is fully on a screen, or null if it isn't.
 * Only clipping a corner doesn't count, as it would carry on past.
 */
function distanceTo(s: Screen, from: Vec, dir: Vec, radius: number): number | null {
  const p = toScreen(from, s.pose), d = turn(dir, -s.pose.angle);
  let near = 0, far = Infinity;
  for (const [at, v, max] of [[p.x, d.x, s.size.width], [p.y, d.y, s.size.height]] as const) {
    if (Math.abs(v) < 1e-9) {
      if (at < radius || at > max - radius) return null;
      continue;
    }
    const t1 = (radius - at) / v, t2 = (max - radius - at) / v;
    near = Math.max(near, Math.min(t1, t2));
    far = Math.min(far, Math.max(t1, t2));
  }
  return near <= far ? near : null;
}

/**
 * Moves a ball in fixed steps. Every screen runs this from the same start, so
 * they agree on where it goes without sending each position.
 */
export class BallWorld {
  ball: Ball = { x: 0, y: 0, vx: 0, vy: 0 };
  private behind = 0;
  private crossing: Screen | null = null;

  constructor(private readonly config: BallConfig, private screens: readonly Screen[]) {
    this.reset();
  }

  setScreens(screens: readonly Screen[]): void {
    this.screens = screens;
    this.crossing = null;
    if (!screens.some((s) => contains(s, this.ball))) this.reset();
  }

  /** Back to the middle of the first screen. */
  reset(): void {
    const first = this.screens[0];
    const middle = first
      ? toWorld({ x: first.size.width / 2, y: first.size.height / 2 }, first.pose) : { x: 0, y: 0 };
    this.set({ ...middle, vx: 0, vy: 0 });
  }

  set(ball: Ball): void {
    this.ball = { ...ball };
    this.behind = 0;
    this.crossing = null;
  }

  advance(seconds: number): void {
    const dt = 1 / this.config.stepHz;
    this.behind += seconds;
    while (this.behind >= dt) {
      this.behind -= dt;
      if (this.ball.vx !== 0 || this.ball.vy !== 0) this.step(dt);
    }
  }

  private step(dt: number): void {
    const { radius, friction, minGapSpeed, maxGapMm } = this.config;
    const b = this.ball;
    const speed = Math.hypot(b.vx, b.vy);
    const wanted = this.crossing ? Math.max(speed, minGapSpeed) : Math.max(0, speed - friction * dt);
    b.vx *= wanted / speed;
    b.vy *= wanted / speed;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (wanted === 0) {
      b.vx = b.vy = 0;
      return;
    }

    if (this.crossing) {
      if (contains(this.crossing, b)) this.crossing = null;
      return;
    }
    const here = this.screens.find((s) => contains(s, b));
    if (!here) {
      this.reset();
      return;
    }
    const p = toScreen(b, here.pose), v = turn({ x: b.vx, y: b.vy }, -here.pose.angle);
    const { width, height } = here.size;
    const hitX = (p.x < radius && v.x < 0) || (p.x > width - radius && v.x > 0);
    const hitY = (p.y < radius && v.y < 0) || (p.y > height - radius && v.y > 0);
    if (!hitX && !hitY) return;
    const dir = { x: b.vx / wanted, y: b.vy / wanted };
    for (const s of this.screens) {
      const reach = s === here ? null : distanceTo(s, b, dir, radius);
      if (reach !== null && reach <= maxGapMm + 3 * radius) {
        this.crossing = s;
        return;
      }
    }
    const bounced = turn({ x: hitX ? -v.x : v.x, y: hitY ? -v.y : v.y }, here.pose.angle);
    b.vx = bounced.x;
    b.vy = bounced.y;
  }
}

/**
 * How far a finger came down from the line it left the last screen on. Positive
 * is to the right of the way it was going. This says how well the screens line up.
 */
export function missBy(left: Ball, landed: Vec): number {
  const speed = Math.hypot(left.vx, left.vy);
  return speed === 0 ? 0
    : (left.vx * (landed.y - left.y) - left.vy * (landed.x - left.x)) / speed;
}
