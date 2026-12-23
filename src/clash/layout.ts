import { CONFIG } from '../config';
import type { Side } from './pieces';

const C = CONFIG.clash;

export interface Spot { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }

/**
 * Where everything goes on a screen of this size. The boxes go down each
 * side, or along the top and bottom with the players facing each other,
 * whichever makes them bigger.
 */
export class ClashLayout {
  readonly size: number; // of a box
  readonly band: number; // kept clear at each end of the boxes
  readonly gap: number;
  /** Teal's boxes along the bottom and Orange's along the top. */
  readonly facing: boolean;

  /** `upright` has the players face each other on a tall screen even if the boxes would be no bigger, or on any screen. */
  constructor(readonly width: number, readonly height: number, wanted: number, upright: boolean | 'always' = false) {
    const short = Math.min(width, height);
    this.band = Math.max(34, Math.min(70, short * 0.12));
    this.gap = Math.max(6, Math.min(16, short * 0.02));
    const fits = (along: number, across: number) => Math.max(10, Math.min(wanted,
      (along - this.band * 2 - this.gap * 4) / C.boxes, // three boxes in a line
      (across - this.gap * 2 - Math.max(60, across * 0.18)) / 2)); // two lines of them, with the field between
    const across = fits(height, width), facing = fits(width, height);
    this.facing = upright === 'always' || facing > across + 1 || (upright && height > width && facing > across - 1);
    this.size = upright === 'always' ? facing : Math.max(across, facing);
  }

  /** Turns a spot in a picture with the boxes down each side into this one. */
  private turn(along: number, across: number): Spot {
    return this.facing ? { x: along, y: this.height - across } : { x: across, y: along };
  }

  private get long(): number { return this.facing ? this.width : this.height; } // along the boxes
  private get wide(): number { return this.facing ? this.height : this.width; } // from one side to the other

  box(side: Side, i: number): Rect {
    const s = this.size, edge = this.facing ? this.gap : Math.max(this.gap, Math.min(this.wide * 0.06, s * 0.35));
    const total = s * C.boxes + this.gap * (C.boxes - 1);
    const start = this.band + (this.long - this.band * 2 - total) / 2 + i * (s + this.gap);
    const from = side === 0 ? edge : this.wide - edge - s;
    const a = this.turn(start, from), b = this.turn(start + s, from + s);
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: s, h: s };
  }

  boxAt(side: Side, x: number, y: number): number {
    for (let i = 0; i < C.boxes; i++) {
      const b = this.box(side, i);
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return i;
    }
    return -1;
  }

  /** Either side, whichever box this is in. */
  anyBoxAt(x: number, y: number): { side: Side; box: number } | null {
    for (const side of [0, 1] as const) {
      const box = this.boxAt(side, x, y);
      if (box >= 0) return { side, box };
    }
    return null;
  }

  /** The space between the two sides' boxes, where the shots go. */
  field(): Rect {
    const a = this.box(0, 0), b = this.box(1, C.boxes - 1), g = this.gap;
    if (this.facing) {
      const last = this.box(0, C.boxes - 1), top = this.box(1, 0);
      return { x: a.x - g, y: top.y + top.h + g, w: last.x + last.w - a.x + g * 2, h: a.y - top.y - top.h - g * 2 };
    }
    return { x: a.x + a.w + g, y: a.y - g, w: b.x - a.x - a.w - g * 2, h: b.y + b.h - a.y + g * 2 };
  }
}
