import type { TouchFrame } from '../piece';
import { CAMP } from './config';

const P = CAMP.piece, W = CAMP.swipe;

export interface Point { x: number; y: number }
/** Which way the rocker is tilted. Forward is away from the player. */
export type Tilt = 'level' | 'forward' | 'back' | 'left' | 'right';
/** What either way of playing can ask for. */
export interface Orders {
  /** Go to a lane, where 0 is the left. */
  lane(n: number): void;
  /** Go one lane to the side. */
  side(by: -1 | 1): void;
  jump(): void;
  duck(on: boolean): void;
}

const LANES = [0, 1, 2] as const;
const near = (n: number, most: number) => Math.min(most, Math.max(-most, n));

/**
 * Plays with the printed rocker. Forward is a jump, back is a duck, and left and right go one lane over.
 *
 * It rolls on a dome, so all the screen sees is one touch, the same as a finger. It moves up to `rollMm` when the
 * rocker is tilted and comes back when it stands up again, so everything goes by how far it is from `home`, which is
 * where the rocker stands when it is level. Further than that and it has been slid.
 *
 * Sliding it goes to the lane that it is standing in, wherever the runner was. A slide starts off looking like a tilt,
 * but that goes to the same lane.
 */
export class RockerReader {
  tilt: Tilt = 'level';
  /** The lane that it is standing in, which isn't always the runner's. */
  lane = 1;
  /** Off the screen for long enough to mean it. */
  away = true;
  private lostAt = -Infinity;
  private down = false;
  private id = -1;
  private home: Point = { x: 0, y: 0 };
  private last: Point = { x: 0, y: 0 };
  /** Where it last stopped, and when. */
  private rest = { x: 0, y: 0, t: 0 };
  /** Between lanes, or only just put down, when left and right would be guesses. */
  private sliding = true;

  /** `midMm` is where the middle lane is, from the left of the screen. */
  constructor(private readonly orders: Orders, private readonly midMm: number, private readonly pxPerMm: number) {}

  private middle(lane: number): number { return this.midMm + (lane - 1) * P.laneMm; }

  handleFrame(f: TouchFrame): void {
    if (!f.touches.length) { if (this.down) this.lostAt = f.t; this.down = false; return; }
    this.down = true;
    const all = f.touches.map(({ id, x, y }) => ({ id, x: x / this.pxPerMm, y: y / this.pxPerMm }));
    const far = (p: Point) => Math.hypot(p.x - this.last.x, p.y - this.last.y);
    // Its touch can drop out for a moment and come back as another one.
    const p = all.find(({ id }) => id === this.id) ?? all.reduce((a, b) => (far(b) < far(a) ? b : a));
    this.id = p.id;
    this.last = p;
    if (this.away) this.putDown(p, f.t);
    else if (Math.hypot(p.x - this.rest.x, p.y - this.rest.y) > P.restMm) {
      if (f.t - this.rest.t >= P.restMs) this.settle();
      this.rest = { x: p.x, y: p.y, t: f.t };
    }
    this.goTo(p.x);
    this.lean(p);
  }

  private putDown(p: Point, t: number): void {
    this.away = false;
    this.sliding = true;
    this.home = { x: this.middle(this.lane), y: p.y };
    this.rest = { x: p.x, y: p.y, t };
  }

  /** It was still for a while before it moved again. If it was level, that is where it stands. */
  private settle(): void {
    const { x, y } = this.rest, middle = this.middle(this.lane);
    if (this.tilt !== 'level') return;
    if (Math.abs(x - middle) <= P.nearMm) this.sliding = false;
    this.home = { x: middle + near(x - middle, P.offMm), y };
  }

  private goTo(x: number): void {
    if (Math.abs(x - this.middle(this.lane)) <= P.laneMm / 2 + P.stickMm) return;
    const lane = LANES.reduce((a, b) => (Math.abs(x - this.middle(b)) < Math.abs(x - this.middle(a)) ? b : a));
    if (lane === this.lane) return;
    this.lane = lane;
    this.home.x = this.middle(lane);
    this.sliding = true;
    this.orders.lane(lane);
  }

  private lean(p: Point): void {
    const { home } = this;
    home.y = p.y - near(p.y - home.y, P.leashMm); // it has been pushed up or down the screen
    const dx = this.sliding ? 0 : p.x - home.x, dy = p.y - home.y, x = Math.abs(dx), y = Math.abs(dy);
    const flat = this.tilt === 'level', across = this.tilt === 'left' || this.tilt === 'right';
    const way: Tilt = x > y ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'forward' : 'back';
    let now = this.tilt;
    if (Math.max(x, y) < P.endMm) now = 'level';
    else if (way !== now && Math.max(x, y) > (this.sliding ? P.skewMm : P.startMm)) {
      // Halfway between two of them it stays with the one that it was.
      if (flat || across === x > y || Math.max(x, y) > Math.min(x, y) * P.turn) now = way;
    } else if (!flat && way !== now && (across ? x : y) < P.endMm) now = 'level';
    if (now === this.tilt) return;
    const was = this.tilt;
    this.tilt = now;
    if (now === 'back' || was === 'back') this.orders.duck(now === 'back');
    if (now === 'forward') this.orders.jump();
    if (now === 'left' || now === 'right') this.orders.side(now === 'left' ? -1 : 1);
  }

  update(t: number): void {
    if (this.down || this.away || t - this.lostAt < P.gapMs) return;
    this.away = true;
    this.tilt = 'level';
    this.orders.duck(false);
  }
}

/** Plays with a finger or the mouse. A swipe down ducks for as long as the finger stays there. */
export class SwipeReader {
  private id: number | null = null;
  private from: Point = { x: 0, y: 0 };
  private last = '';

  constructor(private readonly orders: Orders, private readonly pxPerMm: number) {}

  handleFrame(f: TouchFrame): void {
    const p = f.touches.find((q) => q.id === this.id);
    if (!p) {
      if (this.id !== null) this.orders.duck(false);
      const next = f.touches.find((q) => f.changed.includes(q.id));
      this.id = next?.id ?? null;
      this.last = '';
      if (next) this.from = { x: next.x, y: next.y };
      return;
    }
    const dx = (p.x - this.from.x) / this.pxPerMm, dy = (p.y - this.from.y) / this.pxPerMm;
    const way = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    // Carrying on the same way takes a longer one, so that one swipe isn't two.
    if (Math.max(Math.abs(dx), Math.abs(dy)) < (way === this.last ? W.againMm : W.startMm)) return;
    this.from = { x: p.x, y: p.y };
    const again = way === this.last;
    this.last = way;
    if (way === 'left' || way === 'right') this.orders.side(way === 'left' ? -1 : 1);
    else if (way === 'down') this.orders.duck(true);
    else { this.orders.duck(false); if (!again) this.orders.jump(); }
  }
}
