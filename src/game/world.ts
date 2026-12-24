import { CONFIG } from '../config';
import { sweep } from './collision';
import {
  createShots, launch, type BossKind, type Edge, type Enemy, type EnemyKind, type Entry, type Pickup, type PickupKind, type Shot, type Strike, type Weapon,
} from './entities';
import type { Level } from './levels';

const G = CONFIG.game;
const TAU = Math.PI * 2;
const EDGES: Edge[] = ['left', 'right', 'top'];

const ORDER = G.weapons.order as readonly Weapon[];
const BOSSES: readonly EnemyKind[] = ['boss', 'hive', 'dread'];
export const isBoss = (kind: EnemyKind): kind is BossKind => BOSSES.includes(kind);
/** These fly through and out of the other side. The rest stay until they're beaten. */
const PASSING: readonly EnemyKind[] = ['large', 'small', 'drone', 'weaver', 'mine'];

/** How far along each weapon is after this many power ups. */
export function weaponsAt(power: number): Record<Weapon, number> {
  const n = { blaster: 0, plasma: 0, missile: 0 };
  for (const w of ORDER.slice(0, power)) n[w]++;
  return n;
}

const wrap = (a: number) => a - TAU * Math.round(a / TAU);

export type GameEventType =
  | 'fire' | 'hit' | 'kill' | 'blocked' | 'shotDestroyed' | 'damage' | 'warning' | 'enemyFire'
  | 'wave' | 'shield' | 'bossPhase' | 'won' | 'lost'
  | 'pickup' | 'powerDown' | 'bossOpen' | 'bossClose' | 'cloak' | 'uncloak' | 'beamCharge' | 'beam'
  | 'overheat' | 'cooled' | 'target' | 'strike';

/** Something worth a sound or an effect. `angle` is a direction where one applies. */
export type GameListener = (
  type: GameEventType, x: number, y: number, angle: number, size: number, kind?: EnemyKind | PickupKind,
) => void;

export type GameSound = EnemyKind | PickupKind;

/** What the rocket brings with it from the level before. */
export interface Carry { score: number; power: number }

export interface Pose2 { x: number; y: number; heading: number }

/** All the rules. Units are mm and seconds. It knows nothing of screens or touches. */
export class World {
  readonly rocket = { x: 0, y: 0, px: 0, py: 0, heading: 0, invulnerable: 0 };
  readonly shots: Shot[] = createShots(G.pools.shots);
  readonly enemyShots: Shot[] = createShots(G.pools.enemyShots);
  enemies: Enemy[] = [];
  entries: Entry[] = [];
  pickups: Pickup[] = [];
  strike: Strike | null = null;
  /** How hot the guns are, from 0 to 1. */
  heat = 0;
  /** Too hot to fire. */
  overheated = false;
  /** How many power ups the rocket has. */
  power: number;
  outcome: 'playing' | 'won' | 'lost' = 'playing';
  time = 0;
  score = 0;
  shields = G.rocket.shields;
  wave = -1; // index of the latest wave to start
  fired = 0;
  landed = 0; // presses that hit something, however many shots each one fired

  private streak = 0;
  private post = { x: 0, y: 0, for: 0 }; // where the rocket has been staying, and how many seconds for
  private accumulator = 0;
  private cooldown = 0;
  private triggerQueued = false;
  private readonly clearedAt: (number | null)[];
  private readonly scored = new Set<number>(); // presses that have already counted as landed

  constructor(
    readonly level: Level,
    public width: number,
    public height: number,
    private readonly emit: GameListener = () => {},
    private readonly random: () => number = Math.random,
    carry: Carry = { score: 0, power: 0 },
  ) {
    this.score = carry.score;
    this.power = Math.max(level.power, carry.power);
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
    return this.enemies.find((e) => isBoss(e.kind));
  }

