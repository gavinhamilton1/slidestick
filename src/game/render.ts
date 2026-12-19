import { CONFIG } from '../config';
import { COLOURS, type Effects } from './effects';
import type { Enemy, Entry, Shot } from './entities';
import type { Phase } from './flow';
import type { Pose2, World } from './world';

const G = CONFIG.game;
const TAU = Math.PI * 2;
const FONT = 'system-ui, sans-serif';

export interface GameView {
  pose: Pose2;
  speed: number; // mm/s, for the flame
  phase: Phase;
  progress: number;
  clock: number; // real seconds, for things that move while time is stopped
  bannerAge: number; // seconds since the latest wave started
}

const stars = Array.from({ length: 160 }, (_, i) => ({
  x: (i * 0.754877) % 1, y: (i * 0.569840) % 1, depth: 0.25 + 0.75 * ((i * 0.3819) % 1),
}));

/** Draws the world. Everything inside `drawGame` is in mm. */
export function drawGame(
  ctx: CanvasRenderingContext2D, pxPerMm: number, world: World, fx: Effects, view: GameView,
): void {
  const { width: w, height: h } = world;
  ctx.save();
  ctx.scale(pxPerMm, pxPerMm);
  ctx.fillStyle = '#060914';
  ctx.fillRect(0, 0, w, h);
  drawStars(ctx, w, h, view, fx.reducedMotion);
  if (fx.shake > 0 && !fx.reducedMotion) {
    ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }
  ctx.lineJoin = ctx.lineCap = 'round';

  const a = world.alpha;
  for (const e of world.entries) if (e.warning >= 0) drawWarning(ctx, e, world, fx.reducedMotion);
  for (const e of world.enemies) drawEnemy(ctx, e, a, view);
  drawShots(ctx, world, a);
  drawEffects(ctx, fx);
  if (world.outcome !== 'lost') drawRocket(ctx, world, fx, view);
  drawHud(ctx, world, view);
  ctx.restore();
}

function drawStars(
  ctx: CanvasRenderingContext2D, w: number, h: number, view: GameView, still: boolean,
): void {
  ctx.fillStyle = '#aebbe0';
  const drift = still ? 0 : view.clock;
  for (const s of stars) {
    const x = (((s.x * w - (drift * 2 + view.pose.x * 0.05) * s.depth) % w) + w) % w;
    const y = (((s.y * h - view.pose.y * 0.05 * s.depth) % h) + h) % h;
    ctx.globalAlpha = 0.15 + s.depth * 0.45;
    ctx.fillRect(x, y, 0.5 * s.depth, 0.5 * s.depth);
  }
  ctx.globalAlpha = 1;
}

/** Stroke twice, wide and faint then thin, for a glow that is cheap to draw. */
export function glow(ctx: CanvasRenderingContext2D, colour: string, width: number): void {
  ctx.strokeStyle = colour;
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * 0.22;
  ctx.lineWidth = width * 4;
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawWarning(
  ctx: CanvasRenderingContext2D, e: Entry, world: World, steady: boolean,
): void {
  const inset = 6;
  const x = Math.max(inset, Math.min(world.width - inset, e.x));
  const y = Math.max(inset, Math.min(world.height - inset, e.y));
  const inward = { left: 0, right: Math.PI, top: Math.PI / 2, bottom: -Math.PI / 2 }[e.edge];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(inward);
  ctx.scale(e.kind === 'boss' ? 2 : 1, e.kind === 'boss' ? 2 : 1);
  ctx.globalAlpha = steady ? 1 : 0.55 + 0.45 * Math.cos(e.warning * 16);
  ctx.beginPath();
  ctx.moveTo(4, 0); ctx.lineTo(-3, -4); ctx.lineTo(-3, 4);
  ctx.closePath();
  glow(ctx, COLOURS.danger, 0.8);
  ctx.restore();
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, alpha: number, view: GameView): void {
  ctx.save();
  ctx.translate(e.px + (e.x - e.px) * alpha, e.py + (e.y - e.py) * alpha);
  const white = e.flash > 0 ? '#ffffff' : null;
  const r = e.radius;
  ctx.fillStyle = '#0d1426';
  switch (e.kind) {
    case 'large':
    case 'small': {
      ctx.rotate(e.angle);
      const points = e.kind === 'large' ? 11 : 8;
      ctx.beginPath();
      for (let i = 0; i < points; i++) {
        const bump = 0.82 + 0.2 * (((e.shape * (i + 3) * 37) % 100) / 100);
        const a = (i / points) * TAU;
        ctx.lineTo(Math.cos(a) * r * bump, Math.sin(a) * r * bump);
      }
      ctx.closePath();
      ctx.fill();
      glow(ctx, white ?? COLOURS.rock, 0.6);
      break;
    }
    case 'drone':
      ctx.rotate(e.angle);
      ctx.beginPath();
      ctx.moveTo(r, 0); ctx.lineTo(-r * 0.8, -r * 0.8); ctx.lineTo(-r * 0.3, 0);
      ctx.lineTo(-r * 0.8, r * 0.8);
      ctx.closePath();
      ctx.fill();
      glow(ctx, white ?? COLOURS.drone, 0.6);
      break;
    case 'turret':
      ctx.beginPath();
      ctx.rect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5);
      ctx.fill();
      glow(ctx, white ?? COLOURS.turret, 0.6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(e.angle) * r * 1.2, Math.sin(e.angle) * r * 1.2);
      glow(ctx, white ?? COLOURS.turret, 1.4);
      break;
    case 'boss': drawBoss(ctx, e, white, view); break;
  }
  ctx.restore();
}

