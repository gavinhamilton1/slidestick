export type BossKind = 'boss' | 'hive' | 'dread';
export type EnemyKind = 'large' | 'small' | 'drone' | 'turret' | 'weaver' | 'mine' | 'gunship' | 'phantom' | 'pod' | BossKind;
export type Weapon = 'blaster' | 'plasma' | 'missile';
/** With every weapon there is, power ups mend a shield instead. */
export type PickupKind = Weapon | 'shield';
/** Nothing comes from the bottom, because the player's hand is in the way. */
export type Edge = 'left' | 'right' | 'top';

/** px and py hold the position one step earlier, for sweeping and drawing. */
export interface Body {
  x: number; y: number; px: number; py: number; vx: number; vy: number;
}

export interface Shot extends Body {
  active: boolean;
  damage: number;
  radius: number;
  /** Seconds left, for a missile that turns towards enemies. 0 for anything else. */
  homing: number;
  /** Which press of the trigger it came from. */
  volley: number;
}

/** Something to catch. What's in it depends on what the rocket has when it's caught. */
export interface Pickup extends Body { age: number }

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
  age: number;
  /** Leaves a power up behind when it's shot. */
  drop: boolean;
  /** Can't be hit, and can't hurt anything. */
  hidden: boolean;
  /** Where a gunship is swinging about, or how far round its hive a pod is. */
  home: { x: number; y: number } | null;
  slot: number;
  shape: number; // picks the outline
  boss: BossState | null;
}

export interface BossState {
  phase: 1 | 2 | 3;
  ringAngle: number; // centre of the opening
  ringDirection: 1 | -1;
  reverseTimer: number;
  droneTimer: number;
  orbit: number;
  /** Seconds left that a hive can be hurt for. */
  open: number;
  beamTimer: number;
  /** The beam being aimed or fired, which starts from the middle of the boss. */
  beam: { angle: number; age: number } | null;
  spiral: number;
}

/** Something big on its way to where the rocket has been for too long. */
export interface Strike { x: number; y: number; age: number }

/** An entry that has been announced at the edge but has not happened yet. */
export interface Entry {
  kind: EnemyKind;
  edge: Edge;
  at: number; // 0 to 1 along the part of the edge that is used
  wave: number;
  drop: boolean;
  delay: number; // seconds until the warning shows
  warning: number; // seconds of warning left
  x: number;
  y: number;
}

export function createShots(count: number): Shot[] {
  return Array.from({ length: count }, () => ({
    active: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, damage: 1, radius: 0, homing: 0, volley: 0,
  }));
}

/** Take an unused shot from the pool. Returns nothing when all are in use. */
export function launch(pool: Shot[], x: number, y: number, angle: number, speed: number): Shot | null {
  for (const s of pool) {
    if (s.active) continue;
    s.active = true;
    s.homing = 0;
    s.x = s.px = x;
    s.y = s.py = y;
    s.vx = Math.cos(angle) * speed;
    s.vy = Math.sin(angle) * speed;
    return s;
  }
  return null;
}
