import { Container, Graphics, Sprite } from 'pixi.js';
import type { Shapes } from '../clash/shapes';
import { CONFIG } from '../config';
import type { Art } from './art';
import type { BossKind, Enemy } from './entities';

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

/** Swings from side to side, and leans into it. */
class Weaver extends Actor {
  private readonly body = new Container();
  private readonly glow: Sprite;

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    this.box.addChild(this.body);
    this.glow = glowOf(shapes, 16, 0x3dffc8, this.body);
    this.part('weaver', this.body);
    this.flash('weaver', this.body);
  }

  protected move(): void {
    const e = this.enemy, lean = Math.sin(e.age * G.weaver.swingRate);
    this.body.rotation = e.angle + UP;
    this.body.skew.y = lean * 0.14;
    this.body.scale.x = 1 - Math.abs(Math.sin(this.age * 6.5)) * 0.16; // its wings beat
    this.glow.alpha = 0.3 + 0.5 * Math.max(0, 1 - e.fireTimer / 0.5);
  }
}

/** Turns slowly and pulses, faster the closer it is to going off. */
class Mine extends Actor {
  private readonly body = new Container();
  private readonly heart: Sprite;

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    this.box.addChild(this.body);
    glowOf(shapes, 24, 0x9a3dff, this.box).alpha = 0.3;
    this.part('mine', this.body);
    this.flash('mine', this.body);
    this.heart = glowOf(shapes, 12, 0xffa53d, this.box);
  }

  protected move(): void {
    const hurt = 1 - this.enemy.health / G.enemies.mine.health, beat = Math.sin(this.age * (5 + hurt * 16));
    this.body.rotation = this.enemy.angle;
    this.body.scale.set(1 + beat * 0.03 * (1 + hurt));
    this.heart.width = this.heart.height = 11 + hurt * 7 + beat * 3;
    this.heart.alpha = 0.55 + beat * 0.3;
  }
}

/** One of the hive's guards. Its eye lights up before it fires. */
class Pod extends Actor {
  private readonly eye: Sprite;

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    this.part('pod');
    this.flash('pod', this.box);
    this.eye = glowOf(shapes, 9, 0xc9ff5a, this.box);
  }

  protected move(): void {
    this.box.rotation = this.age * 0.6 + this.enemy.slot;
    this.box.scale.set(Math.max(0.01, outBack(Math.min(1, this.age / 0.7))) * (1 + 0.03 * Math.sin(this.age * 4 + this.enemy.slot)));
    this.eye.alpha = 0.35 + 0.6 * Math.max(0, 1 - this.enemy.fireTimer / 0.6);
  }
}

class Gunship extends Actor {
  private readonly body = new Container();
  private readonly fires: Sprite[];
  private readonly charges: Sprite[];
  private aim: number;
  private timer: number;
  private kick = 0;

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    this.aim = e.angle;
    this.timer = e.fireTimer;
    this.box.addChild(this.body);
    this.fires = [-1.6, 1.6].map((x) => {
      const f = new Sprite(shapes.spark); // its bright end is on the right
      f.anchor.set(1, 0.5);
      f.rotation = -UP;
      f.position.set(x, 7);
      f.tint = 0xff8a3a;
      f.blendMode = 'add';
      this.body.addChild(f);
      return f;
    });
    this.part('gunship', this.body);
    this.flash('gunship', this.body);
    this.charges = [-5.3, 5.3].map((x) => { const c = glowOf(shapes, 1, 0xff6a3a, this.body); c.position.set(x, -7.4); return c; });
  }

  protected move(dt: number, clock: number): void {
    const e = this.enemy, off = e.angle - this.aim;
    if (e.fireTimer > this.timer) this.kick = 1;
    this.timer = e.fireTimer;
    this.kick *= Math.exp(-8 * dt);
    this.aim += (off - TAU * Math.round(off / TAU)) * Math.min(1, dt * 7);
    this.body.rotation = this.aim + UP;
    this.body.position.set(-Math.cos(this.aim) * this.kick * 1.8, -Math.sin(this.aim) * this.kick * 1.8);
    this.fires.forEach((f, i) => { f.width = 10 + 3 * Math.sin(clock * 37 + i * 2); f.height = 3.6; });
    const soon = e.target ? 0 : Math.max(0, 1 - e.fireTimer / 0.8);
    for (const c of this.charges) { c.width = c.height = 2 + soon * 7 + this.kick * 10; c.alpha = Math.max(soon, this.kick); }
  }
}