function drawBoss(
  ctx: CanvasRenderingContext2D, e: Enemy, white: string | null, view: GameView,
): void {
  const b = e.boss!;
  const r = e.radius, half = G.boss.openingRad / 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  // The way in is lit, so it is clear where to aim.
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = COLOURS.core;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r + 6, b.ringAngle - half, b.ringAngle + half);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = view.clock * 0.3 + (i / 6) * TAU;
    ctx.lineTo(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48);
  }
  ctx.closePath();
  glow(ctx, white ?? COLOURS.core, 0.8);

  const colour = b.phase === 1 ? COLOURS.boss : COLOURS.danger;
  ctx.lineCap = 'butt'; // round ends would cover part of the opening
  ctx.beginPath();
  ctx.arc(0, 0, r - 1.2, b.ringAngle + half, b.ringAngle - half + TAU);
  glow(ctx, colour, 2.4);
}

function drawShots(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
  const at = (s: Shot) => [s.px + (s.x - s.px) * alpha, s.py + (s.y - s.py) * alpha] as const;
  ctx.beginPath();
  for (const s of world.shots) {
    if (!s.active) continue;
    const [x, y] = at(s);
    ctx.moveTo(x, y);
    ctx.lineTo(x - s.vx * 0.025, y - s.vy * 0.025);
  }
  glow(ctx, COLOURS.shot, 1.3);

  const r = G.enemyShot.radius;
  ctx.beginPath();
  for (const s of world.enemyShots) {
    if (!s.active) continue;
    const [x, y] = at(s);
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, TAU);
  }
  ctx.fillStyle = COLOURS.danger;
  ctx.fill();
  ctx.strokeStyle = '#ffd0d0';
  ctx.lineWidth = 0.4;
  ctx.stroke();
}

