import { CONFIG } from '../config';
import type { Effects } from '../game/effects';
import { glow } from '../game/render';
import type { DuelWorld, Side } from './world';

const D = CONFIG.duel;
const R = D.player.ringRadius;
const TAU = Math.PI * 2;
const FONT = 'system-ui, sans-serif';

export const SIDE_COLOURS = ['#5fd4ff', '#ffa64d'] as const;
export const SIDE_NAMES = ['Blue', 'Orange'] as const;
const ICE = '#dcecff';
const OPEN = '#b6ff6b'; // the goal is exposed

export interface DuelView {
  clock: number; // real seconds, for things that move while play is stopped
  /** Big text in the middle: the countdown or a goal. */
  banner: string | null;
  /** The match menu is open, so leave out the score and tie-break. */
  menu: boolean;
  /** Playing with bare hands. */
  fingers: boolean;
  bannerSide: Side | null;
  /** Is each piece on the screen? */
  held: readonly [boolean, boolean];
}

export function drawDuel(
  ctx: CanvasRenderingContext2D, pxPerMm: number, world: DuelWorld, fx: Effects, view: DuelView,
): void {
  ctx.save();
  ctx.scale(pxPerMm, pxPerMm);
  ctx.fillStyle = '#081019';
  ctx.fillRect(0, 0, world.width, world.height);
  ctx.lineJoin = ctx.lineCap = 'round';
  drawTable(ctx, world);
  if (fx.shake > 0 && !fx.reducedMotion) {
    ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }
  for (const side of [0, 1] as const) {
    drawPlayer(ctx, world, side, view);
    drawTurnArrow(ctx, world, side, view, fx.reducedMotion);
  }
  for (const p of world.players) if (p.puck.active) drawPuck(ctx, world, p.puck.owner, view, fx.reducedMotion);
  drawEffects(ctx, fx);
  if (!view.menu) drawHud(ctx, world, view);
  ctx.restore();
}

/** Draw text turned to face the player at one end of the table. */
function facing(
  ctx: CanvasRenderingContext2D, side: Side, x: number, y: number, draw: () => void,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(side === 0 ? Math.PI / 2 : -Math.PI / 2);
  draw();
  ctx.restore();
}

function drawTable(ctx: CanvasRenderingContext2D, world: DuelWorld): void {
  const { width: w, height: h } = world;
  const gap = w * D.player.neutralFraction;
  for (const side of [0, 1] as const) {
    const g = ctx.createLinearGradient(side === 0 ? 0 : w, 0, w / 2, 0);
    g.addColorStop(0, side === 0 ? 'rgba(95, 212, 255, 0.13)' : 'rgba(255, 166, 77, 0.13)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(side === 0 ? 0 : w / 2, 0, w / 2, h);
    // Rings stop here.
    ctx.strokeStyle = SIDE_COLOURS[side];
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 0.4;
    ctx.setLineDash([2, 3]);
    const x = side === 0 ? w / 2 - gap : w / 2 + gap;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = '#2b3d57';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(w / 2, 14);
  ctx.lineTo(w / 2, h - 16);
  ctx.stroke();
  ctx.strokeRect(0.4, 0.4, w - 0.8, h - 0.8);
}

function drawPlayer(
  ctx: CanvasRenderingContext2D, world: DuelWorld, side: Side, view: DuelView,
): void {
  const p = world.players[side], a = world.alpha;
  const colour = p.locked ? ICE : SIDE_COLOURS[side];
  const half = D.player.openingRad / 2;
  const earning = !p.locked && world.facesOpponent(side);
  ctx.save();
  ctx.translate(p.px + (p.x - p.px) * a, p.py + (p.y - p.py) * a);
  ctx.rotate(p.heading);

  // The goal glows when it is exposed, so both players can see it counting.
  const light = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, R + 14);
  light.addColorStop(0, 'rgba(182, 255, 107, 0)');
  light.addColorStop(0.5, `rgba(182, 255, 107, ${earning ? 0.5 : 0.12})`);
  light.addColorStop(1, 'rgba(182, 255, 107, 0)');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, R + 14, -half, half);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = view.held[side] || p.locked ? 1 : 0.5;
  ctx.beginPath();
  ctx.arc(0, 0, R, half, TAU - half);
  glow(ctx, colour, 2);
  // Goal posts.
  ctx.fillStyle = '#ffffff';
  for (const s of [-half, half]) {
    ctx.beginPath();
    ctx.arc(Math.cos(s) * R, Math.sin(s) * R, 1.6, 0, TAU);
    ctx.fill();
  }
  // A puck waits in the mouth of the goal when a shot is ready.
  if (!p.puck.active && !p.locked && world.phase !== 'over') {
    ctx.fillStyle = SIDE_COLOURS[side];
    ctx.beginPath();
    ctx.arc(R + 1, 0, D.puck.radius * 0.75, 0, TAU);
    ctx.fill();
  }
  // The real piece covers this. It is here for the mouse and keyboard.
  ctx.fillStyle = '#101d2e';
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0.8, TAU - 0.8);
  ctx.lineTo(21, -3);
  ctx.quadraticCurveTo(23, 0, 21, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (p.locked) {
    const left = p.penalty / D.penaltyS;
    if (left > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.beginPath();
      ctx.arc(0, 0, R + 5, -Math.PI / 2, -Math.PI / 2 + TAU * left);
      glow(ctx, ICE, 1.2);
      ctx.restore();
    }
    const back = side === 0 ? -1 : 1;
    const x = Math.max(6, Math.min(world.width - 6, p.x + back * (R + 11)));
    facing(ctx, side, x, p.y, () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ICE;
      ctx.font = `700 6px ${FONT}`;
      ctx.fillText(left > 0 ? `Frozen ${Math.ceil(p.penalty)}` : view.fingers ? 'Put your fingers back' : 'Put your Slidestick back', 0, 0);
    });
  }
}

