import { Container, Graphics, Sprite } from 'pixi.js';
import type { Shapes } from '../clash/shapes';
import { CONFIG } from '../config';
import type { Art } from './art';
import type { Enemy } from './entities';

const G = CONFIG.game;
const TAU = Math.PI * 2, UP = Math.PI / 2; // the drawings point up, and an angle of 0 is to the right

export const outBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
export const wide = (min: number, max: number) => min + Math.random() * (max - min);
export const glowOf = (shapes: Shapes, mm: number, tint: number, parent: Container): Sprite => {
  const s = new Sprite(shapes.glow);
  s.anchor.set(0.5);
  s.width = s.height = mm;
  s.tint = tint;
  s.blendMode = 'add';
  parent.addChild(s);
  return s;
};

/** What an enemy looks like. Sizes are mm. */
export abstract class Actor {
  readonly box = new Container();
  /** It has already been seen to blow up. */
  gone = false;
  protected age = 0;
  private readonly flashes: Sprite[] = [];

  constructor(protected readonly art: Art, protected readonly shapes: Shapes, readonly enemy: Enemy) {}

  update(dt: number, alpha: number, clock: number): void {
    const e = this.enemy;
    this.age += dt;
    this.box.position.set(e.px + (e.x - e.px) * alpha, e.py + (e.y - e.py) * alpha);
    for (const f of this.flashes) f.alpha = Math.min(1, e.flash / 0.1);
    this.move(dt, clock);
  }

  protected abstract move(dt: number, clock: number): void;

  protected part(name: string, parent: Container = this.box): Sprite {
    const s = this.art.sprite(name);
    parent.addChild(s);
    return s;
  }

  /** The same picture again on top, which lights it up when it's hit. */
  protected flash(name: string, parent: Container): void {
    const s = this.art.sprite(name, true);
    s.alpha = 0;
    parent.addChild(s);
    this.flashes.push(s);
  }
}

class Rock extends Actor {
  private readonly turning = new Container();
  private readonly crack: Sprite | null = null;

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    const large = e.kind === 'large', name = large ? `asteroid-large-${(e.shape % 3) + 1}` : `asteroid-small-${(e.shape % 4) + 1}`;
    this.box.addChild(this.turning);
    this.part(name, this.turning);
    if (large) this.crack = this.part('crack-1', this.turning);
    this.flash(name, this.turning);
    // The light stays at the top left while the rock turns.
    const shade = new Sprite(shapes.glow), r = e.radius;
    shade.anchor.set(0.5);
    shade.tint = 0x0a0614;
    shade.width = shade.height = r * 2.1;
    shade.position.set(r * 0.36, r * 0.42);
    shade.alpha = 0.75;
    this.box.addChild(shade);
  }

  protected move(): void {
    const e = this.enemy;
    this.turning.rotation = e.angle;
    if (!this.crack) return;
    const hits = G.enemies.large.health - e.health;
    this.crack.visible = hits > 0;
    if (hits > 0) this.crack.texture = this.art.texture(`crack-${Math.min(2, hits)}`);
    this.crack.alpha = 0.8 + 0.2 * Math.sin(this.age * 14);
  }
}

class Drone extends Actor {
  private readonly body = new Container();
  private readonly flame: Sprite;
  private readonly eye: Sprite;
  private last: number;
  private bank = 0;

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    this.last = e.angle;
    this.box.addChild(this.body);
    this.flame = new Sprite(shapes.spark); // its bright end is on the right
    this.flame.anchor.set(1, 0.5);
    this.flame.rotation = -UP;
    this.flame.position.set(0, 2.6);
    this.flame.tint = 0xd86bff;
    this.flame.blendMode = 'add';
    this.body.addChild(this.flame);
    glowOf(shapes, 7, 0xb54dff, this.body).position.y = 4;
    this.part('drone', this.body);
    this.flash('drone', this.body);
    this.eye = glowOf(shapes, 7, 0xff9df0, this.body);
    this.eye.y = -0.7;
  }

  protected move(dt: number, clock: number): void {
    const { angle } = this.enemy;
    if (dt > 0) {
      const turn = angle - this.last - TAU * Math.round((angle - this.last) / TAU);
      this.bank += (Math.max(-1, Math.min(1, turn / dt / G.droneTurnRate)) - this.bank) * Math.min(1, dt * 8);
      this.last = angle;
    }
    // It leans into its turns, and never flies quite straight.
    this.body.rotation = angle + UP + Math.sin(this.age * 7) * 0.09;
    this.body.scale.set((1 - Math.abs(this.bank) * 0.28) * (1 + 0.05 * Math.sin(this.age * 23)), 1);
    this.body.skew.y = this.bank * 0.16;
    this.flame.width = 8 + 2.5 * Math.sin(clock * 41 + this.enemy.shape);
    this.flame.height = 3.4;
    this.eye.alpha = 0.45 + 0.35 * Math.sin(this.age * 6);
  }
}

