import { CONFIG } from '../config';
import { sweep } from '../game/collision';

const D = CONFIG.duel;
const R = D.player.ringRadius;
const r = D.puck.radius;
const TAU = Math.PI * 2;
/** Half the opening, less the room the puck itself needs between the posts. */
const CLEAR = D.player.openingRad / 2 - Math.asin(r / (R + r));

export type Side = 0 | 1;
export interface Pose { x: number; y: number; heading: number }
export interface MatchRules { target: number; seconds: number }

export interface Puck {
  active: boolean;
  owner: Side;
  x: number; y: number; px: number; py: number; vx: number; vy: number;
  life: number;
  /** A fresh shot cannot go into its owner's goal until it has hit something. */
  rebounded: boolean;
}

export interface Player {
  x: number; y: number; px: number; py: number;
  heading: number;
  score: number;
  exposure: number; // seconds
  exposed: boolean;
  /** Frozen in place. Ends after the penalty, once the piece is back. */
  locked: boolean;
  penalty: number; // seconds left
  puck: Puck;
}

export type DuelEventType =
  | 'fire' | 'wall' | 'deflect' | 'clash' | 'expire' | 'goal' | 'penalty' | 'unlock' | 'over' | 'refused';
export type DuelListener = (type: DuelEventType, x: number, y: number, side: Side) => void;

export interface Result { winner: Side | null; by: 'goals' | 'time' | 'exposure' | 'draw' }

const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const other = (side: Side): Side => (side === 0 ? 1 : 0);
/** Straight along the table: the player at the bottom looks up, and the other way round. */
export const forward = (side: Side): number => (side === 0 ? -1 : 1) * (Math.PI / 2);

/** The rules of the puck game. It knows nothing of screens or touches. */
export class DuelWorld {
  readonly players: readonly [Player, Player];
  phase: 'play' | 'goal' | 'over' = 'play';
  clock: number;
  result: Result | null = null;
  lastScorer: Side | null = null;

  private inputs: [Pose | null, Pose | null] = [null, null];
  private goalTimer = 0;
  private accumulator = 0;

  constructor(
    readonly rules: MatchRules, public width: number, public height: number,
    private readonly emit: DuelListener = () => {},
  ) {
    this.clock = rules.seconds;
    const player = (side: Side): Player => {
      const x = width / 2, y = height * (side === 0 ? 0.8 : 0.2);
      return {
        x, y, px: x, py: y, heading: forward(side), score: 0, exposure: 0, exposed: false,
        locked: false, penalty: 0,
        puck: { active: false, owner: side, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, life: 0, rebounded: false },
      };
    };
    this.players = [player(0), player(1)];
  }

  get alpha(): number {
    return this.accumulator * D.stepHz;
  }

  /** Whoever wins if the clock runs out with the scores level. */
  get exposureLeader(): Side | null {
    const gap = this.players[0].exposure - this.players[1].exposure;
    if (Math.abs(gap) < D.drawMarginS) return null;
    return gap > 0 ? 0 : 1;
  }

  /** The direction from one player to the other. */
  towardsOpponent(side: Side): number {
    const p = this.players[side], o = this.players[other(side)];
    return Math.atan2(o.y - p.y, o.x - p.x);
  }

  /** Is this player's goal open to the other player? This is what wins a tie. */
  facesOpponent(side: Side): boolean {
    const off = wrap(this.towardsOpponent(side) - this.players[side].heading);
    return Math.abs(off) <= D.exposedWithinRad;
  }

  /** The area a player's centre is kept in: their own half, clear of the middle. */
  bounds(side: Side): { x0: number; x1: number; y0: number; y1: number } {
    const m = D.player.edgeMargin;
    const line = this.height / 2 - this.height * D.player.neutralFraction - R;
    const reach = Math.max(m, line);
    return {
      x0: m, x1: this.width - m,
      y0: side === 0 ? this.height - reach : m, y1: side === 0 ? this.height - m : reach,
    };
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    for (const side of [0, 1] as const) this.teleport(side, this.players[side]);
  }

  /** Where each piece is, or null if it is not on the screen. */
  setInput(side: Side, pose: Pose | null): void {
    this.inputs[side] = pose;
  }

  /** Jump to the current inputs, as at the start of a match. */
  placeAll(): void {
    for (const side of [0, 1] as const) {
      const pose = this.inputs[side];
      if (pose) this.teleport(side, pose);
    }
  }

