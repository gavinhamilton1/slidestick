import { CONFIG } from '../config';
import { columnOf, rowOf } from './world';

/**
 * Where every square is on the screen. Usually they are all the same size. On a
 * screen too small for the printed pieces, the squares the chosen piece can
 * reach grow and the rest squash up around them, so the whole board stays in view.
 */

const B = CONFIG.bedrock, Z = B.zoom;
/** A full size square is this big in the units things are drawn in. */
export const SQUARE = 34;

export interface Spot { x: number; y: number }
export interface Focus {
  /** The chosen piece's square. */
  at: number;
  /** The squares it can use now. */
  reach: Iterable<number>;
  /** Where that piece or finger is on the canvas, in pixels. Its square opens up there. */
  over: Spot | null;
  /** A printed piece is standing on the square, so it has to be the piece's full size. */
  printed: boolean;
  /** It is about to move, so its square can sit a little to one side to give the others room. */
  leaving: boolean;
}

interface Axis { start: number; sizes: number[] }

/** One direction: how wide each line of squares is, along `length` pixels. */
export function squashAxis(
  length: number, count: number, even: number, piece: number, small: number, least: number,
  at: number, wanted: ReadonlySet<number>, over: number | null, printed: boolean,
  leaving = false,
): Axis {
  const plain = { start: (length - even * count) / 2, sizes: Array<number>(count).fill(even) };
  const tiny = Math.min(small, even);
  const others = wanted.size - 1, few = count - wanted.size;
  const share = Math.min(piece, (length - tiny * few) / wanted.size);
  if (!printed && share <= even * 1.02) return plain;
  const mine = printed ? Math.min(piece, length - tiny * (count - 1)) : share;
  const min = others > 0 ? Math.min(share, least, (length - mine - tiny * few) / others) : 0;

  const before = [0, 0], after = [0, 0]; // squares wanted and not, on each side
  for (let i = 0; i < count; i++) if (i !== at) (i < at ? before : after)[wanted.has(i) ? 0 : 1]!++;
  const need = ([w, f]: number[]) => w! * min + f! * tiny;
  const asked = over ?? plain.start + (at + 0.5) * even;
  let middle = Math.max(need(before) + mine / 2, Math.min(length - need(after) - mine / 2, asked));

  const fill = ([w, f]: number[], room: number) => {
    const big = w! > 0 ? Math.min(piece, (room - f! * tiny) / w!) : 0;
    const rest = f! > 0 ? Math.min(even, (room - w! * big) / f!) : 0;
    return { big, rest, used: w! * big + f! * rest };
  };
  let left = fill(before, middle - mine / 2), right = fill(after, length - middle - mine / 2);
  if (leaving) {
    // Use up any gap at the edge of the screen, if there are squares that could do with it.
    const spare = [middle - mine / 2 - left.used, length - middle - mine / 2 - right.used] as const;
    const short = ({ big }: { big: number }, [w]: number[]) => (piece - big) * w!;
    middle += Math.min(spare[1], short(left, before), mine / 2) - Math.min(spare[0], short(right, after), mine / 2);
    left = fill(before, middle - mine / 2);
    right = fill(after, length - middle - mine / 2);
  }
  const sizes = plain.sizes.map((_, i) => {
    if (i === at) return mine;
    const side = i < at ? left : right;
    return wanted.has(i) ? side.big : side.rest;
  });
  return { start: middle - mine / 2 - left.used, sizes };
}

export class BoardLayout {
  readonly wide: boolean;
  /** Pixels to a drawing unit. */
  readonly scale: number;
  /** A side of a square when they are all the same, in pixels. */
  readonly even: number;
  private across: Axis;
  private down: Axis;
  private target: [Axis, Axis];

  constructor(readonly width: number, readonly height: number, readonly pxPerMm: number) {
    this.wide = width >= height; // the board lies on its side on a wide screen
    const [nx, ny] = this.counts;
    this.even = Math.max(1, Math.min(width / (nx + 0.4), height / (ny + 0.4)));
    this.scale = this.even / SQUARE;
    this.target = this.plan(null);
    [this.across, this.down] = this.target;
  }

