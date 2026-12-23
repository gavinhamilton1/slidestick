export type EnemyKind = 'large' | 'small' | 'drone' | 'turret' | 'boss';
/** Nothing comes from the bottom, because the player's hand is in the way. */
export type Edge = 'left' | 'right' | 'top';

/** px and py hold the position one step earlier, for sweeping and drawing. */
export interface Body {
  x: number; y: number; px: number; py: number; vx: number; vy: number;
}

export interface Shot extends Body { active: boolean }

export interface Enemy extends Body {
  kind: EnemyKind;
  radius: number;
  health: number;
  wave: number;
  /** Set once it has been inside the arena, so it can be removed on leaving. */
  entered: boolean;
  /** Turrets and the boss move to this point first. */
  target: { x: number; y: number } | null;
  fireTimer: number;
  angle: number;
  spin: number;
  flash: number; // seconds left of the hit highlight
  shape: number; // picks the outline
  boss: BossState | null;
}

export interface BossState {
  phase: 1 | 2;
  ringAngle: number; // centre of the opening
  ringDirection: 1 | -1;
  reverseTimer: number;
  droneTimer: number;
  orbit: number;
}

/** An entry that has been announced at the edge but has not happened yet. */
export interface Entry {
  kind: EnemyKind;
  edge: Edge;
  at: number; // 0 to 1 along the part of the edge that is used
  wave: number;
  delay: number; // seconds until the warning shows
  warning: number; // seconds of warning left
  x: number;
  y: number;
}

export function createShots(count: number): Shot[] {
  return Array.from({ length: count }, () => ({
    active: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0,
  }));
}

/** Take an unused shot from the pool. Returns false when all are in use. */
export function launch(pool: Shot[], x: number, y: number, angle: number, speed: number): boolean {
  for (const s of pool) {
    if (s.active) continue;
    s.active = true;
    s.x = s.px = x;
    s.y = s.py = y;
    s.vx = Math.cos(angle) * speed;
    s.vy = Math.sin(angle) * speed;
    return true;
  }
  return false;
}
