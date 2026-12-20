import { CONFIG } from '../config';
import { drawEffects } from '../duel/render';
import { drawIcon, SIDE_COLOURS } from '../ember/render';
import type { Effects } from '../game/effects';
import {
  BEACON_AT, CELLS, columnOf, isBeacon, rowOf, type BedrockWorld, type Block, type Side,
} from './world';

/**
 * The plain test board, seen from straight above. Lighter ground is higher, and
 * the number says how high. Detailed graphics come once the rules are settled.
 */

const B = CONFIG.bedrock;
const TAU = Math.PI * 2;
const FONT = 'system-ui, sans-serif';
/** A square on the board is this big in the units things are drawn in. */
export const SQUARE = 34;
const GOOD = '#7ee0a1', BAD = '#ff6b6b', GOLD = '#ffd166', CRYSTAL = '#8df3ff';
export const BLOCK_COLOURS: Record<Block, readonly [number, number, number]> = {
  earth: [105, 60, 33], wood: [32, 62, 42], stone: [215, 10, 46], crystal: [188, 85, 62],
}; // hue, saturation and lightness

export interface Spot { x: number; y: number }

/** Where everything is on the page. The board lies on its side on a wide screen. */
export class BoardLayout {
  readonly wide: boolean;
  readonly scale: number;
  readonly left: number;
  readonly top: number;
  constructor(readonly width: number, readonly height: number) {
    this.wide = width >= height;
    const [across, down] = this.wide ? [B.rows, B.columns] : [B.columns, B.rows];
    this.scale = Math.max(0.1, Math.min(width / (across + 0.4), height / (down + 0.4)) / SQUARE);
    this.left = (width - across * SQUARE * this.scale) / 2;
    this.top = (height - down * SQUARE * this.scale) / 2;
  }
  /** The middle of a square, in drawing units. */
  middle(cell: number): Spot {
    const c = columnOf(cell), r = rowOf(cell);
    const [x, y] = this.wide ? [B.rows - 1 - r, c] : [c, r];
    return { x: (x + 0.5) * SQUARE, y: (y + 0.5) * SQUARE };
  }
  /** The square at a point on the canvas, or -1. */
  cellAt(px: number, py: number): number {
    const x = Math.floor((px - this.left) / this.scale / SQUARE);
    const y = Math.floor((py - this.top) / this.scale / SQUARE);
    const [c, r] = this.wide ? [y, B.rows - 1 - x] : [x, y];
    return c < 0 || r < 0 || c >= B.columns || r >= B.rows ? -1 : r * B.columns + c;
  }
}

export type Mark =
  | { kind: 'go' }
  | { kind: 'do'; colour: string; text?: string } // something to dig, build on or use
  | { kind: 'attack'; text: string }
  | { kind: 'hint'; text: string };
export interface Floating { text: string; at: Spot; age: number; colour: string }

export interface BedrockView {
  clock: number;
  shown: readonly Spot[];
  marks: ReadonlyMap<number, Mark>;
  selected: number | null;
  ready: ReadonlySet<number>;
  danger: ReadonlySet<number>;
  floating: readonly Floating[];
}

const hsl = ([h, s, l]: readonly [number, number, number], light = 0, alpha = 1) =>
  `hsl(${h} ${s}% ${l + light}% / ${alpha})`;