  fire(side: Side): void {
    const p = this.players[side];
    if (this.phase !== 'play' || p.locked || p.puck.active) return;
    const c = Math.cos(p.heading), s = Math.sin(p.heading);
    const x = p.x + c * (R + r + 1), y = p.y + s * (R + r + 1);
    if (x < r || y < r || x > this.width - r || y > this.height - r) {
      this.emit('refused', p.x, p.y, side); // the goal is pressed against a wall
      return;
    }
    Object.assign(p.puck, {
      active: true, x, y, px: x, py: y, vx: c * D.puck.speed, vy: s * D.puck.speed,
      life: D.puck.lifeS, rebounded: false,
    });
    this.emit('fire', x, y, side);
  }

  advance(seconds: number): void {
    this.accumulator += seconds;
    const dt = 1 / D.stepHz;
    const steps = Math.floor(this.accumulator / dt + 1e-9);
    if (steps === 0) return;
    this.accumulator = Math.max(0, this.accumulator - steps * dt);
    for (let i = 1; i <= steps; i++) this.step(dt, 1 / (steps - i + 1));
  }

  /** `share` is how much of the way to its input a piece moves in this step. */
  private step(dt: number, share: number): void {
    for (const side of [0, 1] as const) this.movePlayer(side, dt, share);
    if (this.phase === 'goal') {
      this.goalTimer -= dt;
      if (this.goalTimer <= 0) this.phase = 'play';
      return;
    }
    if (this.phase !== 'play') return;

    for (const p of this.players) this.movePuck(p.puck, dt);
    this.clashPucks();
    for (const p of this.players) {
      for (const side of [0, 1] as const) {
        if (p.puck.active) this.meet(p.puck, side, dt);
        if (this.phase !== 'play') return;
      }
      if (p.puck.active) this.keepOnTable(p.puck);
    }
    this.measureExposure(dt);
    this.clock = Math.max(0, this.clock - dt);
    if (this.clock === 0) this.timeUp();
  }

  // ---- players ----

  private movePlayer(side: Side, dt: number, share: number): void {
    const p = this.players[side], input = this.inputs[side];
    p.px = p.x; p.py = p.y;
    if (this.phase === 'over') return;
    if (this.phase === 'play' && !input && !p.locked) {
      p.locked = true;
      p.penalty = D.penaltyS;
      p.heading = forward(side);
      this.emit('penalty', p.x, p.y, side);
    }
    if (p.locked) {
      if (this.phase === 'play') p.penalty = Math.max(0, p.penalty - dt);
      if (p.penalty > 0 || !input) return;
      p.locked = false;
      this.teleport(side, input);
      this.clearSpace(side);
      this.emit('unlock', p.x, p.y, side);
      return;
    }
    if (!input) return;
    const to = this.confine(side, input);
    p.x += (to.x - p.x) * share;
    p.y += (to.y - p.y) * share;
    p.heading += wrap(input.heading - p.heading) * share;
  }

  private confine(side: Side, at: { x: number; y: number }): { x: number; y: number } {
    const b = this.bounds(side);
    return {
      x: Math.max(b.x0, Math.min(b.x1, at.x)), y: Math.max(b.y0, Math.min(b.y1, at.y)),
    };
  }

  private teleport(side: Side, pose: Pose): void {
    const p = this.players[side];
    Object.assign(p, this.confine(side, pose));
    p.px = p.x; p.py = p.y;
    p.heading = pose.heading;
  }

  /** A piece that jumps back into play pushes pucks aside. It cannot swallow them. */
  private clearSpace(side: Side): void {
    const p = this.players[side];
    for (const { puck } of this.players) {
      const d = Math.hypot(puck.x - p.x, puck.y - p.y);
      if (!puck.active || d >= R + r) continue;
      const a = d > 0.01 ? Math.atan2(puck.y - p.y, puck.x - p.x) : p.heading;
      puck.x = puck.px = p.x + Math.cos(a) * (R + r + 0.1);
      puck.y = puck.py = p.y + Math.sin(a) * (R + r + 0.1);
      this.keepOnTable(puck);
    }
  }

  private measureExposure(dt: number): void {
    for (const side of [0, 1] as const) {
      const p = this.players[side];
      // A penalty turns the goal forward, so that time earns nothing.
      p.exposed = !p.locked && this.facesOpponent(side);
      if (p.exposed) p.exposure += dt;
    }
  }

  // ---- pucks ----

  private movePuck(k: Puck, dt: number): void {
    if (!k.active) return;
    k.life -= dt;
    if (k.life <= 0) {
      k.active = false;
      this.emit('expire', k.x, k.y, k.owner);
      return;
    }
    k.px = k.x; k.py = k.y;
    k.x += k.vx * dt;
    k.y += k.vy * dt;
    const { x, y } = k;
    if (this.keepOnTable(k)) {
      k.rebounded = true;
      this.emit('wall', x, y, k.owner);
    }
  }

