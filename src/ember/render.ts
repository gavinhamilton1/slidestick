import { CONFIG } from '../config';
import { drawEffects } from '../duel/render';
import type { Effects } from '../game/effects';
import { KIND_NAMES, type EmberWorld, type Kind, type Point, type Side } from './world';

const E = CONFIG.ember;
const TAU = Math.PI * 2;
const FONT = 'system-ui, sans-serif';
export const SIDE_COLOURS = ['#35b6c9', '#f08a24'] as const;
const EMBER = '#ffd08a', HOT = '#ff5a36', GOOD = '#7ee0a1', EVEN = '#ffd166', BAD = '#ff6b6b';
const TOKEN = 15; // mm, about the size of a base

export interface EmberView {
  clock: number; // seconds
  reducedMotion: boolean;
  /** Where each piece is drawn, which eases towards where it is. */
  shown: readonly Point[];
  /** Pieces that need to be put back on their outline. */
  misplaced: ReadonlySet<number>;
  /** Show who can move. Off while the menu is open or the computer plays. */
  hints: boolean;
}

export function drawEmber(
  ctx: CanvasRenderingContext2D, pxPerMm: number, world: EmberWorld, fx: Effects, view: EmberView,
): void {
  ctx.save();
  ctx.scale(pxPerMm, pxPerMm);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (fx.shake > 0 && !fx.reducedMotion) {
    ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }
  drawGround(ctx, world);
  for (const f of world.state.fires) drawFire(ctx, f.from, f.to, view);
  if (world.state.ember.carrier === null) drawLooseEmber(ctx, world, view);
  if (world.move) drawReach(ctx, world);
  world.state.pieces.forEach((p, id) => { if (p.out === 0) drawPiece(ctx, world, id, view); });
  if (world.move && world.hasMoved) drawFight(ctx, world, world.move.id, view);
  drawEffects(ctx, fx);
  ctx.restore();
}

function circle(ctx: CanvasRenderingContext2D, p: Point, r: number): void {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, TAU);
}