/** Almost out of sight while it moves, and then all there. */
class Phantom extends Actor {
  private readonly body = new Container();
  private readonly glow: Sprite;
  private readonly charge: Sprite;
  private seen = 0;

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    this.glow = glowOf(shapes, 22, 0x7f9dff, this.box);
    this.box.addChild(this.body);
    this.part('phantom', this.body);
    this.flash('phantom', this.body);
    this.charge = glowOf(shapes, 1, 0xff5d8a, this.body);
    this.charge.y = -6;
  }

  protected move(dt: number, clock: number): void {
    const e = this.enemy, going = !e.hidden && G.phantom.seenS - e.age < 0.35; // it starts to fade before it goes
    this.seen += ((e.hidden ? 0 : going ? 0.55 : 1) - this.seen) * Math.min(1, dt * 11);
    this.body.rotation = e.angle + UP;
    this.body.alpha = 0.1 + 0.05 * Math.sin(clock * 9) + this.seen * 0.88;
    this.body.scale.set(1 + (1 - this.seen) * 0.3, 1 - (1 - this.seen) * 0.25);
    this.glow.alpha = 0.1 + this.seen * 0.3;
    const soon = e.hidden || e.fireTimer === Infinity ? 0 : Math.max(0, 1 - e.fireTimer / G.phantom.fireAfterS);
    this.charge.width = this.charge.height = 1 + soon * 9;
    this.charge.alpha = soon;
  }
}

/** What the scene needs to know about any boss. */
export abstract class Boss extends Actor {
  /** After its last hit, from 0 to 1 until it blows up. */
  dying = 0;
  protected struck = 0;

  /** A shot has bounced off it. */
  block(): void { this.struck = 1; }

  /** It has gone up a phase. */
  abstract anger(): void;

  protected get hurt(): number { return 1 - this.enemy.health / G.enemies[this.enemy.kind].health; }
}

const RINGS = {
  boss: { name: 'station', ways: 1, opening: G.boss.openingRad, glow: 0x7b4fd0, light: 0xb6ff6b, beam: 0x62ff1f },
  dread: { name: 'dread', ways: 2, opening: G.dread.openingRad, glow: 0xd0502f, light: 0xff7a4a, beam: 0xff5a1f },
} as const;

/** The mining station and the dreadnought: a core that turns, a body that doesn't, and a ring with a way in, or two. */
class Station extends Boss {
  readonly ring = new Container();
  readonly body = new Container();
  private readonly band: Sprite;
  private readonly bloom: Sprite;
  private readonly core = new Container();
  private readonly light: Sprite;
  private readonly beam = new Graphics();
  private readonly look: (typeof RINGS)[keyof typeof RINGS];
  private readonly laser = new Graphics();
  private change = 1; // from 0 to 1 as a new ring comes in
  private broken = 0; // from 0 to 1 as the last ring goes

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    const look = this.look = RINGS[e.kind as keyof typeof RINGS], half = look.opening / 2, r = e.radius;
    glowOf(shapes, r * 5, look.glow, this.box).alpha = 0.45;
    // Light pours out of the way in, so it is clear where to aim.
    for (let i = 0; i < 16 * look.ways; i++) {
      const way = -UP + (i % look.ways) * Math.PI, k = Math.floor(i / look.ways), side = half * (1 - k * 0.012);
      this.beam.moveTo(0, 0).arc(0, 0, r + 1 + k * 1.2, way - side, way + side).closePath().fill({ color: look.beam, alpha: 0.035 });
    }
    this.laser.blendMode = 'add';
    this.box.addChild(this.laser);
    this.beam.blendMode = 'add';
    this.box.addChild(this.body);
    this.part(`${look.name}-body`, this.body);
    this.flash(`${look.name}-body`, this.body);
    this.light = glowOf(shapes, 30, look.light, this.body);
    this.body.addChild(this.core);
    this.part(`${look.name}-core`, this.core);
    this.flash(`${look.name}-core`, this.core);
    this.box.addChild(this.ring);
    this.ring.addChild(this.beam);
    this.band = this.part(`${look.name}-ring`, this.ring);
    this.bloom = this.art.sprite(`${look.name}-ring`, true);
    this.ring.addChild(this.bloom);
  }

  /** Swaps the ring for the red one, or loses it for good. */
  anger(): void {
    if (this.enemy.boss!.phase === 3) { this.broken = 0.001; return; }
    this.band.texture = this.bloom.texture = this.art.texture(`${this.look.name}-ring-angry`);
    this.change = 0;
  }

  protected move(dt: number, clock: number): void {
    const e = this.enemy, b = e.boss!, { hurt } = this;
    this.struck *= Math.exp(-7 * dt);
    this.change = Math.min(1, this.change + dt / 0.5);
    this.ring.rotation = b.ringAngle + UP;
    // The new ring closes in from outside. It always ends at the size that the rules use.
    this.ring.scale.set(1 + (1 - outBack(this.change)) * 0.6);
    if (this.broken > 0) {
      this.broken = Math.min(1, this.broken + dt / 0.6);
      this.ring.scale.set(1 + this.broken * 1.4);
      this.ring.alpha = 1 - this.broken;
    }
    this.drawLaser(clock);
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
      this.laser.clear();
    }
  }

  /** A thin line while it aims, which stops moving and turns white just before the real thing. */
  private drawLaser(clock: number): void {
    const g = this.laser.clear(), { beam } = this.enemy.boss!, cfg = G.dread.beam;
    if (!beam) return;
    const c = Math.cos(beam.angle), s = Math.sin(beam.angle), far = 400, line = (width: number, color: number, alpha: number) => g.moveTo(0, 0).lineTo(c * far, s * far).stroke({ width, color, alpha });
    const fireAt = cfg.followS + cfg.holdS, held = beam.age >= cfg.followS;
    if (beam.age < fireAt) {
      const near = beam.age / fireAt, blink = held ? 0.6 + 0.4 * Math.sin(clock * 45) : 1;
      line(cfg.halfWidth * 2, 0xff3b2a, 0.08 + near * 0.12);
      line(held ? 0.9 : 0.5, held ? 0xffffff : 0xff6a4a, (0.35 + near * 0.5) * blink);
      return;
    }
    const t = (beam.age - fireAt) / cfg.fireS, k = Math.min(1, t * 9) * Math.min(1, (1 - t) * 4) * (1 + 0.08 * Math.sin(clock * 90));
    for (const [w, color, alpha] of [[3.4, 0xff2a1a, 0.2], [2.4, 0xff5a2a, 0.35], [1.6, 0xffa05a, 0.7], [0.8, 0xffffff, 1]] as const) line(cfg.halfWidth * w * Math.max(0.02, k), color, alpha);
  }
}