export function drawBedrock(
  ctx: CanvasRenderingContext2D, layout: BoardLayout, world: BedrockWorld, fx: Effects, view: BedrockView,
): void {
  const { width, height, left, top, scale } = layout;
  const day = Math.min(1, (world.state.turnNumber - 1) / (B.days * 2));
  ctx.fillStyle = '#0b0f1b';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(left, top);
  ctx.scale(scale, scale);
  if (fx.shake > 0 && !fx.reducedMotion) {
    ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = ctx.lineCap = 'round';
  for (let cell = 0; cell < CELLS; cell++) drawSquare(ctx, layout, world, cell, view);
  drawShadows(ctx, layout, world, day);
  for (const side of [0, 1] as const) drawBeacon(ctx, layout, world, side, view);
  view.marks.forEach((m, cell) => { if (m.kind !== 'attack') drawMark(ctx, layout.middle(cell), m); });
  world.state.pieces.forEach((p, id) => { if (p.at >= 0) drawPiece(ctx, world, id, view); });
  view.marks.forEach((m, cell) => { if (m.kind === 'attack') drawMark(ctx, layout.middle(cell), m); });
  drawEffects(ctx, fx);
  for (const f of view.floating) {
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1.4);
    label(ctx, f.text, f.at.x, f.at.y - 8 - f.age * 12, 8, f.colour);
  }
  ctx.globalAlpha = 1;
  // Warm at both ends of the day, and dark by the end.
  const [w, h] = layout.wide ? [B.rows * SQUARE, B.columns * SQUARE] : [B.columns * SQUARE, B.rows * SQUARE];
  const warm = Math.abs(day - 0.45) / 0.55;
  ctx.fillStyle = `rgba(255, 120, 40, ${0.13 * warm * warm})`;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = `rgba(8, 12, 50, ${0.4 * Math.max(0, (day - 0.75) / 0.25)})`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour: string): void {
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.lineWidth = size / 4;
  ctx.strokeStyle = 'rgba(5, 8, 18, 0.9)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

function gem(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha = 1): void {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = CRYSTAL;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) ctx.lineTo(x + r * Math.sin((i * TAU) / 6), y - r * Math.cos((i * TAU) / 6));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y);
  ctx.lineTo(x - r * 0.87, y + r * 0.5);
  ctx.lineTo(x - r * 0.87, y - r * 0.5);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawSquare(
  ctx: CanvasRenderingContext2D, layout: BoardLayout, world: BedrockWorld, cell: number, view: BedrockView,
): void {
  const { x, y } = layout.middle(cell), half = SQUARE / 2;
  const column = world.state.cells[cell]!, top = column.at(-1), high = column.length;
  ctx.fillStyle = top ? hsl(BLOCK_COLOURS[top], (high - 2) * 7) : '#1b1a20';
  ctx.fillRect(x - half, y - half, SQUARE, SQUARE);
  // A few flecks, so the materials don't rely on colour alone.
  if (top) {
    ctx.fillStyle = ctx.strokeStyle = hsl(BLOCK_COLOURS[top], (high - 2) * 7 - 9);
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const u = ((cell * 37 + i * 53) % 28) - 14, v = ((cell * 61 + i * 29) % 28) - 14;
      if (top === 'earth') ctx.fillRect(x + u, y + v, 2.4, 2.4);
      else if (top === 'wood') ctx.strokeRect(x - half + 3 + i * 2.8, y - half + 3 + i * 2.8, SQUARE - 6 - i * 5.6, SQUARE - 6 - i * 5.6);
      else if (top === 'stone') ctx.fillRect(x + u * 0.8 - 3, y + v, 7, 1.2);
    }
  }
  if (world.state.cracked[cell]) {
    ctx.strokeStyle = '#14161d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const [dx, dy] of [[-14, -11], [-4, -3], [-7, 5], [4, 4], [13, 13]] as const) ctx.lineTo(x + dx, y + dy);
    ctx.moveTo(x - 4, y - 3);
    ctx.lineTo(x + 8, y - 12);
    ctx.stroke();
  }
  if (top === 'crystal') gem(ctx, x, y, 10);
  else if (column.includes('crystal')) {
    // Buried, but it shines through.
    const beat = 0.6 + 0.2 * Math.sin(view.clock * 2.5 + cell);
    ctx.strokeStyle = CRYSTAL;
    ctx.globalAlpha = beat;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(x - half + 3, y - half + 3, SQUARE - 6, SQUARE - 6);
    ctx.setLineDash([]);
    gem(ctx, x, y, 5, beat);
  }
  ctx.strokeStyle = 'rgba(5, 8, 18, 0.45)';
  ctx.lineWidth = 0.6;
  ctx.strokeRect(x - half, y - half, SQUARE, SQUARE);
  if (!isBeacon(cell)) label(ctx, String(high), x, y - half + 4.2, 5.5, '#eef3ff');
}

/** Higher squares throw a shadow that moves and grows through the day. */
function drawShadows(ctx: CanvasRenderingContext2D, layout: BoardLayout, world: BedrockWorld, day: number): void {
  const slant = (day - 0.5) * 2; // the sun goes from left to right
  const half = SQUARE / 2;
  for (let cell = 0; cell < CELLS; cell++) {
    const { x, y } = layout.middle(cell);
    for (const [dx, dy, lean] of [[-1, 0, -slant], [1, 0, slant], [0, -1, 0.35]] as const) {
      const from = layout.cellAt(
        layout.left + (x + dx * SQUARE) * layout.scale, layout.top + (y + dy * SQUARE) * layout.scale);
      if (from < 0 || lean <= 0) continue;
      const drop = world.height(from) - world.height(cell);
      if (drop <= 0) continue;
      const long = Math.min(SQUARE, drop * (2.5 + 7 * lean));
      ctx.fillStyle = 'rgba(4, 6, 16, 0.38)';
      if (dy !== 0) ctx.fillRect(x - half, y - half, SQUARE, long);
      else ctx.fillRect(dx < 0 ? x - half : x + half - long, y - half, long, SQUARE);
    }
    // A bright edge where the ground drops away.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    const below = layout.cellAt(layout.left + x * layout.scale, layout.top + (y + SQUARE) * layout.scale);
    if (below >= 0 && world.height(below) < world.height(cell)) {
      ctx.beginPath();
      ctx.moveTo(x - half + 1, y + half - 1);
      ctx.lineTo(x + half - 1, y + half - 1);
      ctx.stroke();
    }
  }
}

