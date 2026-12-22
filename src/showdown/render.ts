import { CONFIG } from '../config';
import { drawEffects } from '../duel/render';
import { drawIcon, SIDE_COLOURS } from '../ember/render';
import type { Effects } from '../game/effects';
import { KIND_NAMES, seeded, teamOf, type Round, type ShowdownWorld, type Side } from './world';

/**
 * Each side's three boxes face each other across the field, where the lines
 * are drawn. Teal's way to Orange's crystal runs along the top and Orange's
 * way to Teal's crystal along the bottom. Units are CSS pixels.
 */

const S = CONFIG.showdown;
const TAU = Math.PI * 2;
const FONT = 'system-ui, sans-serif';
const GOOD = '#7ee0a1', BAD = '#ff6b6b', GOLD = '#ffd166', CRYSTAL = '#8df3ff';

export interface Spot { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }

/**
 * Where everything goes on a screen of this size. The boxes go down each
 * side, or along the top and bottom with the players facing each other,
 * whichever makes them bigger.
 */
export class ShowdownLayout {
  readonly size: number; // of a box
  readonly band: number; // how wide each way to a crystal is
  readonly gap: number;
  /** Teal's boxes along the bottom and Orange's along the top. */
  readonly facing: boolean;

  /** `upright` has the players face each other on a tall screen even if the boxes would be no bigger, or on any screen. */
  constructor(readonly width: number, readonly height: number, wanted: number, upright: boolean | 'always' = false) {
    const short = Math.min(width, height);
    this.band = Math.max(34, Math.min(70, short * 0.12));
    this.gap = Math.max(6, Math.min(16, short * 0.02));
    const fits = (along: number, across: number) => Math.max(10, Math.min(wanted,
      (along - this.band * 2 - this.gap * 4) / S.boxes, // three boxes in a line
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
    const total = s * S.boxes + this.gap * (S.boxes - 1);
    const start = this.band + (this.long - this.band * 2 - total) / 2 + i * (s + this.gap);
    const from = side === 0 ? edge : this.wide - edge - s;
    const a = this.turn(start, from), b = this.turn(start + s, from + s);
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: s, h: s };
  }

  boxAt(side: Side, x: number, y: number): number {
    for (let i = 0; i < S.boxes; i++) {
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

  /** Where a side's line leaves from, or arrives at, one of its boxes. */
  port(side: Side, i: number): Spot {
    const b = this.box(side, i);
    if (this.facing) return { x: b.x + b.w / 2, y: side === 0 ? b.y : b.y + b.h };
    return { x: side === 0 ? b.x + b.w : b.x, y: b.y + b.h / 2 };
  }

  /** The space between the two sides' boxes, where the lines go. */
  field(): Rect {
    const a = this.box(0, 0), b = this.box(1, S.boxes - 1), g = this.gap;
    if (this.facing) {
      const last = this.box(0, S.boxes - 1), top = this.box(1, 0);
      return { x: a.x - g, y: top.y + top.h + g, w: last.x + last.w - a.x + g * 2, h: a.y - top.y - top.h - g * 2 };
    }
    return { x: a.x + a.w + g, y: a.y - g, w: b.x - a.x - a.w - g * 2, h: b.y + b.h - a.y + g * 2 };
  }

  /** The strip that a side's way to the other side's crystal runs along. */
  way(side: Side): Rect {
    const r0 = this.turn(0, 0), r1 = this.turn(this.band, this.wide);
    const strip = { x: Math.min(r0.x, r1.x), y: Math.min(r0.y, r1.y), w: Math.abs(r1.x - r0.x), h: Math.abs(r1.y - r0.y) };
    // Teal's runs along the top, or down the right when facing, and Orange's opposite.
    if (this.facing) return { ...strip, x: side === 0 ? this.width - this.band : 0 };
    return { ...strip, y: side === 0 ? 0 : this.height - this.band };
  }

  /** Which way a side's pieces go along their way. */
  forward(side: Side): Spot {
    if (this.facing) return { x: 0, y: side === 0 ? -1 : 1 };
    return { x: side === 0 ? 1 : -1, y: 0 };
  }

  /** The way along to the crystal: the start is step 0 and the crystal is the last. */
  step(side: Side, n: number): Spot {
    const w = this.way(side), f = this.forward(side);
    const length = this.facing ? w.h : w.w;
    // Room at the start for three pieces side by side.
    const from = this.band * 1.4, to = length - this.band * 1.5;
    const along = from + ((to - from) * n) / S.steps - length / 2;
    return { x: w.x + w.w / 2 + f.x * along, y: w.y + w.h / 2 + f.y * along };
  }

  /** Each side's own crystal, at the far end of the other side's way. */
  crystal(side: Side): Spot {
    const enemy: Side = side === 0 ? 1 : 0;
    const w = this.way(enemy), f = this.forward(enemy);
    const half = (this.facing ? w.h : w.w) / 2 - this.band * 0.55;
    return { x: w.x + w.w / 2 + f.x * half, y: w.y + w.h / 2 + f.y * half };
  }
}

/** What a side has in its boxes. */
export interface Held { id: number | null; box: number; hidden: boolean; locked: boolean }
export interface Floating { text: string; at: Spot; age: number; colour: string }
export interface ShowdownView {
  clock: number;
  held: [Held | null, Held | null];
  /** The round whose lines are being drawn or shown, and how far along they are, from 0 to 1. */
  round: Round | null;
  drawn: number;
  floating: readonly Floating[];
  /** Boxes a side can use now, lit up. */
  open: [boolean, boolean];
}

export function drawShowdown(
  ctx: CanvasRenderingContext2D, layout: ShowdownLayout, world: ShowdownWorld, fx: Effects, view: ShowdownView,
): void {
  const { width, height } = layout;
  ctx.fillStyle = '#0b0f1b';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  if (fx.shake > 0 && !fx.reducedMotion) {
    ctx.translate((Math.random() - 0.5) * fx.shake * 3, (Math.random() - 0.5) * fx.shake * 3);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const side of [0, 1] as const) drawWay(ctx, layout, world, side, view.clock);
  drawField(ctx, layout);
  if (view.round) drawLines(ctx, layout, view.round, view.drawn);
  for (const side of [0, 1] as const) {
    for (let i = 0; i < S.boxes; i++) drawBox(ctx, layout, world, side, i, view);
  }
  for (const f of view.floating) {
    const t = f.age / 1.6;
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.fillStyle = f.colour;
    ctx.font = `800 ${Math.round(layout.size * 0.26)}px ${FONT}`;
    ctx.fillText(f.text, f.at.x, f.at.y - layout.size * (0.2 + t * 0.4));
  }
  ctx.globalAlpha = 1;
  drawEffects(ctx, fx);
  ctx.restore();
}

function drawField(ctx: CanvasRenderingContext2D, layout: ShowdownLayout): void {
  const f = layout.field();
  ctx.fillStyle = '#0f1628';
  ctx.beginPath();
  ctx.roundRect(f.x, f.y, f.w, f.h, 12);
  ctx.fill();
}

/** A wandering path from one box to another, the same every time for the same round. */
function path(layout: ShowdownLayout, round: number, side: Side, from: number, to: number): Spot[] {
  const random = seeded(round * 31 + side * 7 + from + 1);
  const a = layout.port(side, from), b = layout.port(side === 0 ? 1 : 0, to);
  const f = layout.field();
  // A short field gets gentler bends, so the lines don't zigzag.
  const wobble = Math.min(layout.size * 1.1, (layout.facing ? f.h : f.w) * 0.9);
  const knots: Spot[] = [a];
  const turns = 3;
  for (let k = 1; k <= turns; k++) {
    const t = k / (turns + 1), off = (random() - 0.5) * wobble * 2;
    const x = a.x + (b.x - a.x) * t + (layout.facing ? off : 0), y = a.y + (b.y - a.y) * t + (layout.facing ? 0 : off);
    knots.push({ x: Math.max(f.x, Math.min(f.x + f.w, x)), y: Math.max(f.y, Math.min(f.y + f.h, y)) });
  }
  knots.push(b);
  // Smooth it out with a curve through the knots.
  const out: Spot[] = [];
  for (let k = 0; k < knots.length - 1; k++) {
    const p0 = knots[Math.max(0, k - 1)]!, p1 = knots[k]!, p2 = knots[k + 1]!, p3 = knots[Math.min(knots.length - 1, k + 2)]!;
    for (let j = 0; j < 16; j++) {
      const t = j / 16, t2 = t * t, t3 = t2 * t;
      const f = (u0: number, u1: number, u2: number, u3: number) =>
        0.5 * (2 * u1 + (-u0 + u2) * t + (2 * u0 - 5 * u1 + 4 * u2 - u3) * t2 + (-u0 + 3 * u1 - 3 * u2 + u3) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push(b);
  return out;
}

function drawLines(ctx: CanvasRenderingContext2D, layout: ShowdownLayout, round: Round, drawn: number): void {
  const n = layout.size;
  for (const pass of [false, true]) {
    for (const side of [0, 1] as const) {
      round.lines[side].forEach((to, from) => {
        const mine = from === round.picks[side].box;
        if (mine !== pass) return;
        const points = path(layout, round.picks[0].id * 13 + round.picks[1].id + round.lines[0][0]! * 3, side, from, to);
        const upto = Math.max(1, Math.floor(points.length * Math.min(1, drawn)));
        const done = drawn >= 1;
        const hit = done && mine && round.hits[side];
        ctx.strokeStyle = hit ? '#ffffff' : SIDE_COLOURS[side];
        ctx.globalAlpha = mine ? 1 : 0.28;
        ctx.lineWidth = mine ? Math.max(4, n * 0.045) : Math.max(2, n * 0.02);
        if (mine && round.sure[side]) ctx.setLineDash([n * 0.08, n * 0.06]);
        ctx.beginPath();
        points.slice(0, upto).forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
        ctx.setLineDash([]);
        if (mine && !done) {
          const tip = points[upto - 1]!;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(tip.x, tip.y, Math.max(4, n * 0.04), 0, TAU);
          ctx.fill();
        }
      });
    }
  }
  ctx.globalAlpha = 1;
}

function drawBox(
  ctx: CanvasRenderingContext2D, layout: ShowdownLayout, world: ShowdownWorld, side: Side, i: number, view: ShowdownView,
): void {
  const b = layout.box(side, i), s = layout.size;
  const held = view.held[side];
  const here = held && held.box === i ? held : null;
  const round = view.round, done = view.drawn >= 1;
  const target = round && done && round.hits[side === 0 ? 1 : 0] && round.picks[side].box === i;
  ctx.fillStyle = here ? '#1c2742' : '#121a2e';
  ctx.strokeStyle = SIDE_COLOURS[side];
  ctx.lineWidth = here ? Math.max(3, s * 0.035) : Math.max(1.5, s * 0.015);
  ctx.globalAlpha = view.open[side] || here ? 1 : 0.5;
  if (view.open[side] && !here) ctx.globalAlpha = 0.65 + 0.3 * Math.sin(view.clock * 3 + i);
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, s * 0.1);
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (target) {
    ctx.strokeStyle = BAD;
    ctx.lineWidth = Math.max(4, s * 0.05);
    ctx.stroke();
  }
  const mx = b.x + b.w / 2, my = b.y + b.h / 2;
  if (!here) {
    ctx.fillStyle = '#2a3654';
    ctx.font = `800 ${Math.round(s * 0.3)}px ${FONT}`;
    ctx.fillText(`${i + 1}`, mx, my);
    return;
  }
  if (here.hidden || here.id === null) {
    ctx.fillStyle = SIDE_COLOURS[side];
    ctx.font = `800 ${Math.round(s * (here.hidden ? 0.42 : 0.16))}px ${FONT}`;
    ctx.fillText(here.hidden ? '?' : 'Choose', mx, my);
    return;
  }
  const p = world.state.pieces[here.id]!;
  ctx.save();
  ctx.translate(mx, my - s * 0.1);
  ctx.scale(s / 52, s / 52);
  ctx.fillStyle = SIDE_COLOURS[side];
  drawIcon(ctx, p.kind);
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(Math.max(10, s * 0.11))}px ${FONT}`;
  ctx.fillText(KIND_NAMES[p.kind], mx, b.y + s * 0.13);
  const w = s * 0.7, h = Math.max(6, s * 0.08);
  bar(ctx, mx - w / 2, b.y + s * 0.74, w, h, p.defence, p.max, s);
  if (!here.locked) {
    // Holding, but not long enough yet.
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.5 + 0.4 * Math.sin(view.clock * 8);
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8);
    ctx.globalAlpha = 1;
  }
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, now: number, max: number, s: number): void {
  ctx.fillStyle = '#05070d';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  const k = Math.max(0, now / max);
  ctx.fillStyle = k > 0.5 ? GOOD : k > 0.25 ? GOLD : BAD;
  if (k > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * k), h, h / 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(Math.max(10, s * 0.1))}px ${FONT}`;
  ctx.fillText(`${Math.max(0, now)}`, x + w / 2, y + h + s * 0.07);
}

function gem(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, glow: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = CRYSTAL;
  ctx.shadowBlur = r * glow;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.7, -r * 0.2);
  ctx.lineTo(r * 0.45, r);
  ctx.lineTo(-r * 0.45, r);
  ctx.lineTo(-r * 0.7, -r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

/** A side's way to the other side's crystal, with its pieces on their steps. */
function drawWay(ctx: CanvasRenderingContext2D, layout: ShowdownLayout, world: ShowdownWorld, side: Side, clock: number): void {
  const band = layout.band, colour = SIDE_COLOURS[side];
  const enemy: Side = side === 0 ? 1 : 0;
  const strip = layout.way(side), forward = layout.forward(side);
  ctx.fillStyle = '#10182c';
  ctx.fillRect(strip.x, strip.y, strip.w, strip.h);
  // The other side's crystal, guarded.
  const c = layout.crystal(enemy);
  const guarded = world.alive(teamOf(enemy)[1]!);
  gem(ctx, c.x, c.y, band * 0.32, SIDE_COLOURS[enemy], guarded ? 0.6 + 0.3 * Math.sin(clock * 2) : 0.2);
  const r = band * 0.11;
  for (let n = 0; n <= S.steps; n++) {
    const p = layout.step(side, n);
    ctx.fillStyle = n === S.steps ? GOLD : '#2a3654';
    ctx.beginPath();
    ctx.arc(p.x, p.y, n === S.steps ? r * 1.5 : r, 0, TAU);
    ctx.fill();
  }
  const ids = teamOf(side).filter((id) => world.alive(id) && world.state.pieces[id]!.kind !== 'guard');
  const at = new Map<number, number[]>();
  for (const id of ids) at.set(world.state.pieces[id]!.steps, [...(at.get(world.state.pieces[id]!.steps) ?? []), id]);
  at.forEach((group, n) => {
    const p = layout.step(side, n);
    group.forEach((id, k) => {
      const along = (k - (group.length - 1) / 2) * band * 0.66;
      const dx = forward.x * along, dy = forward.y * along;
      const kind = world.state.pieces[id]!.kind;
      ctx.fillStyle = '#0b0f1b';
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x + dx, p.y + dy, band * 0.3, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(p.x + dx, p.y + dy);
      ctx.scale(band / 70, band / 70);
      ctx.fillStyle = colour;
      drawIcon(ctx, kind);
      ctx.restore();
    });
  });
}