/** The hive: an eye behind six lids, which open once its pods have gone. */
class Hive extends Boss {
  private readonly body = new Container();
  private readonly core: Container = new Container();
  private readonly lids: Container[];
  private readonly light: Sprite;
  private open = 0; // from 0 to 1

  constructor(art: Art, shapes: Shapes, e: Enemy) {
    super(art, shapes, e);
    glowOf(shapes, e.radius * 5, 0xc23aa8, this.box).alpha = 0.4;
    this.box.addChild(this.body);
    this.part('hive-body', this.body);
    this.flash('hive-body', this.body);
    this.light = glowOf(shapes, 40, 0xc9ff5a, this.box);
    this.box.addChild(this.core);
    this.part('hive-core', this.core);
    this.flash('hive-core', this.core);
    this.lids = Array.from({ length: 6 }, (_, i) => {
      const lid = new Container();
      lid.rotation = (i / 6) * TAU;
      this.part('hive-lid', lid);
      this.box.addChild(lid);
      return lid;
    });
  }

  anger(): void { this.struck = 1; }

  protected move(dt: number, clock: number): void {
    const { hurt } = this, b = this.enemy.boss!;
    this.struck *= Math.exp(-7 * dt);
    const closing = b.open > 0 && b.open < 1 ? 0.75 + 0.1 * Math.sin(clock * 30) : 1; // it shivers before it shuts
    this.open += ((b.open > 0 || this.dying > 0 ? closing : 0) - this.open) * Math.min(1, dt * 7);
    this.body.rotation = Math.sin(this.age * 0.5) * 0.25;
    this.body.scale.set(1 + 0.025 * Math.sin(this.age * (2 + hurt * 4)) + this.struck * 0.03);
    this.lids.forEach((lid, i) => {
      const a = lid.rotation - UP, out = this.open * 13 + this.struck * 0.8 * Math.sin(clock * 60 + i);
      lid.position.set(Math.cos(a) * out, Math.sin(a) * out);
      lid.scale.set(1 - this.open * 0.55);
    });
    const beat = Math.sin(clock * (4 + hurt * 8));
    this.core.scale.set((0.85 + this.open * 0.2) * (1 + beat * 0.03) + this.dying * 0.25);
    this.light.width = this.light.height = 26 + this.open * 44 + beat * 4 + this.dying * 60;
    this.light.alpha = 0.2 + this.open * 0.5;
    if (this.dying > 0) this.body.position.set(wide(-1, 1) * this.dying, wide(-1, 1) * this.dying);
  }
}

/** What each boss is made of, for the bits that come off it. */
export const DEBRIS: Record<BossKind, { light: number; ring: number; dark: number; pale: number; flash: number }> = {
  boss: { light: 0xb6ff6b, ring: 0xb9a3ff, dark: 0x4fb02c, pale: 0xf3ffd9, flash: 0xeaffc8 },
  hive: { light: 0xd9ff6b, ring: 0xf06ab8, dark: 0xb03a98, pale: 0xffe3f6, flash: 0xffd9f4 },
  dread: { light: 0xff9a4a, ring: 0xffb347, dark: 0xd8323f, pale: 0xfff3d9, flash: 0xffd0a8 },
};

export function makeActor(art: Art, shapes: Shapes, e: Enemy): Actor {
  switch (e.kind) {
    case 'drone': return new Drone(art, shapes, e);
    case 'turret': return new Turret(art, shapes, e);
    case 'weaver': return new Weaver(art, shapes, e);
    case 'mine': return new Mine(art, shapes, e);
    case 'pod': return new Pod(art, shapes, e);
    case 'gunship': return new Gunship(art, shapes, e);
    case 'phantom': return new Phantom(art, shapes, e);
    case 'hive': return new Hive(art, shapes, e);
    case 'boss':
    case 'dread': return new Station(art, shapes, e);
    default: return new Rock(art, shapes, e);
  }
}
