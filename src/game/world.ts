import { CONFIG } from '../config';
import { sweep } from './collision';
import { createShots, launch, type Edge, type Enemy, type EnemyKind, type Entry, type Shot } from './entities';
import type { Level } from './level1';

const G = CONFIG.game;
const TAU = Math.PI * 2;
const EDGES: Edge[] = ['left', 'right', 'top'];

const wrap = (a: number) => a - TAU * Math.round(a / TAU);

export type GameEventType =
  | 'fire' | 'hit' | 'kill' | 'blocked' | 'shotDestroyed' | 'damage' | 'warning' | 'enemyFire'
  | 'wave' | 'shield' | 'bossPhase' | 'won' | 'lost';

/** Something worth a sound or an effect. `angle` is a direction where one applies. */
export type GameListener = (
  type: GameEventType, x: number, y: number, angle: number, size: number,
) => void;

export interface Pose2 { x: number; y: number; heading: number }

/** All the rules. Units are mm and seconds. It knows nothing of screens or touches. */
export class World {
  readonly rocket = { x: 0, y: 0, px: 0, py: 0, heading: 0, invulnerable: 0 };
  readonly shots: Shot[] = createShots(G.pools.shots);
  readonly enemyShots: Shot[] = createShots(G.pools.enemyShots);
  enemies: Enemy[] = [];
  entries: Entry[] = [];
  outcome: 'playing' | 'won' | 'lost' = 'playing';
  time = 0;
  score = 0;
  shields = G.rocket.shields;
  wave = -1; // index of the latest wave to start
  fired = 0;
  landed = 0;

  private streak = 0;
  private accumulator = 0;
  private cooldown = 0;
  private triggerQueued = false;
  private readonly clearedAt: (number | null)[];

  constructor(
    readonly level: Level,
    public width: number,
    public height: number,
    private readonly emit: GameListener = () => {},
    private readonly random: () => number = Math.random,
  ) {
    this.clearedAt = level.waves.map(() => null);
    this.teleport(this.start);
  }

  /** Low down and pointing up, facing everything that is coming. */
  get start(): Pose2 {
    return { x: this.width * G.start.x, y: this.height * G.start.y, heading: -Math.PI / 2 };
  }

  /** Enemies only come from above this line. */
  get entryLine(): number {
    return this.height * G.entry.depth;
  }

  get multiplier(): number {
    return Math.min(G.combo.max, 1 + Math.floor(this.streak / G.combo.killsPerStep));
  }

  get accuracy(): number {
    return this.fired === 0 ? 0 : this.landed / this.fired;
  }

  get boss(): Enemy | undefined {
    return this.enemies.find((e) => e.kind === 'boss');
  }

  /** How far between the last two steps the screen is, for drawing. */
  get alpha(): number {
    return this.accumulator * G.stepHz;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    for (const e of this.enemies) {
      if (e.kind !== 'turret' && e.kind !== 'drone') continue;
      e.x = e.px = Math.min(e.x, width - e.radius);
      e.y = e.py = Math.min(e.y, (e.kind === 'turret' ? this.entryLine : height) - e.radius);
      if (e.target) e.target = { x: Math.min(e.target.x, width - e.radius), y: Math.min(e.target.y, this.entryLine) };
    }
  }

  /** Put the rocket somewhere without sweeping it through what lies between. */
  teleport(pose: Pose2): void {
    const r = this.rocket;
    r.x = r.px = pose.x;
    r.y = r.py = pose.y;
    r.heading = pose.heading;
  }

  /** One press asks for one shot. A press during the cooldown waits for it. */
  pullTrigger(): void {
    this.triggerQueued = true;
  }