function drawBeacon(
  ctx: CanvasRenderingContext2D, layout: BoardLayout, world: BedrockWorld, side: Side, view: BedrockView,
): void {
  const { beacons, goals } = world.state, { base, crystals } = beacons[side], goal = goals[side];
  const { x, y } = layout.middle(BEACON_AT[side]), half = SQUARE / 2;
  ctx.fillStyle = '#12182a';
  ctx.fillRect(x - half, y - half, SQUARE, SQUARE);
  ctx.strokeStyle = SIDE_COLOURS[side];
  for (let i = 0; i < base; i++) { // one step for every block it stands on
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x - half + 1.5 + i * 2.6, y - half + 1.5 + i * 2.6, SQUARE - 3 - i * 5.2, SQUARE - 3 - i * 5.2);
  }
  if (crystals > 0) {
    const r = 14 + 2 * Math.sin(view.clock * 3) + crystals * 4;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(141, 243, 255, 0.7)');
    g.addColorStop(1, 'rgba(141, 243, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < goal; i++) {
    const a = (i / goal) * TAU;
    gem(ctx, x + 6 * Math.sin(a), y - 6 * Math.cos(a), 4.4, i < crystals ? 1 : 0.16);
  }
}

function drawMark(ctx: CanvasRenderingContext2D, { x, y }: Spot, m: Mark): void {
  const half = SQUARE / 2;
  if (m.kind === 'go') {
    ctx.fillStyle = GOOD;
    ctx.globalAlpha = 0.3;
    ctx.fillRect(x - half + 1, y - half + 1, SQUARE - 2, SQUARE - 2);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(5, 8, 18, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, TAU);
    ctx.fill();
    ctx.stroke();
    return;
  }
  const colour = m.kind === 'attack' ? BAD : m.kind === 'hint' ? GOLD : m.colour;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(x - half + 2, y - half + 2, SQUARE - 4, SQUARE - 4);
  const text = m.text ?? '';
  if (text) label(ctx, text, x, m.kind === 'attack' ? y - half + 6 : y + half - 6.5, m.kind === 'attack' ? 8 : 6, colour);
}

const HEART = new Path2D('M0 3.2 C-4.6 -0.4 -3.2 -3.6 -1.6 -3.6 C-0.7 -3.6 0 -2.9 0 -2.2 C0 -2.9 0.7 -3.6 1.6 -3.6 C3.2 -3.6 4.6 -0.4 0 3.2 Z');

function drawPiece(ctx: CanvasRenderingContext2D, world: BedrockWorld, id: number, view: BedrockView): void {
  const p = world.state.pieces[id]!, { x, y } = view.shown[id]!;
  const colour = SIDE_COLOURS[p.side], half = SQUARE / 2, r = 11.5;
  if (p.crystal) {
    const g = ctx.createRadialGradient(x, y, r * 0.8, x, y, half + 5);
    g.addColorStop(0, 'rgba(141, 243, 255, 0.95)');
    g.addColorStop(1, 'rgba(141, 243, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - half - 5, y - half - 5, SQUARE + 10, SQUARE + 10);
  }
  ctx.fillStyle = 'rgba(4, 6, 16, 0.45)';
  ctx.beginPath();
  ctx.arc(x + 1.2, y + 1.8, r + 0.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#111827';
  ctx.strokeStyle = colour;
  ctx.lineWidth = view.selected === id ? 2.6 : 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.globalAlpha = 0.3;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.stroke();
  if (view.ready.has(id) || view.danger.has(id)) {
    const beat = fxBeat(view.clock, view.danger.has(id) ? 9 : 4);
    ctx.strokeStyle = view.danger.has(id) ? BAD : colour;
    ctx.globalAlpha = beat;
    ctx.lineWidth = view.danger.has(id) ? 2 : 1.1;
    ctx.beginPath();
    ctx.arc(x, y, r + 2.6, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.72, 0.72);
  ctx.fillStyle = '#eef3ff';
  drawIcon(ctx, p.kind);
  ctx.restore();
  // A heart in each corner of the square, so they can be seen round a real piece.
  const hearts = B.life / 2, out = half - 4.4;
  for (let i = 0; i < hearts; i++) {
    const left = p.life - i * 2;
    ctx.save();
    ctx.translate(x + (i % 2 ? out : -out), y + (i < 2 ? -out : out));
    ctx.fillStyle = '#0b0f1b';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 0.7;
    ctx.fill(HEART);
    if (left > 0) {
      if (left === 1) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-5, -5, 5, 10);
        ctx.clip();
      }
      ctx.fillStyle = '#ff4d5e';
      ctx.fill(HEART);
      if (left === 1) ctx.restore();
    }
    ctx.stroke(HEART);
    ctx.restore();
  }
  label(ctx, String(world.height(p.at)), x, y - half + 4.2, 5.5, '#eef3ff');
  if (p.kind === 'dragon' && p.rest > 0) label(ctx, 'resting', x, y + r + 1.4, 4.4, GOLD);
}

const fxBeat = (clock: number, speed: number) => 0.55 + 0.4 * Math.sin(clock * speed);