/** Points from the ring to the opponent while the goal is turned away. */
function drawTurnArrow(
  ctx: CanvasRenderingContext2D, world: DuelWorld, side: Side, view: DuelView, steady: boolean,
): void {
  const p = world.players[side];
  if (world.phase === 'over' || p.locked || world.facesOpponent(side)) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(world.towardsOpponent(side));
  ctx.translate(R + 2.5 + (steady ? 0 : 0.5 * Math.sin(view.clock * 6)), 0);
  ctx.strokeStyle = OPEN;
  ctx.lineWidth = 1.5;
  for (const x of [0, 2.8]) {
    ctx.beginPath();
    ctx.moveTo(x, -4);
    ctx.lineTo(x + 2.2, 0);
    ctx.lineTo(x, 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPuck(
  ctx: CanvasRenderingContext2D, world: DuelWorld, side: Side, view: DuelView, steady: boolean,
): void {
  const k = world.players[side].puck, a = world.alpha, r = D.puck.radius;
  const x = k.px + (k.x - k.px) * a, y = k.py + (k.y - k.py) * a;
  const ending = k.life < 1.5;
  ctx.globalAlpha = ending && !steady ? 0.6 + 0.4 * Math.cos(view.clock * 22) : 1;
  ctx.strokeStyle = SIDE_COLOURS[side];
  ctx.lineWidth = r;
  ctx.globalAlpha *= 0.25;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - k.vx * 0.07, y - k.vy * 0.07);
  ctx.stroke();
  ctx.globalAlpha *= 4;
  ctx.fillStyle = SIDE_COLOURS[side];
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
  // How long it has left.
  ctx.strokeStyle = ending ? '#ff5d5d' : '#ffffff';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(x, y, r + 1.8, -Math.PI / 2, -Math.PI / 2 + (TAU * k.life) / D.puck.lifeS);
  ctx.stroke();
}

function drawEffects(ctx: CanvasRenderingContext2D, fx: Effects): void {
  for (const p of fx.particles) {
    if (!p.active) continue;
    ctx.globalAlpha = p.life / p.span;
    ctx.fillStyle = p.colour;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  for (const g of fx.rings) {
    const t = 1 - g.life / g.span;
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = g.colour;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(g.x, g.y, g.from + (g.to - g.from) * t, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function formatClock(seconds: number): string {
  const s = Math.ceil(seconds - 1e-6);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function drawHud(ctx: CanvasRenderingContext2D, world: DuelWorld, view: DuelView): void {
  const { width: w, height: h } = world;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = world.clock <= 10 ? '#ff7a7a' : '#ffffff';
  ctx.font = `700 9px ${FONT}`;
  ctx.fillText(formatClock(world.clock), w / 2, 8);

  // Scores sit either side of the middle, each turned to its own player.
  for (const side of [0, 1] as const) {
    facing(ctx, side, w / 2 + (side === 0 ? -9 : 9), h / 2, () => {
      ctx.fillStyle = SIDE_COLOURS[side];
      ctx.globalAlpha = 0.9;
      ctx.font = `800 15px ${FONT}`;
      ctx.fillText(String(world.players[side].score), 0, 0);
      ctx.globalAlpha = 1;
    });
  }
  drawTieHints(ctx, world);
  drawExposure(ctx, world);

  if (view.banner) {
    ctx.fillStyle = view.bannerSide === null ? '#ffffff' : SIDE_COLOURS[view.bannerSide];
    ctx.font = `800 20px ${FONT}`;
    // Shown both ways up, because the players sit at opposite ends.
    for (const side of [0, 1] as const) {
      facing(ctx, side, w / 2 + (side === 0 ? -28 : 28), h / 2, () => {
        ctx.fillText(view.banner!, 0, 0);
      });
    }
  }
}

/** Beside each score, and turned to its player: what to do to win a tie. */
function drawTieHints(ctx: CanvasRenderingContext2D, world: DuelWorld): void {
  if (world.phase === 'over') return;
  const { width: w, height: h } = world;
  const size = Math.min(5.5, h * 0.035);
  for (const side of [0, 1] as const) {
    const p = world.players[side];
    if (p.locked) continue;
    const earning = world.facesOpponent(side);
    facing(ctx, side, w / 2 + (side === 0 ? -9 : 9), h * 0.27, () => {
      ctx.textAlign = 'center';
      ctx.fillStyle = earning ? OPEN : '#ffffff';
      ctx.font = `800 ${size}px ${FONT}`;
      ctx.fillText(earning ? `Tie-break ${p.exposure.toFixed(0)}s` : 'Face forward', 0, -size * 0.55);
      ctx.font = `600 ${size * 0.72}px ${FONT}`;
      ctx.fillText(earning ? 'Counting' : 'to win a tie', 0, size * 0.65);
    });
  }
}

/** Tug of war: the bar grows towards whoever would win a tie. */
function drawExposure(ctx: CanvasRenderingContext2D, world: DuelWorld): void {
  const { width: w, height: h } = world;
  const [a, b] = world.players;
  const bw = Math.min(90, w * 0.42), bh = 4, y = h - 8;
  const x0 = (w - bw) / 2;
  ctx.fillStyle = '#1a2a3d';
  ctx.beginPath();
  ctx.roundRect(x0, y, bw, bh, 2);
  ctx.fill();
  const lead = Math.max(-1, Math.min(1, (b.exposure - a.exposure) / 10)); // full at 10 s ahead
  if (lead !== 0) {
    ctx.fillStyle = SIDE_COLOURS[lead < 0 ? 0 : 1];
    ctx.fillRect(Math.min(w / 2, w / 2 + (lead * bw) / 2), y, Math.abs(lead * bw) / 2, bh);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(w / 2 - 0.4, y - 1.2, 0.8, bh + 2.4);

  ctx.font = `700 5px ${FONT}`;
  for (const side of [0, 1] as const) {
    const p = world.players[side];
    ctx.textAlign = side === 0 ? 'right' : 'left';
    ctx.fillStyle = SIDE_COLOURS[side];
    const x = side === 0 ? x0 - 3 : x0 + bw + 3;
    ctx.fillText(`${p.exposure.toFixed(0)}s`, x, y + bh / 2);
    if (!p.locked && world.facesOpponent(side)) {
      ctx.fillStyle = OPEN;
      ctx.beginPath();
      ctx.arc(x + (side === 0 ? -15 : 15), y + bh / 2, 1.5, 0, TAU);
      ctx.fill();
    }
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a9b8cf';
  ctx.font = `600 4px ${FONT}`;
  const leader = world.exposureLeader;
  ctx.fillText(`Longest facing forward wins a tie: ${leader === null ? 'level' : `${SIDE_NAMES[leader]} ahead`}`, w / 2, y - 4);
}