  /** Move time on, sliding the rocket to `pose` over the steps that fit. */
  advance(seconds: number, pose: Pose2): void {
    this.accumulator += seconds;
    const dt = 1 / G.stepHz;
    const steps = Math.floor(this.accumulator / dt + 1e-9);
    if (steps === 0) return;
    this.accumulator = Math.max(0, this.accumulator - steps * dt);
    const { x, y } = this.rocket;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      this.step(dt, x + (pose.x - x) * f, y + (pose.y - y) * f, pose.heading);
    }
  }

  private step(dt: number, rx: number, ry: number, heading: number): void {
    const r = this.rocket;
    r.px = r.x; r.py = r.y;
    r.x = rx; r.y = ry;
    r.heading = heading;
    if (this.outcome === 'playing') {
      this.time += dt;
      r.invulnerable = Math.max(0, r.invulnerable - dt);
      this.cooldown -= dt;
      this.updateWaves();
      this.updateEntries(dt);
      this.updateEnemies(dt);
      this.moveShots(this.shots, dt);
      this.moveShots(this.enemyShots, dt);
      this.collideShots();
      if (this.triggerQueued && this.cooldown <= 0) this.fire();
      this.collideRocket();
      this.enemies = this.enemies.filter((e) => e.health > 0 && !this.hasLeft(e));
      if (this.outcome === 'playing') this.noteCleared();
    } else {
      this.moveShots(this.shots, dt);
      this.moveShots(this.enemyShots, dt);
    }
  }

  // ---- waves and entries ----

  private updateWaves(): void {
    const next = this.level.waves[this.wave + 1];
    if (!next) return;
    const cleared = this.wave >= 0 ? this.clearedAt[this.wave]! : null;
    const early = cleared !== null && this.time >= cleared + G.waveGapS;
    if (!early && (next.needsClear || this.time < next.latestStart)) return;
    this.wave++;
    this.emit('wave', this.width / 2, this.height / 2, 0, this.wave);
    for (const s of next.spawns) {
      this.entries.push({ ...s, wave: this.wave, warning: -1, x: 0, y: 0 });
    }
  }

  private noteCleared(): void {
    for (let i = 0; i <= this.wave; i++) {
      if (this.clearedAt[i] !== null) continue;
      if (this.entries.some((e) => e.wave === i) || this.enemies.some((e) => e.wave === i)) continue;
      this.clearedAt[i] = this.time;
      if (this.level.waves[i]!.restoreShield && this.shields < G.rocket.shields) {
        this.shields++;
        this.emit('shield', this.rocket.x, this.rocket.y, 0, G.rocket.ringRadius);
      }
      if (i === this.level.waves.length - 1) this.finish('won');
    }
  }

  private updateEntries(dt: number): void {
    let entered = false;
    for (const e of this.entries) {
      if (e.warning < 0) {
        e.delay -= dt;
        if (e.delay <= 0) this.announce(e);
        continue;
      }
      e.warning -= dt;
      if (e.warning > 0) continue;
      // The rocket may have moved here since the warning. Move and warn again.
      if (this.tooClose(e.x, e.y)) {
        this.announce(e);
        continue;
      }
      this.enter(e);
      e.warning = -Infinity;
      entered = true;
    }
    if (entered) this.entries = this.entries.filter((e) => e.warning !== -Infinity);
  }

  private tooClose(x: number, y: number): boolean {
    return Math.hypot(x - this.rocket.x, y - this.rocket.y) < G.entry.clearanceMm;
  }

  private edgePoint(edge: Edge, at: number): { x: number; y: number } {
    if (edge === 'top') return { x: at * this.width, y: 0 };
    return { x: edge === 'left' ? 0 : this.width, y: at * this.entryLine };
  }

  /** Pick the allowed point nearest the one asked for, on that edge if possible. */
  private announce(e: Entry): void {
    let best: { edge: Edge; at: number } | null = null;
    let bestCost = Infinity;
    let farthest = { edge: e.edge, at: e.at }, farthestDist = -1;
    for (const edge of EDGES) {
      for (let i = 0; i <= 40; i++) {
        const at = i === 40 ? e.at : 0.1 + (0.8 * i) / 39;
        const p = this.edgePoint(edge, at);
        const d = Math.hypot(p.x - this.rocket.x, p.y - this.rocket.y);
        if (d > farthestDist) { farthestDist = d; farthest = { edge, at }; }
        const cost = Math.abs(at - e.at) + (edge === e.edge ? 0 : 10);
        // Some slack, so a small drift during the warning does not restart it.
        if (d >= G.entry.clearanceMm + 5 && cost < bestCost) { bestCost = cost; best = { edge, at }; }
      }
    }
    Object.assign(e, best ?? farthest);
    Object.assign(e, this.edgePoint(e.edge, e.at));
    e.warning = G.entry.warningS;
    this.emit('warning', e.x, e.y, 0, G.enemies[e.kind].radius);
  }

  private enter(e: Entry): void {
    const { radius, speed } = G.enemies[e.kind];
    const inward = { left: [1, 0], right: [-1, 0], top: [0, 1] }[e.edge];
    const x = e.x - inward[0]! * radius, y = e.y - inward[1]! * radius;
    // Aim across the lower middle, where the rocket usually is, with some spread.
    const within = ([from, to]: readonly number[]) => from! + (to! - from!) * this.random();
    const tx = this.width * within(G.entry.aimX);
    const ty = this.height * within(G.entry.aimY);
    const enemy = this.add(e.kind, x, y, Math.atan2(ty - y, tx - x), speed, e.wave);
    if (e.kind === 'turret') {
      enemy.target = { x: e.x + inward[0]! * (radius + 1), y: e.y + inward[1]! * (radius + 1) };
    }
  }

  private add(
    kind: EnemyKind, x: number, y: number, angle: number, speed: number, wave: number,
  ): Enemy {
    const { radius, health } = G.enemies[kind];
    const enemy: Enemy = {
      kind, x, y, px: x, py: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      radius, health, wave, entered: false, target: null, angle,
      fireTimer: kind === 'boss' ? G.boss.burstEveryS : G.turret.fireEveryS,
      spin: (this.random() - 0.5) * 1.6, flash: 0, shape: Math.floor(this.random() * 1000),
      boss: kind !== 'boss' ? null : {
        phase: 1, ringAngle: Math.PI, ringDirection: 1, reverseTimer: G.boss.reverseEveryS,
        droneTimer: G.boss.dronesEveryS, orbit: 0,
      },
    };
    this.enemies.push(enemy);
    return enemy;
  }

  private hasLeft(e: Enemy): boolean {
    const out = e.x < -e.radius || e.y < -e.radius
      || e.x > this.width + e.radius || e.y > this.height + e.radius;
    if (!out) {
      e.entered ||= e.x >= 0 && e.y >= 0 && e.x <= this.width && e.y <= this.height;
      return false;
    }
    return e.entered && (e.kind === 'large' || e.kind === 'small' || e.kind === 'drone');
  }

  // ---- enemies ----

  private updateEnemies(dt: number): void {
    // Enemies added on the way, such as boss drones, start moving next step.
    const count = this.enemies.length;
    for (let i = 0; i < count; i++) {
      const e = this.enemies[i]!;
      e.px = e.x; e.py = e.y;
      e.flash = Math.max(0, e.flash - dt);
      if (e.kind === 'drone') this.steerDrone(e, dt);
      if (e.kind === 'turret') this.updateTurret(e, dt);
      else if (e.kind === 'boss') this.updateBoss(e, dt);
      else {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.kind !== 'drone') e.angle += e.spin * dt;
      }
    }
  }

  private steerDrone(e: Enemy, dt: number): void {
    // One that gets past flies off the bottom. It can't turn back under the player's hand.
    const missed = e.y > this.entryLine && e.y > this.rocket.y;
    const want = missed ? Math.PI / 2 : Math.atan2(this.rocket.y - e.y, this.rocket.x - e.x);
    const limit = G.droneTurnRate * dt;
    e.angle += Math.max(-limit, Math.min(limit, wrap(want - e.angle)));
    e.vx = Math.cos(e.angle) * G.enemies.drone.speed;
    e.vy = Math.sin(e.angle) * G.enemies.drone.speed;
  }

  /** Move towards the target. Returns true once there. */
  private arrive(e: Enemy, target: { x: number; y: number }, travel: number): boolean {
    const dx = target.x - e.x, dy = target.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d <= travel) {
      e.x = target.x;
      e.y = target.y;
      return true;
    }
    e.x += (dx / d) * travel;
    e.y += (dy / d) * travel;
    return false;
  }

  private updateTurret(e: Enemy, dt: number): void {
    if (e.target) {
      if (this.arrive(e, e.target, G.turret.arriveSpeed * dt)) e.target = null;
      return;
    }
    e.angle = Math.atan2(this.rocket.y - e.y, this.rocket.x - e.x);
    e.fireTimer -= dt;
    if (e.fireTimer > 0) return;
    e.fireTimer += G.turret.fireEveryS;
    this.enemyFire(e, e.angle);
  }

  private enemyFire(e: Enemy, angle: number): void {
    const x = e.x + Math.cos(angle) * e.radius, y = e.y + Math.sin(angle) * e.radius;
    launch(this.enemyShots, x, y, angle, G.enemyShot.speed);
    this.emit('enemyFire', x, y, angle, G.enemyShot.radius);
  }

  private updateBoss(e: Enemy, dt: number): void {
    const b = e.boss!, cfg = G.boss;
    const orbitRadius = cfg.orbitFraction * Math.min(this.width, this.height);
    const at = () => ({
      x: this.width / 2 + Math.cos(b.orbit) * orbitRadius,
      y: this.height * cfg.height + Math.sin(b.orbit) * orbitRadius,
    });

    b.ringAngle = wrap(b.ringAngle + b.ringDirection * cfg.ringSpeed[b.phase - 1]! * dt);
    if (!e.entered || e.target) {
      e.target = at();
      if (this.arrive(e, e.target, cfg.arriveSpeed * dt)) e.target = null;
      return;
    }
    b.orbit += (G.enemies.boss.speed / orbitRadius) * dt;
    this.arrive(e, at(), cfg.arriveSpeed * dt);

    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
      e.fireTimer += cfg.burstEveryS;
      for (let i = 0; i < cfg.burstShots; i++) this.enemyFire(e, b.ringAngle + (i * TAU) / cfg.burstShots);
    }
    if (b.phase === 1) return;

    b.reverseTimer -= dt;
    if (b.reverseTimer <= 0) {
      b.reverseTimer += cfg.reverseEveryS;
      b.ringDirection = b.ringDirection === 1 ? -1 : 1;
    }
    b.droneTimer -= dt;
    if (b.droneTimer <= 0) {
      b.droneTimer += cfg.dronesEveryS;
      const alive = this.enemies.filter((d) => d.kind === 'drone').length;
      const n = Math.min(cfg.dronesPerLaunch, cfg.maxDrones - alive);
      // Launched from the far side, so they do not appear on top of the rocket.
      const away = Math.atan2(e.y - this.rocket.y, e.x - this.rocket.x);
      for (let i = 0; i < n; i++) {
        const a = away + (i === 0 ? -0.6 : 0.6);
        this.add('drone', e.x + Math.cos(a) * e.radius, e.y + Math.sin(a) * e.radius, a,
          G.enemies.drone.speed, e.wave);
      }
    }
  }

  // ---- shots and collisions ----

  private moveShots(pool: Shot[], dt: number): void {
    for (const s of pool) {
      if (!s.active) continue;
      s.px = s.x; s.py = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x < -5 || s.y < -5 || s.x > this.width + 5 || s.y > this.height + 5) s.active = false;
    }
  }

  private fire(): void {
    this.triggerQueued = false;
    this.cooldown = G.shot.minGapS;
    this.fired++;
    const { x, y, heading } = this.rocket;
    const c = Math.cos(heading), s = Math.sin(heading);
    const from = G.rocket.hitRadius, to = G.rocket.muzzle;
    this.emit('fire', x + c * to, y + s * to, heading, G.shot.radius);
    // Shots appear past the hull, so first check the space they skip over.
    if (this.strike(x + c * from, y + s * from, x + c * to, y + s * to, true)) return;
    launch(this.shots, x + c * to, y + s * to, heading, G.shot.speed);
  }

  private collideShots(): void {
    for (const s of this.shots) {
      if (s.active && this.strike(s.px, s.py, s.x, s.y, false)) s.active = false;
    }
  }

  /** Apply a shot's path to the first thing it meets. Returns true if it hit. */
  private strike(x0: number, y0: number, x1: number, y1: number, still: boolean): boolean {
    let first = Infinity;
    let enemy: Enemy | null = null;
    let incoming: Shot | null = null;
    for (const e of this.enemies) {
      if (e.health <= 0) continue;
      const t = sweep(x0, y0, x1, y1, still ? e.x : e.px, still ? e.y : e.py, e.x, e.y,
        e.radius + G.shot.radius);
      if (t !== null && t < first) { first = t; enemy = e; }
    }
    for (const o of this.enemyShots) {
      if (!o.active) continue;
      const t = sweep(x0, y0, x1, y1, still ? o.x : o.px, still ? o.y : o.py, o.x, o.y,
        G.enemyShot.radius + G.shot.radius);
      if (t !== null && t < first) { first = t; incoming = o; enemy = null; }
    }
    if (first === Infinity) return false;
    const x = x0 + (x1 - x0) * first, y = y0 + (y1 - y0) * first;
    if (incoming && !enemy) {
      incoming.active = false;
      this.landed++;
      this.emit('shotDestroyed', x, y, 0, G.enemyShot.radius);
      return true;
    }
    this.hit(enemy!, x, y);
    return true;
  }

  private hit(e: Enemy, x: number, y: number): void {
    const outward = Math.atan2(y - e.y, x - e.x);
    if (e.boss && Math.abs(wrap(outward - e.boss.ringAngle)) > G.boss.openingRad / 2) {
      this.emit('blocked', x, y, outward, G.shot.radius);
      return;
    }
    this.landed++;
    e.health -= G.shot.damage;
    e.flash = 0.1;
    if (e.health <= 0) {
      this.kill(e);
      return;
    }
    this.emit('hit', x, y, outward, e.radius);
    if (e.boss && e.boss.phase === 1 && e.health <= G.boss.phase2Health) {
      e.boss.phase = 2;
      this.emit('bossPhase', e.x, e.y, 0, e.radius);
    }
  }

  private kill(e: Enemy): void {
    this.score += G.enemies[e.kind].score * this.multiplier;
    this.streak++;
    this.emit('kill', e.x, e.y, 0, e.radius);
    if (e.kind === 'large') {
      const heading = Math.atan2(e.vy, e.vx);
      for (const side of [-1, 1]) {
        const a = heading + side * G.splitAngle;
        const offset = G.enemies.small.radius;
        const child = this.add('small', e.x + Math.cos(a) * offset, e.y + Math.sin(a) * offset, a,
          G.enemies.small.speed, e.wave);
        child.entered = e.entered;
      }
    }
    if (e.kind === 'boss') {
      this.enemies = [];
      this.entries = [];
      for (const s of this.enemyShots) s.active = false;
    }
  }

  private collideRocket(): void {
    const r = this.rocket;
    if (r.invulnerable > 0 || this.outcome !== 'playing') return;
    for (const s of this.enemyShots) {
      if (!s.active) continue;
      const t = sweep(r.px, r.py, r.x, r.y, s.px, s.py, s.x, s.y,
        G.rocket.hitRadius + G.enemyShot.radius);
      if (t === null) continue;
      s.active = false;
      this.damage(s.x, s.y);
      return;
    }
    for (const e of this.enemies) {
      if (e.health <= 0) continue;
      const t = sweep(r.px, r.py, r.x, r.y, e.px, e.py, e.x, e.y, G.rocket.hitRadius + e.radius);
      if (t === null) continue;
      // Ramming something destroys it, but earns nothing and does not split it.
      if (e.kind !== 'turret' && e.kind !== 'boss') e.health = 0;
      this.damage(e.x, e.y);
      return;
    }
  }

  private damage(x: number, y: number): void {
    const r = this.rocket;
    this.shields--;
    this.streak = 0;
    r.invulnerable = G.rocket.invulnerableS;
    this.emit('damage', r.x, r.y, Math.atan2(y - r.y, x - r.x), G.rocket.ringRadius);
    if (this.shields <= 0) this.finish('lost');
  }

  private finish(outcome: 'won' | 'lost'): void {
    this.outcome = outcome;
    this.triggerQueued = false;
    this.emit(outcome, this.rocket.x, this.rocket.y, 0, G.rocket.ringRadius);
  }
}