  private get counts(): [number, number] {
    return this.wide ? [B.rows, B.columns] : [B.columns, B.rows];
  }

  /** Whether the printed pieces fit without any help. */
  get roomy(): boolean {
    return this.even >= Z.pieceMm * this.pxPerMm;
  }

  private plan(focus: Focus | null): [Axis, Axis] {
    const [nx, ny] = this.counts;
    const plain = (length: number, n: number): Axis => (
      { start: (length - n * this.even) / 2, sizes: Array<number>(n).fill(this.even) });
    if (!focus || this.roomy) return [plain(this.width, nx), plain(this.height, ny)];
    const cells = [focus.at, ...focus.reach].map((c) => this.lines(c));
    const at = this.lines(focus.at), mm = this.pxPerMm;
    const axis = (length: number, n: number, k: 0 | 1, over: number | null) => squashAxis(
      length, n, this.even, Z.pieceMm * mm, Z.smallMm * mm, Z.reachMm * mm,
      at[k], new Set(cells.map((c) => c[k])), over, focus.printed, focus.leaving);
    return [axis(this.width, nx, 0, focus.over?.x ?? null), axis(this.height, ny, 1, focus.over?.y ?? null)];
  }

  aim(focus: Focus | null): void {
    this.target = this.plan(focus);
  }

  /** Moves towards where it is aimed. `k` is how much of the way, up to 1. */
  update(k: number): void {
    const ease = (from: Axis, to: Axis): Axis => ({
      start: from.start + (to.start - from.start) * k,
      sizes: from.sizes.map((s, i) => s + (to.sizes[i]! - s) * k),
    });
    [this.across, this.down] = [ease(this.across, this.target[0]), ease(this.down, this.target[1])];
  }

  /** How far along the screen and how far down a square is, counted in squares. */
  lines(cell: number): [number, number] {
    const c = columnOf(cell), r = rowOf(cell);
    return this.wide ? [B.rows - 1 - r, c] : [c, r];
  }

  /** The square next to this one on the screen, or -1. */
  beside(cell: number, dx: number, dy: number): number {
    const [x, y] = this.lines(cell);
    return this.cellOn(x + dx, y + dy);
  }

  private cellOn(x: number, y: number): number {
    const [nx, ny] = this.counts;
    if (x < 0 || y < 0 || x >= nx || y >= ny) return -1;
    const [c, r] = this.wide ? [y, B.rows - 1 - x] : [x, y];
    return r * B.columns + c;
  }

  /** A square's middle and size, in drawing units. */
  box(cell: number): { x: number; y: number; w: number; h: number } {
    const [i, j] = this.lines(cell);
    const along = ({ start, sizes }: Axis, n: number) => {
      let p = start;
      for (let k = 0; k < n; k++) p += sizes[k]!;
      return [(p + sizes[n]! / 2) / this.scale, sizes[n]! / this.scale] as const;
    };
    const [x, w] = along(this.across, i), [y, h] = along(this.down, j);
    return { x, y, w, h };
  }

  middle(cell: number): Spot {
    const { x, y } = this.box(cell);
    return { x, y };
  }

  /** The square at a point on the canvas, in pixels, or -1. */
  cellAt(px: number, py: number): number {
    const find = ({ start, sizes }: Axis, p: number) => {
      let q = start;
      if (p < q) return -1;
      for (let i = 0; i < sizes.length; i++) if (p < (q += sizes[i]!)) return i;
      return -1;
    };
    return this.cellOn(find(this.across, px), find(this.down, py));
  }

  /** All the board, in drawing units. */
  get whole(): { x: number; y: number; w: number; h: number } {
    const sum = (a: Axis) => a.sizes.reduce((t, s) => t + s, 0) / this.scale;
    return { x: this.across.start / this.scale, y: this.down.start / this.scale, w: sum(this.across), h: sum(this.down) };
  }
}

