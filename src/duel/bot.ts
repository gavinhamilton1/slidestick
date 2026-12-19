import { CONFIG } from '../config';
import { forward, type DuelWorld, type Pose, type Side } from './world';

const B = CONFIG.duel.bot;
const TAU = Math.PI * 2;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);

/** A computer player. It moves and turns at the speed of a hand, and misses. */
export class DuelBot {
  readonly pose: Pose;
  private fireIn = B.fireMaxS;
  private aim = 0;
  private wander = 0;
  private attentive = true;
  private attentionFor = 0;

  constructor(
    private readonly world: DuelWorld, private readonly side: Side,
    private readonly random: () => number = Math.random,
  ) {
    const { x, y, heading } = world.players[side];
    this.pose = { x, y, heading };
  }

  /** Returns true when it wants to fire. */
  update(dt: number): boolean {
    const { world, side, pose } = this;
    const me = world.players[side], foe = world.players[side === 0 ? 1 : 0];
    const b = world.bounds(side);
    this.wander += dt;
    this.attentionFor -= dt;
    if (this.attentionFor <= 0) {
      this.attentionFor = 1 + this.random();
      this.attentive = this.random() >= B.lapse;
    }

    let goalX = (b.x0 + b.x1) / 2;
    let goalY = world.height / 2 + Math.sin(this.wander * 0.9) * world.height * 0.22;
    let heading = Math.atan2(foe.y - pose.y, foe.x - pose.x) + this.aim;

    const threat = this.attentive ? this.threat() : null;
    if (threat) {
      // Turn the goal away and let the puck hit the side of the ring.
      const from = Math.atan2(threat.y - pose.y, threat.x - pose.x);
      heading = from + (wrap(pose.heading - from) >= 0 ? 1 : -1) * 1.5;
      goalX = pose.x;
      goalY = pose.y;
    }
    const dx = goalX - pose.x, dy = goalY - pose.y, d = Math.hypot(dx, dy);
    const travel = Math.min(d, B.moveSpeed * dt);
    if (d > 0) { pose.x += (dx / d) * travel; pose.y += (dy / d) * travel; }
    const turn = B.turnSpeed * dt;
    pose.heading = wrap(pose.heading + Math.max(-turn, Math.min(turn, wrap(heading - pose.heading))));

    if (me.puck.active || me.locked || world.phase !== 'play') return false;
    this.fireIn -= dt;
    if (threat || this.fireIn > 0 || Math.abs(wrap(heading - pose.heading)) > 0.1) return false;
    this.fireIn = B.fireMinS + this.random() * (B.fireMaxS - B.fireMinS);
    // Sometimes go for a bounce off the top or bottom for the next one.
    const bank = this.random() < 0.4 ? (this.random() < 0.5 ? -1 : 1) * 0.75 : 0;
    this.aim = bank + (this.random() - 0.5) * 2 * B.aimError;
    return true;
  }

  /** The most urgent puck on its way here, if any. */
  private threat(): { x: number; y: number } | null {
    const { pose } = this;
    let soonest: number = B.reactS;
    let found: { x: number; y: number } | null = null;
    for (const { puck } of this.world.players) {
      if (!puck.active || (puck.owner === this.side && !puck.rebounded)) continue;
      const dx = pose.x - puck.x, dy = pose.y - puck.y;
      const v2 = puck.vx ** 2 + puck.vy ** 2;
      const t = (dx * puck.vx + dy * puck.vy) / v2;
      const miss = Math.hypot(dx - puck.vx * t, dy - puck.vy * t);
      if (t > 0 && t < soonest && miss < CONFIG.duel.player.ringRadius) { soonest = t; found = puck; }
    }
    return found;
  }

  /** Face up the table, ready for a new match. */
  reset(): void {
    const { x, y } = this.world.players[this.side];
    Object.assign(this.pose, { x, y, heading: forward(this.side) });
  }
}