class Turret extends Actor {
  private readonly gun = new Container();
  private readonly charge: Sprite;
  private kick = 0;
  private timer: number;
  private aim: number;

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    this.timer = e.fireTimer;
    this.aim = e.angle;
    glowOf(shapes, 26, 0xff8a2a, this.box).alpha = 0.3;
    this.part('turret-base');
    this.flash('turret-base', this.box);
    this.box.addChild(this.gun);
    this.part('turret-barrel', this.gun);
    this.flash('turret-barrel', this.gun);
    this.charge = glowOf(shapes, 1, 0xff5d5d, this.gun);
    this.charge.y = -10;
  }

  protected move(dt: number): void {
    const e = this.enemy;
    if (e.fireTimer > this.timer) this.kick = 1; // it has just fired
    this.timer = e.fireTimer;
    this.kick *= Math.exp(-9 * dt);
    const off = e.angle - this.aim;
    this.aim += (off - TAU * Math.round(off / TAU)) * Math.min(1, dt * 14);
    const back = this.kick * 2.4;
    this.gun.rotation = this.aim + UP;
    this.gun.position.set(-Math.cos(this.aim) * back, -Math.sin(this.aim) * back);
    this.box.scale.set(outBack(Math.min(1, this.age / 0.5)));
    // It glows before it fires, so there is time to get out of the way.
    const soon = e.target ? 0 : Math.max(0, 1 - e.fireTimer / 0.7);
    this.charge.width = this.charge.height = 2 + soon * 9 + this.kick * 12;
    this.charge.alpha = Math.max(soon, this.kick);
  }
}

/** The mining station: a core that turns, a body that doesn't, and a ring with a way in. */
export class Station extends Actor {
  readonly ring = new Container();
  readonly body = new Container();
  private readonly band: Sprite;
  private readonly bloom: Sprite;
  private readonly core = new Container();
  private readonly light: Sprite;
  private readonly beam = new Graphics();
  private struck = 0;
  private change = 1; // from 0 to 1 as a new ring comes in
  /** After its last hit, from 0 to 1 until it blows up. */
  dying = 0;

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    const half = G.boss.openingRad / 2, r = e.radius;
    glowOf(shapes, r * 5, 0x7b4fd0, this.box).alpha = 0.45;
    // Green light pours out of the way in, so it is clear where to aim.
    for (let i = 0; i < 16; i++) {
      this.beam.moveTo(0, 0).arc(0, 0, r + 1 + i * 1.2, -UP - half * (1 - i * 0.012), -UP + half * (1 - i * 0.012)).closePath().fill({ color: 0x62ff1f, alpha: 0.035 });
    }
    this.beam.blendMode = 'add';
    this.box.addChild(this.body);
    this.part('station-body', this.body);
    this.flash('station-body', this.body);
    this.light = glowOf(shapes, 30, 0xb6ff6b, this.body);
    this.body.addChild(this.core);
    this.part('station-core', this.core);
    this.flash('station-core', this.core);
    this.box.addChild(this.ring);
    this.ring.addChild(this.beam);
    this.band = this.part('station-ring', this.ring);
    this.bloom = this.art.sprite('station-ring', true);
    this.ring.addChild(this.bloom);
  }

  /** A shot has bounced off the ring. */
  block(): void { this.struck = 1; }

  /** Swaps the ring for the red one. */
  anger(): void {
    this.band.texture = this.bloom.texture = this.art.texture('station-ring-angry');
    this.change = 0;
  }

  protected move(dt: number, clock: number): void {
    const e = this.enemy, b = e.boss!, hurt = 1 - e.health / G.enemies.boss.health;
    this.struck *= Math.exp(-7 * dt);
    this.change = Math.min(1, this.change + dt / 0.5);
    this.ring.rotation = b.ringAngle + UP;
    // The new ring closes in from outside. It always ends at the size that the rules use.
    this.ring.scale.set(1 + (1 - outBack(this.change)) * 0.6);
    this.bloom.alpha = 0.25 + 0.15 * Math.sin(clock * (b.phase === 1 ? 5 : 11)) + this.struck * 0.9;
    this.beam.alpha = 0.75 + 0.25 * Math.sin(clock * 4);
    const beat = Math.sin(clock * (3 + hurt * 9));
    this.core.rotation = clock * 0.3 + this.dying * this.dying * 14;
    this.core.scale.set(1 + beat * 0.025 + this.dying * 0.25);
    this.light.width = this.light.height = 30 + beat * 4 + this.dying * 60;
    this.light.alpha = 0.55 + beat * 0.15 + this.dying * 0.4;
    if (this.dying > 0) {
      this.body.position.set(wide(-1, 1) * this.dying, wide(-1, 1) * this.dying);
      this.ring.visible = false;
    }
  }
}

export function makeActor(art: Art, shapes: Shapes, e: Enemy): Actor {
  switch (e.kind) {
    case 'drone': return new Drone(art, shapes, e);
    case 'turret': return new Turret(art, shapes, e);
    case 'boss': return new Station(art, shapes, e);
    default: return new Rock(art, shapes, e);
  }
}