function drawGround(ctx: CanvasRenderingContext2D, { width: w, height: h }: EmberWorld): void {
  const g = ctx.createRadialGradient(w / 2, h / 2, 5, w / 2, h / 2, w * 0.6);
  g.addColorStop(0, '#241a22');
  g.addColorStop(1, '#0b0f1b');
  ctx.fillStyle = g;
  ctx.fillRect(-5, -5, w + 10, h + 10);
  for (const side of [0, 1] as const) {
    const wall = side === 0 ? E.home : w - E.home;
    ctx.fillStyle = ctx.strokeStyle = SIDE_COLOURS[side];
    ctx.globalAlpha = 0.1;
    ctx.fillRect(side === 0 ? -5 : wall, -5, E.home + 5, h + 10);
    // Battlements along the castle wall.
    ctx.globalAlpha = 0.5;
    const tooth = h / 23, out = side === 0 ? 3 : -3;
    ctx.beginPath();
    ctx.moveTo(wall, 0);
    for (let i = 0; i < 23; i++) {
      const x = wall + (i % 2 ? out : 0);
      ctx.lineTo(x, i * tooth);
      ctx.lineTo(x, (i + 1) * tooth);
    }
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawFire(ctx: CanvasRenderingContext2D, from: Point, to: Point, view: EmberView): void {
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  ctx.strokeStyle = HOT;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = E.fireWidth * 1.2;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  const n = Math.max(2, Math.round(len / 4));
  for (let i = 0; i <= n; i++) {
    const k = i / n, t = view.reducedMotion ? 0 : view.clock * 5;
    const sway = Math.sin(i * 2.4 + t) * 2.2;
    const size = 2.6 + 1.1 * Math.sin(i * 1.7 + t * 1.3);
    const x = from.x + (to.x - from.x) * k + Math.sin(i * 5.1) * 3, y = from.y + (to.y - from.y) * k + Math.cos(i * 3.7) * 3;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = i % 2 ? HOT : '#ffa54d';
    ctx.beginPath();
    ctx.moveTo(x - size * 0.6, y);
    ctx.quadraticCurveTo(x - size * 0.5, y - size, x + sway * 0.4, y - size * 2.1);
    ctx.quadraticCurveTo(x + size * 0.7, y - size, x + size * 0.6, y);
    ctx.quadraticCurveTo(x, y + size * 0.8, x - size * 0.6, y);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGlow(ctx: CanvasRenderingContext2D, p: Point, r: number, view: EmberView): void {
  const beat = view.reducedMotion ? 1 : 1 + 0.08 * Math.sin(view.clock * 3);
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * beat);
  g.addColorStop(0, '#fff3d6');
  g.addColorStop(0.18, EMBER);
  g.addColorStop(0.4, 'rgba(255, 110, 50, 0.55)');
  g.addColorStop(1, 'rgba(255, 80, 40, 0)');
  ctx.fillStyle = g;
  circle(ctx, p, r * beat);
  ctx.fill();
}

function drawLooseEmber(ctx: CanvasRenderingContext2D, world: EmberWorld, view: EmberView): void {
  const { ember } = world.state;
  const soon = ember.fuse <= 2;
  ctx.strokeStyle = ctx.fillStyle = HOT;
  circle(ctx, ember, E.flareRadius);
  ctx.globalAlpha = soon ? 0.16 : 0.04;
  ctx.fill();
  ctx.globalAlpha = soon ? 0.9 : 0.3;
  ctx.lineWidth = soon ? 0.9 : 0.4;
  ctx.setLineDash([2.5, 3]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  drawGlow(ctx, ember, 13, view);
  // One light for every turn left before it flares.
  for (let i = 0; i < E.fuseTurns; i++) {
    const a = (i / E.fuseTurns) * TAU - Math.PI / 2;
    ctx.globalAlpha = i < ember.fuse ? 1 : 0.2;
    ctx.fillStyle = soon ? HOT : EMBER;
    circle(ctx, { x: ember.x + 15 * Math.cos(a), y: ember.y + 15 * Math.sin(a) }, 1.1);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawReach(ctx: CanvasRenderingContext2D, world: EmberWorld): void {
  const { id, from } = world.move!;
  const me = world.state.pieces[id]!;
  ctx.fillStyle = ctx.strokeStyle = SIDE_COLOURS[me.side];
  circle(ctx, from, world.reachOf(id));
  ctx.globalAlpha = 0.12;
  ctx.fill();
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 0.5;
  ctx.stroke();
  // Where it started, so it can be put back.
  circle(ctx, from, TOKEN);
  ctx.globalAlpha = 0.5;
  ctx.setLineDash([2, 2]);
  ctx.stroke();
  for (const p of world.state.pieces) {
    if (p.out > 0 || p.side === me.side) continue;
    const guards = p.kind === 'guard' && me.kind !== 'dragon';
    ctx.strokeStyle = SIDE_COLOURS[p.side];
    circle(ctx, p, guards ? E.guardZone : E.touch);
    ctx.globalAlpha = guards ? 0.7 : 0.35;
    ctx.setLineDash(guards ? [] : [1, 2.5]);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function drawPiece(ctx: CanvasRenderingContext2D, world: EmberWorld, id: number, view: EmberView): void {
  const p = world.state.pieces[id]!, at = view.shown[id]!;
  const held = world.move?.id === id;
  const ready = view.hints && !world.move && world.canMove(id);
  const colour = SIDE_COLOURS[p.side];
  if (world.state.ember.carrier === id) drawGlow(ctx, at, 27, view);
  circle(ctx, at, TOKEN);
  ctx.fillStyle = '#111827';
  ctx.fill();
  ctx.fillStyle = ctx.strokeStyle = colour;
  ctx.globalAlpha = held ? 0.45 : 0.22;
  ctx.fill();
  ctx.globalAlpha = p.moved ? 0.45 : 1;
  ctx.lineWidth = held ? 1.6 : 1;
  ctx.stroke();
  if (ready) {
    // This ring is outside the base, so it can be seen round a real piece.
    const beat = view.reducedMotion ? 0.8 : 0.55 + 0.35 * Math.sin(view.clock * 4);
    ctx.globalAlpha = beat;
    ctx.lineWidth = 0.8;
    circle(ctx, at, TOKEN + 4.5);
    ctx.stroke();
  }
  if (view.misplaced.has(id)) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = BAD;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 2.5]);
    circle(ctx, at, TOKEN + 4);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = p.moved ? 0.55 : 1;
  ctx.save();
  ctx.translate(at.x, at.y - 2.8);
  ctx.scale(0.66, 0.66);
  ctx.fillStyle = '#eef3ff';
  drawIcon(ctx, p.kind);
  ctx.restore();
  ctx.font = `600 4px ${FONT}`;
  ctx.fillText(KIND_NAMES[p.kind], at.x, at.y + 8.4);
  ctx.globalAlpha = 1;
}

/** Each kind of piece as an SVG path, about 24 units across. */
export const ICON_PATHS: Record<Kind, string> = {
  // A spread pair of wings with a horned head between them.
  dragon: 'M0 -11 L2 -7 L4.6 -9.5 L4 -4.5 L2.6 -1.5 L6 -5.5 L13.5 -7.5 L11.5 -1 L8.5 -.5 L7.5 3.5 L4.5 3 L2.2 6 L0 11 L-2.2 6 L-4.5 3 L-7.5 3.5 L-8.5 -.5 L-11.5 -1 L-13.5 -7.5 L-6 -5.5 L-2.6 -1.5 L-4 -4.5 L-4.6 -9.5 L-2 -7 Z',
  // A sword, point down.
  hero: 'M-1.5 -11.5 H1.5 V-6 H7 V-3 H2 V6.5 L0 11 L-2 6.5 V-3 H-7 V-6 H-1.5 Z',
  // A shield with a boss in the middle.
  guard: 'M0 -10 L8.5 -7 V0 C8.5 5.5 4 8.8 0 11 C-4 8.8 -8.5 5.5 -8.5 0 V-7 Z M0 -3.4 A3 3 0 1 0 .01 -3.4 Z',
  // A pointed hood, with the face left open.
  scout: 'M0 -11.5 C4 -8 6.5 -3 6 1 L9.5 10 H-9.5 L-6 1 C-6.5 -3 -4 -8 0 -11.5 Z M0 -4.5 C-2.6 -3 -3.4 0 -2.8 3 H2.8 C3.4 0 2.6 -3 0 -4.5 Z',
};
const ICONS = Object.fromEntries(
  Object.entries(ICON_PATHS).map(([kind, d]) => [kind, new Path2D(d)])) as Record<Kind, Path2D>;

export function drawIcon(ctx: CanvasRenderingContext2D, kind: Kind): void {
  ctx.fill(ICONS[kind], 'evenodd');
}

function drawFight(ctx: CanvasRenderingContext2D, world: EmberWorld, id: number, view: EmberView): void {
  const fight = world.fightFor(id);
  if (!fight) return;
  const { pieces } = world.state;
  const target = view.shown[fight.target]!;
  const side: Side = pieces[id]!.side;
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.9;
  for (const i of [...fight.attackers, ...fight.defenders]) {
    if (i === fight.target) continue;
    ctx.strokeStyle = SIDE_COLOURS[pieces[i]!.side];
    ctx.beginPath();
    ctx.moveTo(view.shown[i]!.x, view.shown[i]!.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const [colour, words] = fight.outcome === 'win' ? [GOOD, `${KIND_NAMES[pieces[fight.target]!.kind]} knocked out`]
    : fight.outcome === 'lose' ? [BAD, `You lose your ${KIND_NAMES[pieces[id]!.kind]}`] : [EVEN, 'Stand-off'];
  const text = `${fight.attackers.length} against ${fight.defenders.length}: ${words}`;
  ctx.font = `700 5.5px ${FONT}`;
  const half = ctx.measureText(text).width / 2 + 4;
  const x = Math.max(half + 2, Math.min(world.width - half - 2, target.x));
  const y = target.y > 40 ? target.y - TOKEN - 14 : target.y + TOKEN + 18;
  ctx.fillStyle = 'rgba(8, 12, 24, 0.9)';
  ctx.strokeStyle = SIDE_COLOURS[side];
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.roundRect(x - half, y - 5, half * 2, 10, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y + 0.3);
}