function drawEffects(ctx: CanvasRenderingContext2D, fx: Effects): void {
  for (const p of fx.particles) {
    if (!p.active) continue;
    ctx.globalAlpha = p.life / p.span;
    ctx.fillStyle = p.colour;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  for (const r of fx.rings) {
    const t = 1 - r.life / r.span;
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = r.colour;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.from + (r.to - r.from) * t, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawRocket(
  ctx: CanvasRenderingContext2D, world: World, fx: Effects, view: GameView,
): void {
  const { pose, phase } = view;
  const R = G.rocket.ringRadius;
  const held = phase === 'playing' || phase === 'countdown';
  const hurt = world.rocket.invulnerable > 0;
  ctx.save();
  ctx.translate(pose.x, pose.y);

  if (phase === 'countdown' || phase === 'slow') {
    // Refills while counting down to play, and drains in slow motion.
    const left = phase === 'countdown' ? view.progress : 1 - view.progress;
    ctx.beginPath();
    ctx.arc(0, 0, R + 5, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    glow(ctx, phase === 'countdown' ? COLOURS.shield : '#ffd166', 1.4);
  }
  ctx.rotate(pose.heading);

  if (phase === 'placing' || phase === 'paused') {
    ctx.setLineDash([3, 3]);
    ctx.globalAlpha = 0.6;
  } else if (hurt) {
    ctx.globalAlpha = fx.reducedMotion ? 0.5 : 0.35 + 0.65 * Math.abs(Math.sin(view.clock * 14));
  }

  if (held) {
    const from = G.rocket.muzzle + 5;
    const aim = ctx.createLinearGradient(from, 0, from + G.rocket.aimLength, 0);
    aim.addColorStop(0, 'rgba(127, 227, 255, 0.7)');
    aim.addColorStop(1, 'rgba(127, 227, 255, 0)');
    ctx.strokeStyle = aim;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(from, 0);
    ctx.lineTo(from + G.rocket.aimLength, 0);
    ctx.stroke();

    const flicker = fx.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(view.clock * 50);
    const flame = (4 + Math.min(16, view.speed * 0.08)) * flicker;
    ctx.fillStyle = COLOURS.flame;
    ctx.beginPath();
    ctx.moveTo(-R - 1.5, -3.5);
    ctx.quadraticCurveTo(-R - flame * 0.7, -2, -R - 1.5 - flame, 0);
    ctx.quadraticCurveTo(-R - flame * 0.7, 2, -R - 1.5, 3.5);
    ctx.closePath();
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  glow(ctx, hurt ? COLOURS.danger : COLOURS.rocket, 0.9);
  ctx.setLineDash([]);

  ctx.fillStyle = COLOURS.rocket;
  ctx.beginPath();
  ctx.moveTo(R + 6, 0); ctx.lineTo(R + 1.5, -3.2); ctx.lineTo(R + 1.5, 3.2);
  ctx.closePath();
  ctx.fill();

  // The real piece covers this part. It is here for the mouse and keyboard.
  ctx.fillStyle = '#12203c';
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.quadraticCurveTo(12, -8, -7, -7);
  ctx.lineTo(-15, -14); ctx.lineTo(-13, 0); ctx.lineTo(-15, 14); ctx.lineTo(-7, 7);
  ctx.quadraticCurveTo(12, 8, 21, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = COLOURS.rocket;
  ctx.lineWidth = 0.7;
  ctx.stroke();

  if (fx.muzzle > 0 && !fx.reducedMotion) {
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = fx.muzzle / 0.06;
    ctx.beginPath();
    ctx.ellipse(G.rocket.muzzle + 6, 0, 5, 2.2, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawHud(ctx: CanvasRenderingContext2D, world: World, view: GameView): void {
  const { width: w } = world;
  const { x: rx, y: ry } = view.pose;
  /** Fade a block of the HUD when the rocket is close to it. */
  const fade = (x: number, y: number, bw: number, bh: number) => {
    const d = Math.hypot(
      Math.max(x - rx, 0, rx - x - bw), Math.max(y - ry, 0, ry - y - bh),
    );
    ctx.globalAlpha = d < G.hud.fadeDistanceMm ? G.hud.fadedAlpha : 1;
  };
  ctx.textBaseline = 'top';

  fade(5, 5, 40, 14);
  for (let i = 0; i < G.rocket.shields; i++) {
    ctx.beginPath();
    ctx.roundRect(5 + i * 7, 5, 5.5, 5.5, 1.2);
    ctx.fillStyle = i < world.shields ? COLOURS.shield : '#1c2745';
    ctx.fill();
  }
  ctx.fillStyle = '#a9b4cf';
  ctx.textAlign = 'left';
  ctx.font = `600 4px ${FONT}`;
  ctx.fillText('Shields', 5, 13);

  fade(w - 50, 5, 45, 14);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 8px ${FONT}`;
  ctx.fillText(world.score.toLocaleString('en'), w - 5, 4);
  if (world.multiplier > 1) {
    ctx.fillStyle = COLOURS.flame;
    ctx.font = `700 5px ${FONT}`;
    ctx.fillText(`Combo ×${world.multiplier}`, w - 5, 13);
  }

  const boss = world.boss;
  ctx.textAlign = 'center';
  if (boss) {
    const bw = Math.min(90, w * 0.4), x = (w - bw) / 2;
    fade(x, 5, bw, 5);
    ctx.fillStyle = '#1c2745';
    ctx.beginPath();
    ctx.roundRect(x, 5, bw, 4, 2);
    ctx.fill();
    ctx.fillStyle = boss.boss!.phase === 1 ? COLOURS.boss : COLOURS.danger;
    ctx.beginPath();
    ctx.roundRect(x, 5, Math.max(1, (bw * boss.health) / G.enemies.boss.health), 4, 2);
    ctx.fill();
  }
  const name = world.level.waves[world.wave]?.name;
  if (name && view.bannerAge < 2) {
    ctx.globalAlpha = Math.min(1, (2 - view.bannerAge) * 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 9px ${FONT}`;
    ctx.fillText(name, w / 2, world.height * 0.17);
  }
  ctx.globalAlpha = 1;
}