  /** Bounce off the sides. Returns true if it hit one. */
  private keepOnTable(k: Puck): boolean {
    let hit = false;
    if (k.x < r) { k.x = r; if (k.vx < 0) { k.vx = -k.vx; hit = true; } }
    if (k.x > this.width - r) { k.x = this.width - r; if (k.vx > 0) { k.vx = -k.vx; hit = true; } }
    if (k.y < r) { k.y = r; if (k.vy < 0) { k.vy = -k.vy; hit = true; } }
    if (k.y > this.height - r) { k.y = this.height - r; if (k.vy > 0) { k.vy = -k.vy; hit = true; } }
    return hit;
  }

  private clashPucks(): void {
    const a = this.players[0].puck, b = this.players[1].puck;
    if (!a.active || !b.active) return;
    if (sweep(a.px, a.py, a.x, a.y, b.px, b.py, b.x, b.y, 2 * r) === null) return;
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) return;
    // Equal weights swap the part of their speed along the line between them.
    a.vx -= closing * nx; a.vy -= closing * ny;
    b.vx += closing * nx; b.vy += closing * ny;
    this.limitSpeed(a);
    this.limitSpeed(b);
    a.rebounded = b.rebounded = true;
    this.emit('clash', (a.x + b.x) / 2, (a.y + b.y) / 2, 0);
  }

  /** A puck against one piece: into the goal, off the ring, or past it. */
  private meet(k: Puck, side: Side, dt: number): void {
    const p = this.players[side];
    const t = sweep(k.px, k.py, k.x, k.y, p.px, p.py, p.x, p.y, R + r);
    if (t === null) return;
    const solid = k.owner === side && !k.rebounded;
    const angleAt = (f: number) => Math.atan2(
      k.py + (k.y - k.py) * f - p.py - (p.y - p.py) * f,
      k.px + (k.x - k.px) * f - p.px - (p.x - p.px) * f,
    );
    const open = (a: number) => Math.abs(wrap(a - p.heading)) <= CLEAR;

    let angle = angleAt(t);
    if (!solid && open(angle)) {
      const inside = sweep(k.px, k.py, k.x, k.y, p.px, p.py, p.x, p.y, R);
      if (inside !== null) {
        this.goal(side, k);
        return;
      }
      // Between the posts, or just leaving. The posts stop it going sideways.
      angle = angleAt(1);
      if (open(angle)) return;
    }

    const nx = Math.cos(angle), ny = Math.sin(angle);
    let wx = (p.x - p.px) / dt, wy = (p.y - p.py) / dt;
    const push = Math.hypot(wx, wy);
    if (push > D.player.maxPushSpeed) {
      wx *= D.player.maxPushSpeed / push;
      wy *= D.player.maxPushSpeed / push;
    }
    const closing = (k.vx - wx) * nx + (k.vy - wy) * ny;
    k.x = p.x + nx * (R + r + 0.05);
    k.y = p.y + ny * (R + r + 0.05);
    if (closing >= 0) return;
    k.vx -= 2 * closing * nx;
    k.vy -= 2 * closing * ny;
    this.limitSpeed(k);
    if (k.owner !== side) k.rebounded = true;
    this.emit('deflect', p.x + nx * R, p.y + ny * R, side);
  }

  private limitSpeed(k: Puck): void {
    const v = Math.hypot(k.vx, k.vy) || 1;
    const f = Math.max(D.puck.minSpeed, Math.min(D.puck.maxSpeed, v)) / v;
    k.vx *= f;
    k.vy *= f;
  }

  // ---- scoring ----

  /** Any puck counts against the goal it goes into, including your own. */
  private goal(conceded: Side, k: Puck): void {
    const scorer = other(conceded);
    this.players[scorer].score++;
    this.lastScorer = scorer;
    for (const p of this.players) p.puck.active = false;
    this.emit('goal', k.x, k.y, scorer);
    if (this.players[scorer].score >= this.rules.target) {
      this.finish({ winner: scorer, by: 'goals' });
      return;
    }
    this.phase = 'goal';
    this.goalTimer = D.goalPauseS;
  }

  private timeUp(): void {
    const [a, b] = this.players;
    if (a.score !== b.score) this.finish({ winner: a.score > b.score ? 0 : 1, by: 'time' });
    else {
      const winner = this.exposureLeader;
      this.finish({ winner, by: winner === null ? 'draw' : 'exposure' });
    }
  }

  private finish(result: Result): void {
    this.phase = 'over';
    this.result = result;
    for (const p of this.players) p.puck.active = false;
    this.emit('over', this.width / 2, this.height / 2, result.winner ?? 0);
  }
}