  /** What the next power up will be. */
  get nextPickup(): PickupKind { return ORDER[this.power] ?? 'shield'; }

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
      this.steerMissiles(dt);
      this.moveShots(this.shots, dt);
      this.moveShots(this.enemyShots, dt);
      this.collideShots();
      this.cool(dt);
      if (this.triggerQueued && this.cooldown <= 0) this.fire();
      this.updateStrike(dt);
      this.collideRocket();
      if (this.outcome === 'playing') this.updatePickups(dt);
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
      this.entries.push({ ...s, drop: s.drop ?? false, wave: this.wave, warning: -1, x: 0, y: 0 });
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
    this.emit('warning', e.x, e.y, 0, G.enemies[e.kind].radius, e.kind);
  }

  private enter(e: Entry): void {
    const { radius, speed } = G.enemies[e.kind];
    const inward = { left: [1, 0], right: [-1, 0], top: [0, 1] }[e.edge];
    const x = e.x - inward[0]! * radius, y = e.y - inward[1]! * radius;
    // Aim across the lower middle, where the rocket usually is, or straight at it.
    const within = ([from, to]: readonly number[]) => from! + (to! - from!) * this.random();
    const hunts = this.random() < G.entry.atRocket;
    const tx = hunts ? this.rocket.x : this.width * within(G.entry.aimX);
    const ty = hunts ? this.rocket.y : this.height * within(G.entry.aimY);
    const enemy = this.add(e.kind, x, y, Math.atan2(ty - y, tx - x), speed, e.wave);
    enemy.drop = e.drop;
    if (e.kind === 'turret') {
      enemy.target = { x: e.x + inward[0]! * (radius + 1), y: e.y + inward[1]! * (radius + 1) };
    }
    if (e.kind === 'gunship') enemy.target = { x: this.width * within([0.25, 0.75]), y: this.height * within([0.14, 0.3]) };
    if (e.kind === 'phantom') this.hop(enemy);
    if (e.kind === 'hive') this.growPods(enemy);
  }

  private add(
    kind: EnemyKind, x: number, y: number, angle: number, speed: number, wave: number,
  ): Enemy {
    const { radius, health } = G.enemies[kind];
    const enemy: Enemy = {
      kind, x, y, px: x, py: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      radius, health, wave, entered: false, target: null, angle,
      fireTimer: this.firstShot(kind),
      spin: (this.random() - 0.5) * 1.6, flash: 0, shape: Math.floor(this.random() * 1000),
      age: 0, drop: false, hidden: false, home: null, slot: 0,
      boss: !isBoss(kind) ? null : {
        phase: 1, ringAngle: Math.PI, ringDirection: 1, reverseTimer: G.boss.reverseEveryS,
        droneTimer: { boss: G.boss.dronesEveryS, hive: G.hive.launchEveryS, dread: G.dread.launchEveryS }[kind], orbit: 0,
        open: 0, beamTimer: 3, beam: null, spiral: 0,
      },
    };
    this.enemies.push(enemy);
    return enemy;
  }

  private firstShot(kind: EnemyKind): number {
    switch (kind) {
      case 'boss': return G.boss.burstEveryS;
      case 'hive': return G.hive.fireEveryS;
      case 'dread': return G.dread.burstEveryS[0]!;
      case 'weaver': return G.weaver.fireEveryS * (0.4 + 0.6 * this.random()); // so that they don't all fire together
      case 'gunship': return G.gunship.fireEveryS / 2;
      case 'pod': return G.hive.podFireEveryS * (0.5 + 0.5 * this.random());
      default: return G.turret.fireEveryS;
    }
  }

  private hasLeft(e: Enemy): boolean {
    const out = Math.max(-e.x, -e.y, e.x - this.width, e.y - this.height) - e.radius; // mm past the edge
    if (out <= 0) {
      e.entered ||= e.x >= 0 && e.y >= 0 && e.x <= this.width && e.y <= this.height;
      return false;
    }
    // One that was knocked away before it got here is never coming, and the boss would wait for it for ever.
    return PASSING.includes(e.kind) && (e.entered || out > G.entry.lostMm);
  }

  // ---- enemies ----

  private updateEnemies(dt: number): void {
    // Enemies added on the way, such as boss drones, start moving next step.
    const count = this.enemies.length;
    for (let i = 0; i < count; i++) {
      const e = this.enemies[i]!;
      e.px = e.x; e.py = e.y;
      e.flash = Math.max(0, e.flash - dt);
      e.age += dt;
      if (e.kind === 'drone') this.steerDrone(e, dt);
      if (e.kind === 'weaver') this.steerWeaver(e, dt);
      if (e.kind === 'turret') this.updateTurret(e, dt);
      else if (e.kind === 'gunship') this.updateGunship(e, dt);
      else if (e.kind === 'phantom') this.updatePhantom(e, dt);
      else if (e.kind === 'pod') this.updatePod(e, dt);
      else if (isBoss(e.kind)) this.updateBoss(e, dt);
      else {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.kind !== 'drone' && e.kind !== 'weaver') e.angle += e.spin * dt;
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

  /** Where a weaver is heading, before its swinging about. `angle` is the way it points. */
  private steerWeaver(e: Enemy, dt: number): void {
    e.home ??= { x: e.vx, y: e.vy };
    const { x: vx, y: vy } = e.home, speed = Math.hypot(vx, vy), swing = Math.cos(e.age * G.weaver.swingRate) * G.weaver.swing;
    e.vx = vx - (vy / speed) * swing;
    e.vy = vy + (vx / speed) * swing;
    e.angle = Math.atan2(e.vy, e.vx);
    e.fireTimer -= dt;
    if (e.fireTimer > 0) return;
    e.fireTimer += G.weaver.fireEveryS;
    // Not from close by or from behind, where there would be no time to see it.
    if (e.entered && e.y < this.entryLine && e.y < this.rocket.y - 40) this.enemyFire(e, this.towards(e));
  }

  private towards(e: { x: number; y: number }): number { return Math.atan2(this.rocket.y - e.y, this.rocket.x - e.x); }

  /** Several shots side by side, with the middle one at `angle`. */
  private fan(e: Enemy, angle: number, shots: number, spread: number): void {
    for (let i = 0; i < shots; i++) this.enemyFire(e, angle + (i - (shots - 1) / 2) * spread);
  }

  private updateGunship(e: Enemy, dt: number): void {
    const cfg = G.gunship;
    e.angle = this.towards(e);
    if (e.target) {
      if (!this.arrive(e, e.target, cfg.arriveSpeed * dt)) return;
      e.home = e.target;
      e.target = null;
      e.age = 0;
    }
    const { x, y } = e.home!, swing = Math.min(cfg.swing, x - e.radius, this.width - e.radius - x);
    e.x = x + Math.sin(e.age * cfg.swingRate) * Math.max(0, swing);
    e.y = y + Math.sin(e.age * cfg.swingRate * 2) * 4;
    e.fireTimer -= dt;
    if (e.fireTimer > 0) return;
    e.fireTimer += cfg.fireEveryS;
    this.fan(e, e.angle, cfg.shots, cfg.spread);
  }

  /** A phantom hides, and goes somewhere else that isn't too close. */
  private hop(e: Enemy): void {
    let best = { x: this.width / 2, y: this.height * 0.15 };
    for (let i = 0; i < 12; i++) {
      const p = { x: this.width * (0.12 + 0.76 * this.random()), y: this.height * (0.1 + 0.4 * this.random()) };
      best = p;
      if (Math.hypot(p.x - this.rocket.x, p.y - this.rocket.y) > G.phantom.clearanceMm) break;
    }
    e.target = best;
    e.hidden = true;
    this.emit('cloak', e.x, e.y, 0, e.radius, e.kind);
  }

  private updatePhantom(e: Enemy, dt: number): void {
    const cfg = G.phantom;
    e.angle = this.towards(e);
    if (e.target) {
      if (!this.arrive(e, e.target, cfg.speed * dt)) return;
      // Somebody is in the way, so it can't appear here.
      if (this.nearRocket(e, cfg.clearanceMm - 15)) { this.hop(e); return; }
      e.target = null;
      e.hidden = false;
      e.age = 0;
      e.fireTimer = cfg.fireAfterS;
      this.emit('uncloak', e.x, e.y, 0, e.radius, e.kind);
    }
    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
      e.fireTimer = Infinity;
      this.fan(e, e.angle, cfg.shots, cfg.spread);
    }
    if (e.age >= cfg.seenS) this.hop(e);
  }

  private nearRocket(e: { x: number; y: number }, mm: number): boolean {
    return Math.hypot(e.x - this.rocket.x, e.y - this.rocket.y) < mm;
  }

  private enemyFire(e: Enemy, angle: number, slower = 1): void {
    const x = e.x + Math.cos(angle) * e.radius, y = e.y + Math.sin(angle) * e.radius;
    launch(this.enemyShots, x, y, angle, G.enemyShot.speed * this.level.shotSpeed * slower);
    this.emit('enemyFire', x, y, angle, G.enemyShot.radius);
  }

  private updateBoss(e: Enemy, dt: number): void {
    if (!this.cruise(e, dt)) return;
    if (e.kind === 'hive') this.updateHive(e, dt);
    else if (e.kind === 'dread') this.updateDread(e, dt);
    else this.updateStation(e, dt);
  }

  /** Every boss comes in from the top and then goes slowly round. Returns true once it's there. */
  private cruise(e: Enemy, dt: number): boolean {
    const b = e.boss!, cfg = G.boss, turn = { boss: cfg.ringSpeed, hive: G.hive.podTurn, dread: G.dread.ringSpeed }[e.kind as BossKind];
    const orbitRadius = cfg.orbitFraction * Math.min(this.width, this.height);
    const at = () => ({
      x: this.width / 2 + Math.cos(b.orbit) * orbitRadius,
      y: this.height * cfg.height + Math.sin(b.orbit) * orbitRadius,
    });

    b.ringAngle = wrap(b.ringAngle + b.ringDirection * (turn[b.phase - 1] ?? turn.at(-1)!) * dt);
    if (!e.entered || e.target) {
      e.target = at();
      if (this.arrive(e, e.target, cfg.arriveSpeed * dt)) e.target = null;
      return false;
    }
    b.orbit += (G.enemies[e.kind].speed / orbitRadius) * dt;
    this.arrive(e, at(), cfg.arriveSpeed * dt);
    if (b.phase > 1 && (b.reverseTimer -= dt) <= 0) {
      b.reverseTimer += cfg.reverseEveryS;
      b.ringDirection = b.ringDirection === 1 ? -1 : 1;
    }
    return true;
  }

  private updateStation(e: Enemy, dt: number): void {
    const b = e.boss!, cfg = G.boss;
    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
      e.fireTimer += cfg.burstEveryS;
      for (let i = 0; i < cfg.burstShots; i++) this.enemyFire(e, b.ringAngle + (i * TAU) / cfg.burstShots);
    }
    if (b.phase === 1) return;

    this.launchHelpers(e, dt, 'drone', cfg.dronesEveryS, cfg.dronesPerLaunch, cfg.maxDrones);
  }

  private launchHelpers(e: Enemy, dt: number, kind: 'drone' | 'weaver', everyS: number, each: number, most: number): void {
    const b = e.boss!;
    b.droneTimer -= dt;
    if (b.droneTimer > 0) return;
    b.droneTimer += everyS;
    const n = Math.min(each, most - this.enemies.filter((d) => d.kind === kind).length);
    // Launched from the far side, so they do not appear on top of the rocket.
    const away = Math.atan2(e.y - this.rocket.y, e.x - this.rocket.x);
    for (let i = 0; i < n; i++) {
      const a = away + (i === 0 ? -0.6 : 0.6), x = e.x + Math.cos(a) * e.radius, y = e.y + Math.sin(a) * e.radius;
      // Drones turn round by themselves. Weavers can't, so they start off towards the rocket.
      this.add(kind, x, y, kind === 'drone' ? a : this.towards({ x, y }), G.enemies[kind].speed, e.wave);
    }
  }

  // ---- the hive, which is only open once its pods have gone ----

  private growPods(e: Enemy): void {
    const count = G.hive.pods[e.boss!.phase - 1]!;
    for (let i = 0; i < count; i++) {
      const pod = this.add('pod', e.x, e.y, 0, 0, e.wave);
      pod.home = { x: e.x, y: e.y };
      pod.slot = (i / count) * TAU;
      pod.entered = true;
    }
  }

  private closeHive(e: Enemy): void {
    e.boss!.open = 0;
    this.growPods(e);
    this.emit('bossClose', e.x, e.y, 0, e.radius, e.kind);
  }

  private updatePod(e: Enemy, dt: number): void {
    const { boss } = this;
    if (!boss) return;
    // They come out of the hive, and then go round it.
    const a = boss.boss!.ringAngle + e.slot, far = G.hive.podOrbit * Math.min(1, e.age / 0.7);
    e.x = boss.x + Math.cos(a) * far;
    e.y = boss.y + Math.sin(a) * far;
    e.angle = a;
    if (boss.boss!.phase === 1 || boss.target) return;
    e.fireTimer -= dt;
    if (e.fireTimer > 0) return;
    e.fireTimer += G.hive.podFireEveryS;
    this.enemyFire(e, this.towards(e));
  }

  private updateHive(e: Enemy, dt: number): void {
    const b = e.boss!, cfg = G.hive;
    if (b.open > 0) {
      b.open -= dt;
      if (b.open <= 0) this.closeHive(e);
    } else if (!this.enemies.some((p) => p.kind === 'pod' && p.health > 0)) {
      b.open = cfg.openS;
      this.emit('bossOpen', e.x, e.y, 0, e.radius, e.kind);
    }
    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
      e.fireTimer += cfg.fireEveryS;
      this.fan(e, this.towards(e), cfg.shots[b.phase - 1]!, cfg.spread);
    }
    this.launchHelpers(e, dt, b.phase === 1 ? 'drone' : 'weaver', cfg.launchEveryS, cfg.perLaunch, cfg.maxLaunched);
  }

  // ---- the dreadnought, with two ways in, a beam, and no ring at all by the end ----

  private updateDread(e: Enemy, dt: number): void {
    const b = e.boss!, cfg = G.dread, i = b.phase - 1;
    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
      e.fireTimer += cfg.burstEveryS[i]!;
      const shots = cfg.burstShots[i]!;
      b.spiral += cfg.spiral;
      for (let k = 0; k < shots; k++) this.enemyFire(e, (b.phase === 3 ? b.spiral : b.ringAngle) + (k * TAU) / shots);
    }
    this.updateBeam(e, dt);
    if (b.phase > 1) this.launchHelpers(e, dt, b.phase === 2 ? 'drone' : 'weaver', cfg.launchEveryS, cfg.perLaunch, cfg.maxLaunched);
  }

  private updateBeam(e: Enemy, dt: number): void {
    const b = e.boss!, cfg = G.dread.beam;
    if (!b.beam) {
      if (cfg.everyS[b.phase - 1] === Infinity) return;
      b.beamTimer -= dt;
      if (b.beamTimer > 0) return;
      b.beamTimer = cfg.everyS[b.phase - 1]!;
      b.beam = { angle: this.towards(e), age: 0 };
      this.emit('beamCharge', e.x, e.y, b.beam.angle, e.radius, e.kind);
      return;
    }
    const { beam } = b, fireAt = cfg.followS + cfg.holdS, before = beam.age;
    beam.age += dt;
    if (beam.age < cfg.followS) beam.angle = this.towards(e);
    if (before < fireAt && beam.age >= fireAt) this.emit('beam', e.x, e.y, beam.angle, e.radius, e.kind);
    if (beam.age >= fireAt + cfg.fireS) b.beam = null;
  }

  /** Is the rocket in a beam that's being fired? */
  private inBeam(e: Enemy): boolean {
    const beam = e.boss?.beam, cfg = G.dread.beam;
    if (!beam || beam.age < cfg.followS + cfg.holdS) return false;
    const dx = this.rocket.x - e.x, dy = this.rocket.y - e.y, c = Math.cos(beam.angle), s = Math.sin(beam.angle);
    return dx * c + dy * s > 0 && Math.abs(dy * c - dx * s) < G.rocket.hitRadius + cfg.halfWidth;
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

  private cool(dt: number): void {
    this.heat = Math.max(0, this.heat - (this.overheated ? G.heat.lockedCoolPerS : G.heat.coolPerS) * dt);
    if (!this.overheated) return;
    this.triggerQueued = false; // or it would go off by itself later
    if (this.heat > G.heat.backAt) return;
    this.overheated = false;
    this.emit('cooled', this.rocket.x, this.rocket.y, 0, G.rocket.ringRadius);
  }

  /** Somewhere to stay is somewhere to be aimed at. */
  private updateStrike(dt: number): void {
    const cfg = G.strike, { x, y } = this.rocket, { strike, post } = this;
    if (strike) {
      strike.age += dt;
      if (strike.age < cfg.aimS) return;
      this.strike = null;
      this.emit('strike', strike.x, strike.y, 0, cfg.radius);
      if (this.nearRocket(strike, cfg.radius) && this.rocket.invulnerable <= 0) this.damage(strike.x, strike.y);
      return;
    }
    if (Math.hypot(x - post.x, y - post.y) > cfg.stayMm) this.post = { x, y, for: 0 };
    else if (this.enemies.length > 0 && (post.for += dt) >= this.level.stayS) {
      this.strike = { x, y, age: 0 };
      this.post = { x, y, for: 0 };
      this.emit('target', x, y, 0, cfg.radius);
    }
  }

  /** One press fires everything the rocket has. */
  private fire(): void {
    this.triggerQueued = false;
    this.cooldown = G.shot.minGapS;
    this.fired++;
    this.heat += G.heat.perPress + G.heat.perPower * this.power;
    if (this.heat >= 1) {
      this.heat = 1;
      this.overheated = true;
      this.emit('overheat', this.rocket.x, this.rocket.y, 0, G.rocket.ringRadius);
    }
    const { x, y, heading } = this.rocket, w = weaponsAt(this.power), M = G.weapons.missile;
    const to = G.rocket.muzzle;
    this.emit('fire', x + Math.cos(heading) * to, y + Math.sin(heading) * to, heading, this.power);
    const bolt = G.weapons.plasma[w.plasma]!;
    for (const [side, turn] of G.weapons.barrels[w.blaster]!) this.shoot(side!, heading + turn!, G.shot.speed, bolt, 0);
    for (let i = 0; i < w.missile; i++) this.shoot(0, heading + (((this.fired + i) % 2) * 2 - 1) * M.launchRad, M.speed, M, M.lifeS);
  }

  private shoot(side: number, angle: number, speed: number, { damage, radius }: { damage: number; radius: number }, homing: number): void {
    const { heading } = this.rocket, c = Math.cos(angle), s = Math.sin(angle);
    const x = this.rocket.x - Math.sin(heading) * side, y = this.rocket.y + Math.cos(heading) * side;
    const from = G.rocket.hitRadius, to = G.rocket.muzzle, how = { damage, radius, volley: this.fired };
    // Shots appear past the hull, so first check the space they skip over.
    if (this.meet(x + c * from, y + s * from, x + c * to, y + s * to, true, how)) return;
    const shot = launch(this.shots, x + c * to, y + s * to, angle, speed);
    if (shot) Object.assign(shot, how, { homing });
  }

  /** Whether shooting at it does any good at the moment. */
  private worthShooting(e: Enemy): boolean {
    return e.health > 0 && !e.hidden && e.entered && !(e.kind === 'hive' && e.boss!.open <= 0);
  }

  private steerMissiles(dt: number): void {
    const M = G.weapons.missile;
    for (const s of this.shots) {
      if (!s.active || s.homing <= 0) continue;
      s.homing -= dt;
      if (s.homing <= 0) { s.active = false; continue; }
      let best: Enemy | null = null, nearest = Infinity;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - s.x, e.y - s.y);
        if (d < nearest && this.worthShooting(e)) { nearest = d; best = e; }
      }
      if (!best) continue;
      const now = Math.atan2(s.vy, s.vx), limit = M.turnRate * dt;
      const a = now + Math.max(-limit, Math.min(limit, wrap(Math.atan2(best.y - s.y, best.x - s.x) - now)));
      s.vx = Math.cos(a) * M.speed;
      s.vy = Math.sin(a) * M.speed;
    }
  }

  private collideShots(): void {
    for (const s of this.shots) {
      if (s.active && this.meet(s.px, s.py, s.x, s.y, false, s)) s.active = false;
    }
  }

  /** Apply a shot's path to the first thing it meets. Returns true if it hit. */
  private meet(x0: number, y0: number, x1: number, y1: number, still: boolean, shot: Pick<Shot, 'damage' | 'radius' | 'volley'>): boolean {
    let first = Infinity;
    let enemy: Enemy | null = null;
    let incoming: Shot | null = null;
    for (const e of this.enemies) {
      if (e.health <= 0 || e.hidden) continue;
      const t = sweep(x0, y0, x1, y1, still ? e.x : e.px, still ? e.y : e.py, e.x, e.y,
        e.radius + shot.radius);
      if (t !== null && t < first) { first = t; enemy = e; }
    }
    for (const o of this.enemyShots) {
      if (!o.active) continue;
      const t = sweep(x0, y0, x1, y1, still ? o.x : o.px, still ? o.y : o.py, o.x, o.y,
        G.enemyShot.radius + shot.radius);
      if (t !== null && t < first) { first = t; incoming = o; enemy = null; }
    }
    if (first === Infinity) return false;
    const x = x0 + (x1 - x0) * first, y = y0 + (y1 - y0) * first;
    if (incoming && !enemy) {
      incoming.active = false;
      this.land(shot.volley);
      this.emit('shotDestroyed', x, y, 0, G.enemyShot.radius);
      return true;
    }
    this.hit(enemy!, x, y, shot.damage, shot.volley);
    return true;
  }

  private land(volley: number): void {
    if (this.scored.has(volley)) return;
    this.scored.add(volley);
    this.landed++;
  }

  /** Does a boss keep out a shot that lands on this side of it? */
  private shielded(e: Enemy, outward: number): boolean {
    const b = e.boss, off = (gap: number) => Math.abs(wrap(outward - b!.ringAngle - gap));
    switch (e.kind) {
      case 'boss': return off(0) > G.boss.openingRad / 2;
      case 'hive': return b!.open <= 0;
      case 'dread': return b!.phase < 3 && Math.min(off(0), off(Math.PI)) > G.dread.openingRad / 2;
      default: return false;
    }
  }

  private hit(e: Enemy, x: number, y: number, damage = 1, volley = this.fired): void {
    const outward = Math.atan2(y - e.y, x - e.x);
    if (this.shielded(e, outward)) {
      this.emit('blocked', x, y, outward, G.shot.radius, e.kind);
      return;
    }
    this.land(volley);
    e.health -= damage;
    e.flash = 0.1;
    if (e.health <= 0) {
      this.kill(e);
      return;
    }
    this.emit('hit', x, y, outward, e.radius, e.kind);
    if (!e.boss) return;
    const next = G.phases[e.kind as BossKind][e.boss.phase - 1];
    if (next === undefined || e.health > next) return;
    e.boss.phase++;
    e.boss.beam = null;
    if (e.kind === 'hive') this.closeHive(e);
    this.drop(e.x, e.y + e.radius + 6); // below it, where it can be reached
    this.emit('bossPhase', e.x, e.y, 0, e.radius, e.kind);
  }

  private kill(e: Enemy): void {
    this.score += G.enemies[e.kind].score * this.multiplier;
    this.streak++;
    this.emit('kill', e.x, e.y, 0, e.radius, e.kind);
    if (e.drop) this.drop(e.x, e.y);
    if (e.kind === 'mine') {
      const from = this.random() * TAU;
      for (let i = 0; i < G.mine.shots; i++) this.enemyFire(e, from + (i * TAU) / G.mine.shots, G.mine.shotSpeed);
    }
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
    if (isBoss(e.kind)) {
      this.enemies = [];
      this.entries = [];
      for (const s of this.enemyShots) s.active = false;
    }
  }

  // ---- power ups ----

  private drop(x: number, y: number): void {
    this.pickups.push({ x, y, px: x, py: y, vx: 0, vy: G.pickup.fall, age: 0 });
  }

  private updatePickups(dt: number): void {
    const cfg = G.pickup, r = this.rocket;
    for (const p of this.pickups) {
      p.age += dt;
      p.px = p.x; p.py = p.y;
      const dx = r.x - p.x, dy = r.y - p.y, d = Math.hypot(dx, dy);
      // The rocket pulls it in once it's close.
      const pull = p.age > 0.5 && d < cfg.pullMm ? 1 - d / cfg.pullMm + 0.25 : 0;
      p.vx = d > 0 ? (dx / d) * cfg.pullSpeed * pull : 0;
      p.vy = cfg.fall * (pull > 0 ? 0 : 1) + (d > 0 ? (dy / d) * cfg.pullSpeed * pull : 0);
      p.x = Math.max(6, Math.min(this.width - 6, p.x + p.vx * dt));
      p.y += p.vy * dt;
      if (Math.hypot(r.x - p.x, r.y - p.y) < G.rocket.ringRadius) this.collect(p);
    }
    this.pickups = this.pickups.filter((p) => p.age !== Infinity && p.y < this.height + 8);
  }

  private collect(p: Pickup): void {
    const kind = this.nextPickup;
    p.age = Infinity;
    if (kind !== 'shield') this.power++;
    else if (this.shields < G.rocket.shields) this.shields++;
    else this.score += G.pickup.spareScore;
    this.emit('pickup', p.x, p.y, 0, this.power, kind);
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
      if (e.health <= 0 || e.hidden) continue;
      if (this.inBeam(e)) {
        this.damage(e.x, e.y);
        return;
      }
      const t = sweep(r.px, r.py, r.x, r.y, e.px, e.py, e.x, e.y, G.rocket.hitRadius + e.radius);
      if (t === null) continue;
      // Ramming something destroys it, but earns nothing and does not split it.
      if (e.kind === 'gunship') e.health -= 2;
      else if (e.kind !== 'turret' && e.kind !== 'pod' && !isBoss(e.kind)) e.health = 0;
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
    else if (this.power > this.level.power) {
      this.power--;
      this.emit('powerDown', r.x, r.y, 0, this.power, ORDER[this.power]!);
    }
  }

  private finish(outcome: 'won' | 'lost'): void {
    this.outcome = outcome;
    this.triggerQueued = false;
    this.emit(outcome, this.rocket.x, this.rocket.y, 0, G.rocket.ringRadius);
  }
}
