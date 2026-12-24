import { CONFIG } from '../config';
import type { TouchFrame, TouchPoint } from '../piece';

const D = CONFIG.deck;
export const TURNS = ['platter', 'treble', 'bass', 'filter'] as const;
export const SLIDES = ['tempo', 'volume', 'cross'] as const;
export const PADS = ['play', 'cue', 'ab', 'echo', 'stutter'] as const;
export type TurnName = (typeof TURNS)[number];
export type SlideName = (typeof SLIDES)[number];
export type PadName = (typeof PADS)[number];
export type ControlName = TurnName | SlideName | PadName;

export interface Point { x: number; y: number }

/** The circle that fits some points best, or null if they don't make one. */
export function fitCircle(points: readonly Point[]): (Point & { r: number; error: number }) | null {
  const n = points.length;
  if (n < 5) return null;
  const mx = points.reduce((s, p) => s + p.x, 0) / n, my = points.reduce((s, p) => s + p.y, 0) / n;
  let uu = 0, vv = 0, uv = 0, u3 = 0, v3 = 0;
  for (const p of points) {
    const u = p.x - mx, v = p.y - my, q = u * u + v * v;
    uu += u * u; vv += v * v; uv += u * v; u3 += u * q; v3 += v * q;
  }
  const det = uu * vv - uv * uv;
  if (det < 1e-6) return null;
  const a = (u3 * vv - v3 * uv) / (2 * det), b = (v3 * uu - u3 * uv) / (2 * det);
  const x = mx + a, y = my + b, r = Math.sqrt(a * a + b * b + (uu + vv) / n);
  const error = Math.sqrt(points.reduce((s, p) => s + (Math.hypot(p.x - x, p.y - y) - r) ** 2, 0) / n);
  return { x, y, r, error };
}

/** What happened to one control. A cut-out is contact lost and found again while it was still held. */
export class Control {
  id: number | null = null;
  at: Point | null = null;
  cutOuts = 0;
  longestMs = 0;
  presses = 0;
  private lostAt = -Infinity;

  get held(): boolean { return this.id !== null; }

  down(p: TouchPoint, at: Point, t: number, canCutOut: boolean): boolean {
    this.id = p.id;
    this.at = at;
    const gap = t - this.lostAt;
    if (canCutOut && gap <= D.gapMs) {
      this.cutOuts++;
      this.longestMs = Math.max(this.longestMs, gap);
      return true;
    }
    this.presses++;
    return false;
  }

  up(t: number): void { this.id = null; this.lostAt = t; }
}

type Middle = Point & { r: number; error: number };

/** The jog wheel or a knob. */
export class Turn extends Control {
  /** Degrees turned since the start, clockwise. */
  turned = 0;
  /** The middle, once a turn has shown where it really is. */
  measured: Middle | null = null;
  private before: Point | null = null;
  private trail: Point[] = [];

  constructor(private readonly where: Point & { r: number; contactR: number }, private readonly fingers: boolean) { super(); }

  covers(p: Point): boolean {
    const out = Math.hypot(p.x - this.where.x, p.y - this.where.y);
    return this.fingers ? out <= this.where.r : Math.abs(out - this.where.contactR) <= D.reach.turn;
  }

  override down(p: TouchPoint, at: Point, t: number, canCutOut: boolean): boolean {
    const same = super.down(p, at, t, canCutOut);
    // Somebody may have turned it with a sleeve since, so only a cut-out carries on.
    if (!same) this.before = null;
    return same;
  }

  move(at: Point): void {
    this.at = at;
    if (this.fingers && Math.hypot(at.x - this.where.x, at.y - this.where.y) < Math.min(D.finger.middleMm, this.where.r / 4)) {
      this.before = null;
      return;
    }
    const last = this.trail.at(-1);
    if (this.fingers) this.measured = null;
    else if (!last || Math.hypot(at.x - last.x, at.y - last.y) >= D.fit.step * this.where.contactR) {
      this.trail.push(at);
      if (this.trail.length > D.fit.points) this.trail.shift();
      this.measure();
    }
    const mid = this.measured ?? this.where;
    // Both ends of the move are taken from the same middle, so finding a better one never counts as a turn.
    const angle = (p: Point) => (Math.atan2(p.y - mid.y, p.x - mid.x) * 180) / Math.PI;
    if (this.before) this.turned += ((angle(at) - angle(this.before) + 540) % 360) - 180;
    this.before = at;
  }

