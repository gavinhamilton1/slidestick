import type { TouchFrame } from '../piece';
import { CAMP } from './config';

const P = CAMP.piece, W = CAMP.swipe;

export interface Point { x: number; y: number }
/** Which way the rocker is tilted. Forward is away from the player. */
export type Tilt = 'level' | 'forward' | 'back' | 'left' | 'right';
/** `x` is the middle of the rocker. */
export interface Reading { x: number; tilt: Tilt }

/** What either way of playing can ask for. */
export interface Orders {
  /** Go to a lane, where 0 is the left. */
  lane(n: number): void;
  /** Go one lane to the side. */
  side(by: -1 | 1): void;
  jump(): void;
  duck(on: boolean): void;
}

/**
 * Finds the rocker from its touches, in mm, with y towards the player.
 *
 * It always keeps two pads down, which are one side of a square. Level, there are two more on the other side of it.
 * Tilted, there is a single one in the middle instead, on the side that it is tilted to. While it is on its way
 * between them there is no match, so whoever asks should keep the last one.
 */
export function readRocker(points: readonly Point[]): Reading | null {
  let best: { r: Reading; off: number } | null = null;
  for (const a of points) for (const b of points) {
    if (a === b) continue;
    const dx = b.x - a.x, dy = b.y - a.y, wide = Math.hypot(dx, dy), turn = Math.atan2(dy, dx);
    // The pair is side by side, or else one is nearer the player than the other.
    const across = Math.abs(turn) <= P.mostTurn;
    if (Math.abs(wide - P.pairMm) > P.pairSlack || (!across && Math.abs(turn - Math.PI / 2) > P.mostTurn)) continue;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ux = dx / wide, uy = dy / wide;
    for (const c of points) {
      if (c === a || c === b) continue;
      const px = c.x - mid.x, py = c.y - mid.y, along = Math.abs(px * ux + py * uy), out = px * uy - py * ux, side = Math.sign(out);
      // Everything is measured against the pair, so a wrong guess at the screen's size makes no difference.
      const sl = wide / P.pairMm, st = wide / P.tiltPairMm;
      const level = Math.hypot(along / sl - P.pairMm / 2, Math.abs(out) / sl - P.pairMm), tilted = Math.hypot(along / st, Math.abs(out) / st - P.tiltMm);
      const off = Math.min(level, tilted);
      if (off > P.slack || (best && best.off <= off)) continue;
      const flat = level <= tilted, toMiddle = side * (flat ? (P.pairMm / 2) * sl : -P.pivotMm * st);
      best = { off, r: { x: mid.x + uy * toMiddle, tilt: flat ? 'level' : across ? (side > 0 ? 'forward' : 'back') : side > 0 ? 'right' : 'left' } };
    }
  }
  return best?.r ?? null;
}

/**
 * Plays with the printed rocker. Forward is a jump, back is a duck, and left and right go one lane over.
 *
 * Sliding it goes to the lane that it is standing in, wherever the runner was. So if it tilts by accident while it is
 * sliding, that doesn't count as two lanes.
 */
export class RockerReader {
  tilt: Tilt = 'level';
  /** The lane that it is standing in, which isn't always the runner's. */
  lane = 1;
  /** Off the screen for long enough to mean it. */
  away = true;
  private lostAt = -Infinity;
  private down = false;

  /** `midMm` is where the middle lane is, from the left of the screen. */
  constructor(private readonly orders: Orders, private readonly midMm: number, private readonly pxPerMm: number) {}

  handleFrame(f: TouchFrame): void {
    if (!f.touches.length) { if (this.down) this.lostAt = f.t; this.down = false; return; }
    this.down = true;
    const r = readRocker(f.touches.map((p) => ({ x: p.x / this.pxPerMm, y: p.y / this.pxPerMm })));
    if (!r) return;
    this.away = false;
    if (r.tilt !== this.tilt) {
      const was = this.tilt;
      this.tilt = r.tilt;
      if (r.tilt === 'back' || was === 'back') this.orders.duck(r.tilt === 'back');
      if (r.tilt === 'forward') this.orders.jump();
      if (r.tilt === 'left' || r.tilt === 'right') this.orders.side(r.tilt === 'left' ? -1 : 1);
    }
    const at = (r.x - this.midMm) / P.laneMm + 1, lane = Math.min(2, Math.max(0, Math.round(at)));
    if (lane !== this.lane && Math.abs(at - this.lane) > 0.5 + P.stickMm / P.laneMm) { this.lane = lane; this.orders.lane(lane); }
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
