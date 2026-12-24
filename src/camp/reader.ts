import type { TouchFrame } from '../piece';
import { CAMP } from './config';

const P = CAMP.piece, W = CAMP.swipe;

export interface Point { x: number; y: number }
/** Forward is away from the player. */
export type Roll = 'level' | 'forward' | 'back';
export interface Reading { x: number; roll: Roll }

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
 * It always keeps two pads down, side by side. Level, there are two more in front or behind. Rolled, there is one in
 * the middle instead, and the side that it is on says which way. While it is on its way between them there is no
 * match, so whoever asks should keep the last one.
 */
export function readRocker(points: readonly Point[]): Reading | null {
  let best: { r: Reading; off: number } | null = null;
  for (const a of points) for (const b of points) {
    if (a === b || b.x <= a.x) continue;
    const dx = b.x - a.x, dy = b.y - a.y, wide = Math.hypot(dx, dy);
    if (Math.abs(wide - P.pairMm) > P.pairSlack || Math.abs(Math.atan2(dy, dx)) > P.mostTurn) continue;
    // Everything else is measured against the pair, so a wrong guess at the screen's size makes no difference.
    const s = wide / P.pairMm, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ux = dx / wide, uy = dy / wide;
    for (const c of points) {
      if (c === a || c === b) continue;
      const px = c.x - mid.x, py = c.y - mid.y, across = (px * ux + py * uy) / s, up = (px * uy - py * ux) / s;
      const level = Math.hypot(Math.abs(across) - P.pairMm / 2, Math.abs(up) - P.levelMm), rolled = Math.hypot(across, Math.abs(up) - P.rolledMm);
      const off = Math.min(level, rolled);
      if (off > P.slack || (best && best.off <= off)) continue;
      best = { off, r: { x: mid.x, roll: rolled < level ? (up > 0 ? 'forward' : 'back') : 'level' } };
    }
  }
  return best?.r ?? null;
}

/** Plays with the printed rocker. Where it stands is the lane, forward is a jump and back is a duck. */
export class RockerReader {
  roll: Roll = 'level';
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
    const at = (r.x - this.midMm) / P.laneMm + 1, lane = Math.min(2, Math.max(0, Math.round(at)));
    if (lane !== this.lane && Math.abs(at - this.lane) > 0.5 + P.stickMm / P.laneMm) { this.lane = lane; this.orders.lane(lane); }
    if (r.roll === this.roll) return;
    this.roll = r.roll;
    this.orders.duck(r.roll === 'back');
    if (r.roll === 'forward') this.orders.jump();
  }

  update(t: number): void {
    if (this.down || this.away || t - this.lostAt < P.gapMs) return;
    this.away = true;
    this.roll = 'level';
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
