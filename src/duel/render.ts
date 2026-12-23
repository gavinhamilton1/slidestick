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
  // Under the pucks, so they stay easy to follow.
  if (!view.menu) drawHud(ctx, world, view);
  for (const side of [0, 1] as const) {
    drawPlayer(ctx, world, side, view);
    drawTurnArrow(ctx, world, side, view, fx.reducedMotion);
  }
  for (const p of world.players) if (p.puck.active) drawPuck(ctx, world, p.puck.owner, view, fx.reducedMotion);
  drawEffects(ctx, fx);
  if (view.banner && !view.menu) drawBanner(ctx, world, view.banner, view.bannerSide);
  ctx.restore();
}

/** Draw text turned to face the player at one end of the table. */
function facing(
  ctx: CanvasRenderingContext2D, side: Side, x: number, y: number, draw: () => void,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (side === 1) ctx.rotate(Math.PI);
  draw();
  ctx.restore();
}

/** How much is kept clear on each side of the middle, which is where the scores go. */
const stripOf = (world: DuelWorld) => world.height * D.player.neutralFraction;

function drawTable(ctx: CanvasRenderingContext2D, world: DuelWorld): void {
  const { width: w, height: h } = world;
  for (const side of [0, 1] as const) {
    const g = ctx.createLinearGradient(0, side === 0 ? h : 0, 0, h / 2);
    g.addColorStop(0, side === 0 ? 'rgba(95, 212, 255, 0.13)' : 'rgba(255, 166, 77, 0.13)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, side === 0 ? h / 2 : 0, w, h / 2);
    // Rings stop here.
    ctx.strokeStyle = SIDE_COLOURS[side];
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 0.4;
    ctx.setLineDash([2, 3]);
    const y = h / 2 + (side === 0 ? 1 : -1) * stripOf(world);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = '#2b3d57';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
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

export function drawEffects(ctx: CanvasRenderingContext2D, fx: Effects): void {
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

/** Each player gets their own copy along the middle, turned to face them. */
function drawHud(ctx: CanvasRenderingContext2D, world: DuelWorld, view: DuelView): void {
  const { width: w, height: h } = world;
  const strip = stripOf(world), y = strip / 2;
  ctx.textBaseline = 'middle';
  for (const side of [0, 1] as const) {
    facing(ctx, side, w / 2, h / 2, () => {
      ctx.textAlign = 'center';
      ctx.fillStyle = world.clock <= 10 ? '#ff7a7a' : '#ffffff';
      ctx.font = `700 ${strip * 0.5}px ${FONT}`;
      ctx.fillText(formatClock(world.clock), -w * 0.33, y);
      ctx.fillStyle = SIDE_COLOURS[side];
      ctx.font = `800 ${strip * 0.8}px ${FONT}`;
      ctx.fillText(String(world.players[side].score), 0, y);
      drawTie(ctx, world, side, view, w * 0.27, y);
    });
  }
  drawExposure(ctx, world);
}

/** Big text for the countdown or a goal, turned to face each player. */
function drawBanner(
  ctx: CanvasRenderingContext2D, world: DuelWorld, text: string, winner: Side | null,
): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = winner === null ? '#ffffff' : SIDE_COLOURS[winner];
  ctx.font = `800 20px ${FONT}`;
  for (const side of [0, 1] as const) {
    facing(ctx, side, world.width / 2, world.height / 2, () => ctx.fillText(text, 0, stripOf(world) + 14));
  }
}

/** How to get moving again if you are frozen, who would win a tie, or what to do about it while your goal is turned away. */
function drawTie(
  ctx: CanvasRenderingContext2D, world: DuelWorld, side: Side, view: DuelView, x: number, y: number,
): void {
  const { width: w } = world;
  const p = world.players[side];
  if (p.locked) {
    const [first, second] = p.penalty > 0 ? ['Frozen', String(Math.ceil(p.penalty))]
      : ['Put your', view.fingers ? 'fingers back' : 'Slidestick back'];
    const size = Math.min(6.5, w * 0.038);
    ctx.fillStyle = ICE;
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.fillText(first!, x, y - size * 0.6);
    ctx.fillText(second!, x, y + size * 0.6);
    return;
  }
  const turned = world.phase !== 'over' && !world.facesOpponent(side);
  const leader = world.exposureLeader;
  const size = Math.min(5.5, w * 0.033) * (turned ? 1 : 0.75);
  ctx.fillStyle = turned ? '#ffffff' : '#a9b8cf';
  ctx.font = `${turned ? 800 : 600} ${size}px ${FONT}`;
  ctx.fillText(turned ? 'Face forward' : 'Longest facing forward', x, y - size * 0.6);
  if (!turned && leader !== null) ctx.fillStyle = SIDE_COLOURS[leader];
  ctx.font = `600 ${turned ? size * 0.75 : size}px ${FONT}`;
  ctx.fillText(turned ? 'to win a tie'
    : `wins a tie: ${leader === null ? 'level' : leader === side ? 'you' : SIDE_NAMES[leader]}`, x, y + size * 0.7);
}

/** Tug of war: the bar grows towards the end of whoever would win a tie. */
function drawExposure(ctx: CanvasRenderingContext2D, world: DuelWorld): void {
  const { width: w, height: h } = world;
  const [a, b] = world.players;
  const length = Math.min(90, h * 0.36), thick = 4, x = w - 10, middle = h / 2;
  ctx.fillStyle = '#1a2a3d';
  ctx.beginPath();
  ctx.roundRect(x, middle - length / 2, thick, length, 2);
  ctx.fill();
  const lead = Math.max(-1, Math.min(1, (a.exposure - b.exposure) / 10)); // full at 10 s ahead
  if (lead !== 0) {
    ctx.fillStyle = SIDE_COLOURS[lead > 0 ? 0 : 1];
    ctx.fillRect(x, Math.min(middle, middle + (lead * length) / 2), thick, Math.abs(lead * length) / 2);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 1.2, middle - 0.4, thick + 2.4, 0.8);

  for (const side of [0, 1] as const) {
    const p = world.players[side];
    const out = side === 0 ? 1 : -1;
    facing(ctx, side, x + thick / 2, middle + out * (length / 2 + 5), () => {
      ctx.textAlign = 'center';
      ctx.font = `700 5px ${FONT}`;
      ctx.fillStyle = SIDE_COLOURS[side];
      ctx.fillText(`${p.exposure.toFixed(0)}s`, 0, 0);
      if (!p.locked && world.facesOpponent(side)) {
        ctx.fillStyle = OPEN;
        ctx.beginPath();
        ctx.arc(0, 6, 1.5, 0, TAU);
        ctx.fill();
      }
    });
  }
}