  private measure(): void {
    const c = fitCircle(this.trail);
    if (!c || c.error > D.fit.maxErrorMm || Math.hypot(c.x - this.where.x, c.y - this.where.y) > D.fit.maxShiftMm) return;
    // Only trust it once the contact has been most of the way round.
    const seen = new Set(this.trail.map((p) => Math.floor((Math.atan2(p.y - c.y, p.x - c.x) + Math.PI) / (Math.PI / 18))));
    if (seen.size * 10 >= D.fit.minTurnDeg) this.measured = c;
  }
}

/** The crossfader, from 0 at the left to 1, or an upright slider, from 0 at the bottom to 1. */
export class Slide extends Control {
  level = 0.5;
  /** Where a finger took hold of it. */
  private grip = 0;

  constructor(private readonly where: Point & { travel: number; across: boolean }, private readonly fingers: boolean) { super(); }

  covers(p: Point): boolean {
    const x = Math.abs(p.x - this.where.x), y = Math.abs(p.y - this.where.y);
    const side = this.fingers ? D.finger.slide : D.reach.slide, far = this.where.travel / 2 + side;
    return this.where.across ? x <= far && y <= side : y <= far && x <= side;
  }

  private along(at: Point): number { return 0.5 + (this.where.across ? at.x - this.where.x : this.where.y - at.y) / this.where.travel; }

  override down(p: TouchPoint, at: Point, t: number, canCutOut: boolean): boolean {
    this.grip = this.fingers ? this.along(at) - this.level : 0; // so that it never jumps to a finger
    return super.down(p, at, t, canCutOut);
  }

  move(at: Point): void {
    this.at = at;
    this.level = Math.min(1, Math.max(0, this.along(at) - this.grip));
  }
}

/** A button. */
export class Pad extends Control {
  constructor(private readonly where: Point & { w: number; h: number }, private readonly fingers: boolean) { super(); }
  covers(p: Point): boolean {
    const x = Math.abs(p.x - this.where.x), y = Math.abs(p.y - this.where.y), room = D.finger.pad;
    return this.fingers ? x <= this.where.w / 2 + 1 && y <= this.where.h / 2 + room : Math.hypot(x, y) <= D.reach.pad;
  }
  move(at: Point): void { this.at = at; }
}

/** Reads the deck's controls from touches. Each has one contact, and the frame holds it in place. */
export class DeckReader {
  readonly turns: Record<TurnName, Turn>;
  readonly slides: Record<SlideName, Slide>;
  readonly pads: Record<PadName, Pad>;
  readonly all: readonly (Turn | Slide | Pad)[];
  /** Touches that weren't on a control. */
  strays = 0;
  /** The most touches there have been at once. */
  most = 0;
  onPad: ((name: PadName, down: boolean) => void) | null = null;
  private readonly stray = new Set<number>();

  /** `origin` is the middle of the frame, in px. With `fingers`, the deck is only drawn on the screen. */
  constructor(private readonly origin: Point, private readonly pxPerMm: number, fingers = false) {
    this.turns = { platter: new Turn(D.platter, fingers), treble: new Turn(D.treble, fingers), bass: new Turn(D.bass, fingers), filter: new Turn(D.filter, fingers) };
    this.slides = { tempo: new Slide(D.tempo, fingers), cross: new Slide(D.cross, fingers), volume: new Slide(D.volume, fingers) };
    this.pads = { play: new Pad(D.play, fingers), cue: new Pad(D.cue, fingers), ab: new Pad(D.ab, fingers), echo: new Pad(D.echo, fingers), stutter: new Pad(D.stutter, fingers) };
    // Buttons first, because they are the ones that are hit in a hurry.
    this.all = [...Object.values(this.pads), ...Object.values(this.turns), ...Object.values(this.slides)];
  }

  private nameOf(p: Pad): PadName { return PADS.find((k) => this.pads[k] === p)!; }

  handleFrame(f: TouchFrame): void {
    const now = new Set(f.touches.map((p) => p.id));
    this.most = Math.max(this.most, now.size);
    for (const c of this.all) {
      if (c.id === null || now.has(c.id)) continue;
      c.up(f.t);
      if (c instanceof Pad) this.onPad?.(this.nameOf(c), false);
    }
    for (const id of this.stray) if (!now.has(id)) this.stray.delete(id);
    for (const p of f.touches) {
      if (this.stray.has(p.id)) continue;
      const at = { x: (p.x - this.origin.x) / this.pxPerMm, y: (p.y - this.origin.y) / this.pxPerMm };
      let c = this.all.find((k) => k.id === p.id);
      if (!c) {
        c = this.all.find((k) => k.covers(at));
        if (!c || c.held) { this.stray.add(p.id); this.strays++; continue; }
        c.down(p, at, f.t, !(c instanceof Pad));
        if (c instanceof Pad) this.onPad?.(this.nameOf(c), true);
      }
      c.move(at);
    }
  }
}
