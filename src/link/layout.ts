/**
 * Works out where linked screens are from a swipe on each one.
 *
 * Both swipes are aimed at the same spot in the gap between two screens. That
 * says which edges face each other, how each screen is turned and how far one
 * is shifted along the other. Everything is in mm, so screens can differ in size.
 */
export interface Vec { x: number; y: number }
export interface Size { width: number; height: number }
/** A swipe on one screen: where it ended, and which way it was going. */
export interface Swipe { x: number; y: number; dx: number; dy: number }
/** Two screens whose swipes met. */
export interface Link { a: number; b: number; from: Swipe; to: Swipe }
/** Where a screen is: turn its own coordinates by `angle`, then move them by x and y. */
export interface Pose { x: number; y: number; angle: number }

export interface LayoutConfig {
  /** Swipes are rarely straight, so screens within this of square are taken to be square. */
  snapRad: number;
}

export function turn(v: Vec, angle: number): Vec {
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}
export function toWorld(p: Vec, pose: Pose): Vec {
  const r = turn(p, pose.angle);
  return { x: r.x + pose.x, y: r.y + pose.y };
}
export function toScreen(p: Vec, pose: Pose): Vec {
  return turn({ x: p.x - pose.x, y: p.y - pose.y }, -pose.angle);
}
const angleOf = (v: Vec) => Math.atan2(v.y, v.x);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);

/** The swipe made from a drag, or null if it was too short to mean anything. */
export function swipeFrom(start: Vec, end: Vec, minLength: number): Swipe | null {
  const dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx, dy);
  return length < minLength ? null : { x: end.x, y: end.y, dx: dx / length, dy: dy / length };
}

/** Which way is out of the edge a swipe was heading for, and where the swipe meets the gap's middle. */
function aim(size: Size, s: Swipe, gap: number): { out: Vec; middle: Vec } {
  const sideways = Math.abs(s.dx) >= Math.abs(s.dy);
  const out = sideways ? { x: Math.sign(s.dx), y: 0 } : { x: 0, y: Math.sign(s.dy) };
  const speed = sideways ? Math.abs(s.dx) : Math.abs(s.dy);
  const left = sideways ? (s.dx > 0 ? size.width - s.x : s.x) : (s.dy > 0 ? size.height - s.y : s.y);
  const along = left / speed;
  const edge = { x: clamp(s.x + s.dx * along, size.width), y: clamp(s.y + s.dy * along, size.height) };
  const half = gap / 2 / speed;
  return { out, middle: { x: edge.x + s.dx * half, y: edge.y + s.dy * half } };
}

/** Where screen b is, as seen from screen a. */
export function poseAcross(
  sizeA: Size, from: Swipe, sizeB: Size, to: Swipe, gap: number, config: LayoutConfig,
): Pose {
  const a = aim(sizeA, from, gap), b = aim(sizeB, to, gap);
  const square = angleOf(a.out) + Math.PI - angleOf(b.out);
  const swiped = Math.atan2(from.dy, from.dx) + Math.PI - Math.atan2(to.dy, to.dx);
  const angle = wrap(Math.abs(wrap(swiped - square)) <= config.snapRad ? square : swiped);
  const m = turn(b.middle, angle);
  return { x: a.middle.x - m.x, y: a.middle.y - m.y, angle };
}

/** Every screen that can be reached through the links, starting from the first one. */
export function layOut(
  sizes: ReadonlyMap<number, Size>, links: readonly Link[], gap: number, config: LayoutConfig,
): Map<number, Pose> {
  const poses = new Map<number, Pose>();
  if (sizes.size === 0) return poses;
  const first = Math.min(...sizes.keys());
  poses.set(first, { x: 0, y: 0, angle: 0 });
  const queue = [first];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const l of links) {
      if (l.a !== id && l.b !== id) continue;
      const [next, here, there] = l.a === id ? [l.b, l.from, l.to] : [l.a, l.to, l.from];
      const size = sizes.get(id), nextSize = sizes.get(next), pose = poses.get(id)!;
      if (poses.has(next) || !size || !nextSize) continue;
      const step = poseAcross(size, here, nextSize, there, gap, config);
      poses.set(next, { ...toWorld(step, pose), angle: wrap(pose.angle + step.angle) });
      queue.push(next);
    }
  }
  return poses;
}

/** Pairs up swipes. Every screen sees them in the same order, so they all agree. */
export class SwipePairs {
  links: Link[] = [];
  /** The swipe still waiting for one on another screen. */
  waiting: { id: number; swipe: Swipe } | null = null;

  add(id: number, swipe: Swipe): void {
    const other = this.waiting;
    if (!other || other.id === id) {
      this.waiting = { id, swipe };
      return;
    }
    this.links = this.links.filter((l) => !(
      (l.a === id && l.b === other.id) || (l.b === id && l.a === other.id)));
    this.links.push({ a: other.id, b: id, from: other.swipe, to: swipe });
    this.waiting = null;
  }

  /** Forget a screen that has gone or changed shape. */
  remove(id: number): void {
    this.links = this.links.filter((l) => l.a !== id && l.b !== id);
    if (this.waiting?.id === id) this.waiting = null;
  }

  clear(): void {
    this.links = [];
    this.waiting = null;
  }
}
