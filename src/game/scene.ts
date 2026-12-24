import { type Application, Container, Graphics, Rectangle, Sprite, Texture, TilingSprite } from 'pixi.js';
import { Lens } from '../clash/lens';
import { Particles } from '../clash/particles';
import { makeShapes, type Shapes } from '../clash/shapes';
import { CONFIG } from '../config';
import type { FingerTracker } from '../piece';
import { type Actor, Boss, DEBRIS, glowOf, makeActor, outBack, wide } from './actors';
import type { Art } from './art';
import type { BossKind, Enemy, EnemyKind, Entry, PickupKind, Shot } from './entities';
import type { Phase } from './flow';
import { Hud } from './hud';
import { type GameEventType, type GameSound, isBoss, type Pose2, weaponsAt, type World } from './world';

const G = CONFIG.game, R = G.rocket.ringRadius;
const TAU = Math.PI * 2, UP = Math.PI / 2; // the drawings point up, and an angle of 0 is to the right
const FINE = 5; // the particles were made for pixels, so give them 5 to the mm
const ICE = 0x7fe3ff, AMBER = 0xffb347, RED = 0xff5d5d, GREEN = 0xb6ff6b, VIOLET = 0xb9a3ff, PINK = 0xff7ad9, SAND = 0xc9b79c, MINT = 0x7ee0a1, GOLD = 0xffd166;
const INWARD = { left: 0, right: Math.PI, top: Math.PI / 2 } as const;
/** The colour of space in each level, for the clouds far off and near. */
const SKIES = [[0xffffff, 0xffffff], [0x5affc8, 0x66ffb0], [0xff8a7a, 0xff9a5a]] as const;
const PICKUPS: Record<PickupKind, { colour: number; text: string }> = {
  blaster: { colour: ICE, text: 'More blasters' }, plasma: { colour: 0xb06aff, text: 'Hotter plasma' }, missile: { colour: 0xff9a2e, text: 'Homing missile' }, shield: { colour: MINT, text: 'Shield mended' },
};
/** What small enemies are made of. */
const BITS: Partial<Record<EnemyKind, { size: number; colour: number; dark: number }>> = {
  drone: { size: 15, colour: PINK, dark: 0x8a2a80 }, weaver: { size: 16, colour: 0x5fe8c8, dark: 0x0c5550 }, mine: { size: 20, colour: 0xb06aff, dark: 0x3a1470 },
  phantom: { size: 18, colour: 0xa3bcff, dark: 0x232a78 }, pod: { size: 19, colour: 0xf06ab8, dark: 0x8fd81e },
};
const CRUISE = 13, WARP = 620; // mm/s, for the nearest stars

export interface GameView {
  pose: Pose2;
  speed: number; // mm/s, for the flame
  phase: Phase;
  progress: number;
  clock: number; // real seconds, for things that move while time is stopped
  /** The hand being tracked, when playing without a Slidebit. */
  fingers: FingerTracker | null;
}

type Spec = Omit<Parameters<Particles['add']>[0], 'x' | 'y'>;
interface Star { sprite: Sprite; x: number; y: number; depth: number; size: number; twinkle: number; big: boolean }
interface Drifter { sprite: Sprite; x: number; y: number; depth: number; spin: number }
interface Blast { sprite: Sprite; age: number; length: number; size: number }
interface Ripple { x: number; y: number; from: number; to: number; age: number; length: number; colour: number; width: number }
interface Wreck { station: Boss; age: number; next: number }

/** Red round the edges of the screen, for danger. */
const edges = (): Texture => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!, g = ctx.createRadialGradient(64, 64, 34, 64, 64, 90);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, '#fff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return Texture.from(canvas);
};

/** Draws the game and everything that happens in it. Sizes are mm, apart from the lens, which works in CSS pixels. */
export class RocketScene {
  readonly particles = new Particles(G.show.maxParticles);
  private readonly shapes: Shapes = makeShapes();
  private readonly edge = edges();
  private readonly lens = new Lens();
  private readonly view = new Container(); // what the lens looks at
  private readonly space = new Container();
  private readonly world = new Container(); // what shakes
  private readonly clouds: { sprite: TilingSprite; depth: number }[];
  private readonly stars: Star[];
  private readonly drifters: Drifter[];
  private readonly alarm: Sprite;
  private readonly warnings = new Container();
  private readonly arrows: { box: Container; arrow: Sprite; light: Sprite }[] = [];
  private readonly enemies = new Container();
  private readonly actors = new Map<Enemy, Actor>();
  private readonly shots: Sprite[];
  private readonly enemyShots: Sprite[];
  private readonly blasts = new Container();
  private readonly lines = new Graphics(); // rings, timers and fingers
  private readonly hud: Hud;
  private readonly logo: Sprite;

  private readonly rocket = new Container();
  private readonly hull = new Container(); // leans as it moves
  private readonly flames: { sprite: Sprite; size: number }[];
  private readonly ring: Sprite;
  private readonly ringBloom: Sprite;
  private readonly ringHurt: Sprite;
  private readonly pointer: Sprite;
  private readonly aim: Sprite;
  private readonly aimDots: Sprite[];
  private readonly muzzle: Sprite;
  private readonly guns: Sprite[]; // one lit up for each barrel
  private readonly gifts: { box: Container; icon: Sprite; light: Sprite; kind: PickupKind | null }[] = [];
  private readonly giftBox = new Container();
  private readonly glare: Sprite;

  private playing: Blast[] = [];
  private readonly spare: Sprite[] = [];
  private ripples: Ripple[] = [];
  private wreck: Wreck | null = null;
  private game: World | null = null;
  private level = 0;
  private last: Pose2 = { x: 0, y: 0, heading: 0 };
  private flight = CRUISE; // how fast the stars go by
  private intro = 0; // seconds since play first started
  private started = false;
  private shake = 0;
  private lean = 0;
  private kick = 0; // recoil
  private flash = 0; // at the muzzle
  private struck = 0; // the shield, after a hit
  private healed = 0;
  private danger = 0;
  private puff = 0;
  private party = 0;
  private w = 1;
  private h = 1;
  private calm_ = false;

  constructor(private readonly app: Application, private readonly art: Art, private readonly s: number) {
    app.stage.eventMode = 'none';
    app.stage.addChild(this.view);
    this.view.addChild(this.space, this.world);
    this.view.filters = [this.lens.filter];
    this.lens.rift = 0;
    this.space.scale.set(s);
    this.world.scale.set(s);

    this.clouds = (['nebula-far', 'nebula-near'] as const).map((name, i) => {
      const { texture, mm } = art.get(name), sprite = new TilingSprite({ texture, width: 1, height: 1 });
      sprite.tileScale.set(mm);
      if (i === 1) sprite.blendMode = 'add';
      sprite.alpha = [0.75, 0.6][i]!;
      this.space.addChild(sprite);
      return { sprite, depth: [0.12, 0.3][i]! };
    });
    this.stars = Array.from({ length: 150 }, (_, i) => {
      const depth = 0.2 + 0.8 * ((i * 0.3819) % 1) ** 1.6, big = i % 17 === 0;
      const sprite = new Sprite(big ? art.texture('star') : this.shapes.dot);
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add';
      sprite.tint = [0xffffff, 0xbfd4ff, 0xd9c4ff, 0xffe2bd][i % 4]!;
      this.space.addChild(sprite);
      return { sprite, x: (i * 0.754877) % 1, y: (i * 0.56984) % 1, depth, size: big ? wide(2.6, 5) : 0.5 + depth * 0.8, twinkle: wide(0, TAU), big };
    });
    // Rocks a long way off, for depth.
    this.drifters = Array.from({ length: 9 }, (_, i) => {
      const depth = 0.3 + (i % 3) * 0.14, sprite = art.sprite(i % 4 === 0 ? 'asteroid-large-2' : `asteroid-small-${(i % 4) + 1}`);
      sprite.scale.set(sprite.scale.x * (i % 4 === 0 ? 0.3 : 0.35 + depth * 0.3));
      sprite.tint = [0x2c3150, 0x353a5e, 0x40456c][i % 3]!;
      this.space.addChild(sprite);
      return { sprite, x: (i * 0.618) % 1, y: (i * 0.387) % 1, depth, spin: wide(-0.3, 0.3) };
    });
    this.alarm = new Sprite(this.edge);
    this.alarm.tint = RED;
    this.alarm.blendMode = 'add';
    this.space.addChild(this.alarm);

    this.particles.solid.scale.set(1 / FINE);
    this.particles.bright.scale.set(1 / FINE);
    const shot = (name: string) => () => {
      const p = art.sprite(name);
      p.visible = false;
      return p;
    };
    this.shots = Array.from({ length: G.pools.shots }, shot('shot'));
    this.enemyShots = Array.from({ length: G.pools.enemyShots }, shot('enemy-shot'));
    const shots = new Container();
    shots.addChild(...this.enemyShots, ...this.shots);

    // The rocket. A Slidebit hides most of it, so the ring, the pointer and the end of the flame are outside.
    this.glare = glowOf(this.shapes, 90, ICE, this.rocket);
    this.aim = new Sprite(this.shapes.spark); // bright at its right end, so it goes on backwards
    this.aim.anchor.set(1, 0.5);
    this.aim.rotation = UP;
    this.aim.y = -(G.rocket.muzzle + 5);
    this.aim.tint = ICE;
    this.aim.blendMode = 'add';
    this.aim.width = G.rocket.aimLength;
    this.aim.height = 1;
    this.rocket.addChild(this.aim);
    this.aimDots = Array.from({ length: 4 }, () => glowOf(this.shapes, 3, ICE, this.rocket));
    this.rocket.addChild(this.hull);
    this.flames = [[0, 14.4, 1.25], [-12, 15.2, 0.5], [12, 15.2, 0.5]].map(([x, y, size]) => {
      const sprite = art.sprite('flame-1');
      sprite.position.set(x!, y!);
      this.hull.addChild(sprite);
      return { sprite, size: size! };
    });
    this.hull.addChild(art.sprite('rocket'));
    this.ring = art.sprite('shield');
    this.ringBloom = art.sprite('shield', true);
    this.ringHurt = art.sprite('shield-hurt');
    this.pointer = art.sprite('pointer');
    this.muzzle = glowOf(this.shapes, 1, 0xdff8ff, this.rocket);
    this.muzzle.y = -(G.rocket.muzzle + 3);
    this.guns = Array.from({ length: 5 }, () => glowOf(this.shapes, 5, ICE, this.rocket));
    this.rocket.addChild(this.ring, this.ringBloom, this.ringHurt, this.pointer, this.muzzle);

    this.world.addChild(this.particles.solid, this.warnings, this.enemies, shots, this.giftBox, this.rocket, this.blasts, this.particles.bright, this.lines);
    this.hud = new Hud(s, art);
    this.logo = art.sprite('logo');
    app.stage.addChild(this.hud.box, this.logo);
  }

  /** Whether reduced motion is on. */
  get still(): boolean { return this.calm_; }

  set calm(value: boolean) {
    this.calm_ = value;
    this.lens.calm = value;
    this.detail = this.detail_;
  }

  private detail_ = 1;
  /** From 0 to 1, for screens that can't keep up. */
  set detail(value: number) {
    this.detail_ = value;
    this.particles.amount = value * (this.calm_ ? 0.35 : 1);
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.view.filterArea = new Rectangle(0, 0, w * this.s, h * this.s);
    this.lens.place(w * this.s, h * this.s, false);
    for (const { sprite } of this.clouds) sprite.setSize(w, h);
    this.alarm.setSize(w, h);
  }

  /** Clears everything away for another game. */
  reset(world: World, level = 0): void {
    this.game = world;
    this.level = level;
    this.clouds.forEach(({ sprite }, i) => { sprite.tint = SKIES[level % SKIES.length]![i]!; });
    for (const a of this.actors.values()) a.box.destroy({ children: true });
    this.actors.clear();
    this.wreck?.station.box.destroy({ children: true });
    this.wreck = null;
    for (const b of this.playing) this.retire(b.sprite);
    this.playing = [];
    this.ripples = [];
    this.particles.clear();
    this.hud.reset(world.score);
    if (level > 0) this.hud.announce(`Level ${level + 1}: ${world.level.name}`, false); // it shows once the countdown is over
    this.last = { ...world.start };
    this.intro = this.shake = this.struck = this.healed = this.danger = this.party = this.flash = this.kick = 0;
    this.started = false;
    this.flight = CRUISE;
  }

  // ---- effects ----

  private spark(x: number, y: number, spec: Spec): void {
    this.particles.add({ ...spec, x: x * FINE, y: y * FINE, vx: (spec.vx ?? 0) * FINE, vy: (spec.vy ?? 0) * FINE, size: spec.size * FINE, end: (spec.end ?? 0) * FINE });
  }

  private burst(n: number, x: number, y: number, speed: number, spec: Spec, from = 0, spread = TAU): void {
    this.particles.burst(n, speed * FINE, { ...spec, x: x * FINE, y: y * FINE, size: spec.size * FINE, end: (spec.end ?? 0) * FINE }, from, spread);
  }

  private sparks(n: number, x: number, y: number, speed: number, colour: number, from = 0, spread = TAU, life = 0.45): void {
    this.burst(n, x, y, speed, { texture: this.shapes.spark, life, size: 6, end: 1.5, colour: 0xffffff, fade: colour, drag: 3, streak: true }, from, spread);
  }

  private smoke(n: number, x: number, y: number, size: number, colour: number, speed = 12): void {
    this.burst(n, x, y, speed, { texture: this.shapes.smoke, life: 1.1, size: size * 0.6, end: size * 1.7, colour, alpha: 0.55, drag: 2, spin: 1, solid: true });
  }

  private ripple(x: number, y: number, from: number, to: number, length: number, colour: number, width = 1.4): void {
    this.ripples.push({ x, y, from, to, age: 0, length, colour, width });
  }

  private wave(x: number, y: number, power: number, speed = 90): void { this.lens.wave(x * this.s, y * this.s, power * (this.s / 5), speed * this.s); }

  private jolt(mm: number): void { if (!this.calm_) this.shake = Math.max(this.shake, mm); }

  /** An explosion, by how wide it gets. */
  private explode(x: number, y: number, size: number, length = 0.55): void {
    const sprite = this.spare.pop() ?? this.art.sprite('explosion-1');
    sprite.visible = true;
    sprite.position.set(x, y);
    sprite.rotation = wide(0, TAU);
    this.blasts.addChild(sprite);
    this.playing.push({ sprite, age: 0, length, size: size / 22 }); // the drawings are about 22 mm of fire
  }

  private retire(sprite: Sprite): void {
    sprite.removeFromParent();
    this.spare.push(sprite);
  }

  /** Bits of rock, which tumble away and shrink. */
  private rubble(n: number, x: number, y: number, size: number, speed: number): void {
    for (let i = 0; i < n; i++) {
      this.burst(1, x, y, speed, { texture: this.art.texture(`asteroid-small-${(i % 4) + 1}`), life: 1.1, size, end: size * 0.3, drag: 1.2, spin: wide(-7, 7), solid: true });
    }
  }

  private breakUp(actor: Actor): void {
    if (actor.gone) return;
    actor.gone = true;
    const { kind, x, y, radius } = actor.enemy;
    switch (kind) {
      case 'large':
      case 'small': {
        const big = kind === 'large';
        this.explode(x, y, big ? 26 : 13, big ? 0.6 : 0.45);
        this.rubble(big ? 12 : 6, x, y, big ? 5 : 3.2, big ? 55 : 45);
        this.smoke(big ? 9 : 4, x, y, radius, SAND);
        this.sparks(big ? 18 : 9, x, y, big ? 110 : 85, AMBER);
        this.wave(x, y, big ? 13 : 5);
        this.jolt(big ? 1.1 : 0.4);
        break;
      }
      case 'drone':
      case 'weaver':
      case 'mine':
      case 'phantom':
      case 'pod': {
        const { size, colour, dark } = BITS[kind]!;
        this.explode(x, y, size, 0.45);
        this.burst(9, x, y, 60, { texture: this.shapes.shard, life: 0.8, size: size / 6, end: 0.8, colour, fade: dark, drag: 1.5, spin: 9 });
        this.sparks(14, x, y, 110, colour);
        this.wave(x, y, size * 0.4);
        this.jolt(0.4);
        break;
      }
      case 'gunship':
        this.explode(x, y, 36, 0.75);
        for (let i = 0; i < 3; i++) this.explode(x + wide(-7, 7), y + wide(-7, 7), wide(12, 20), wide(0.5, 0.8));
        this.burst(18, x, y, 75, { texture: this.shapes.shard, life: 1.1, size: 4, end: 1, colour: 0xb9c8e6, fade: 0x2a3350, drag: 1.3, spin: 8, solid: true });
        this.sparks(26, x, y, 150, AMBER);
        this.smoke(9, x, y, 11, 0x3a4050);
        this.wave(x, y, 17);
        this.jolt(1.6);
        break;
      case 'turret':
        this.explode(x, y, 28, 0.65);
        this.burst(14, x, y, 65, { texture: this.shapes.shard, life: 1, size: 3.4, end: 1, colour: 0xffa54d, fade: 0x7a3a10, drag: 1.4, spin: 8, solid: true });
        this.sparks(22, x, y, 130, AMBER);
        this.smoke(8, x, y, 9, 0x4a4450);
        this.wave(x, y, 14);
        this.jolt(1.3);
        break;
      default:
    }
    this.ripple(x, y, radius * 0.6, radius * 2.6, 0.4, BITS[kind]?.colour ?? AMBER);
  }

  private at(x: number, y: number): Actor | undefined {
    for (const a of this.actors.values()) if (a.enemy.x === x && a.enemy.y === y) return a;
    return undefined;
  }

  private get boss(): Boss | undefined {
    for (const a of this.actors.values()) if (a instanceof Boss) return a;
    return undefined;
  }

  handle(type: GameEventType, x: number, y: number, angle: number, size: number, kind?: GameSound): void {
    const world = this.game!, big = kind !== undefined && isBoss(kind as EnemyKind) ? kind as BossKind : null;
    switch (type) {
      case 'fire':
        this.kick = this.flash = 1;
        this.sparks(5 + size, x, y, 90 + size * 8, this.heat, angle, 0.9 + size * 0.1, 0.22);
        break;
      case 'enemyFire':
        this.burst(3, x, y, 14, { texture: this.shapes.glow, life: 0.25, size: 6, colour: RED }, angle, 0.8);
        break;
      case 'hit':
        this.sparks(9, x, y, 95, big ? DEBRIS[big].light : BITS[kind as EnemyKind]?.colour ?? AMBER, angle, 1.7);
        this.burst(1, x, y, 0, { texture: this.shapes.glow, life: 0.18, size: 14, end: 4 });
        if (kind === 'large') { this.rubble(3, x, y, 2.6, 45); this.smoke(2, x, y, 5, SAND); }
        if (big) { this.explode(x, y, 9, 0.35); this.wave(x, y, 5); this.jolt(0.5); }
        break;
      case 'blocked':
        // The ring rings, so it's clear that the shot did nothing.
        this.boss?.block();
        this.sparks(12, x, y, 120, world.boss?.boss?.phase === 2 && big !== 'hive' ? RED : DEBRIS[big ?? 'boss'].ring, angle, 1.4, 0.35);
        this.ripple(x, y, 1, 9, 0.3, 0xffffff, 0.9);
        this.wave(x, y, 4, 70);
        break;
      case 'shotDestroyed':
        this.sparks(9, x, y, 70, RED);
        this.ripple(x, y, 1, 8, 0.28, RED, 0.9);
        break;
      case 'kill': {
        const actor = this.at(x, y);
        this.hud.pop(x, y, G.enemies[kind as EnemyKind].score * world.multiplier, !!big);
        if (actor instanceof Boss) this.sink(actor);
        else if (actor) this.breakUp(actor);
        break;
      }
      case 'damage':
        this.struck = 1;
        this.jolt(2.5);
        this.lens.split = 26;
        this.lens.colour(RED, 0.28);
        this.wave(x, y, 20);
        this.ripple(x, y, R, R * 2, 0.5, RED, 2);
        this.sparks(26, x + Math.cos(angle) * R, y + Math.sin(angle) * R, 130, RED, angle, 2.2);
        // Pieces of the shield come off it all the way round.
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU;
          this.burst(1, x + Math.cos(a) * R, y + Math.sin(a) * R, 40, { texture: this.shapes.shard, life: 0.7, size: 2.6, colour: ICE, fade: RED, drag: 2, spin: 8 }, a, 0.6);
        }
        break;
      case 'warning':
        if (big) { this.danger = 1; this.lens.split = 10; }
        break;
      case 'wave': {
        const name = world.level.waves[size]?.name ?? '', boss = world.level.waves[size]?.spawns.some((q) => isBoss(q.kind)) ?? false;
        this.hud.announce(name, boss);
        if (boss) this.danger = 1;
        break;
      }
      case 'shield':
        this.healed = 1;
        for (let i = 0; i < 22; i++) {
          const a = wide(0, TAU), far = R * wide(1.6, 2.3);
          this.spark(x + Math.cos(a) * far, y + Math.sin(a) * far, {
            texture: this.shapes.dot, life: wide(0.5, 0.8), size: 2, end: 0.6, colour: 0xffffff, fade: MINT,
            to: { x: (x + Math.cos(a) * R) * FINE, y: (y + Math.sin(a) * R) * FINE }, bend: 0.4,
          });
        }
        this.ripple(x, y, R * 2.2, R, 0.6, MINT, 2);
        break;
      case 'bossPhase': {
        // Its ring breaks, and an angry one slams into its place, or it's left with nothing.
        const { ring, pale } = DEBRIS[big ?? 'boss'];
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * TAU;
          this.burst(1, x + Math.cos(a) * size, y + Math.sin(a) * size, 90, { texture: this.shapes.shard, life: 1, size: 5, end: 1, colour: pale, fade: ring, drag: 1.5, spin: 9 }, a, 0.7);
        }
        this.boss?.anger();
        this.ripple(x, y, size, size * 4, 0.8, ring, 3);
        this.wave(x, y, 26);
        this.lens.split = 20;
        this.lens.colour(RED, 0.22);
        this.jolt(2);
        this.danger = 1;
        break;
      }
      case 'pickup': {
        const { colour, text } = PICKUPS[kind as PickupKind];
        this.healed = 1;
        this.flash = 0.6;
        this.hud.pop(x, y - 16, text, false, colour);
        this.ripple(x, y, 4, R * 2.4, 0.55, colour, 2.4);
        this.ripple(x, y, 2, R * 1.5, 0.4, 0xffffff, 1.4);
        this.sparks(24, x, y, 120, colour, 0, TAU, 0.6);
        this.wave(x, y, 12);
        this.lens.colour(colour, 0.12);
        break;
      }
      case 'powerDown': {
        // The bit that came off falls away.
        const { colour } = PICKUPS[kind as PickupKind];
        this.burst(8, x, y, 70, { texture: this.shapes.shard, life: 0.9, size: 3.4, end: 1, colour, fade: 0x20263c, drag: 1.4, spin: 9 });
        break;
      }
      case 'cloak':
        this.burst(12, x, y, 34, { texture: this.shapes.dot, life: 0.5, size: 2.4, colour: 0xeaf0ff, fade: 0x4a5fff, drag: 2.5 });
        this.ripple(x, y, size * 1.8, 1, 0.35, 0x8da6ff, 1);
        break;
      case 'uncloak':
        this.ripple(x, y, 2, size * 2.6, 0.45, 0xa3bcff, 1.6);
        this.sparks(10, x, y, 60, 0x8da6ff, 0, TAU, 0.35);
        this.wave(x, y, 7);
        break;
      case 'bossOpen':
        this.ripple(x, y, 8, size * 3, 0.7, DEBRIS.hive.light, 3);
        this.sparks(30, x, y, 130, DEBRIS.hive.light, 0, TAU, 0.6);
        this.wave(x, y, 18);
        this.jolt(1);
        break;
      case 'bossClose':
        this.ripple(x, y, size * 2.4, size * 0.7, 0.45, DEBRIS.hive.ring, 3);
        this.jolt(1.2);
        break;
      case 'beam':
        this.lens.split = 14;
        this.lens.colour(0xff8a5a, 0.16);
        this.wave(x, y, 16);
        this.jolt(2);
        break;
      case 'target': this.hud.pop(x, y - size - 8, 'Move!', true, RED); break;
      case 'strike':
        this.explode(x, y, size * 1.7, 0.7);
        this.sparks(30, x, y, 150, AMBER, 0, TAU, 0.6);
        this.ripple(x, y, 6, size * 1.6, 0.6, RED, 3);
        this.wave(x, y, 22);
        this.jolt(1.8);
        break;
      case 'overheat':
        this.hud.pop(x, y - size - 8, 'Too hot!', true, AMBER);
        this.smoke(10, x, y, 16, 0x5a5460, 14);
        break;
      case 'cooled': this.ripple(x, y, size, size * 1.5, 0.4, ICE, 1.5); break;
      case 'lost':
        this.explode(x, y, 62, 0.95);
        for (let i = 0; i < 5; i++) this.explode(x + wide(-14, 14), y + wide(-14, 14), wide(16, 30), wide(0.6, 1));
        this.burst(26, x, y, 85, { texture: this.shapes.shard, life: 1.5, size: 5, end: 1, colour: ICE, fade: 0x2b77aa, drag: 1, spin: 8 });
        this.sparks(50, x, y, 190, AMBER, 0, TAU, 0.9);
        this.smoke(16, x, y, 18, 0x3a3440, 22);
        this.ripple(x, y, 5, 90, 0.9, RED, 3);
        this.wave(x, y, 40);
        this.lens.split = 34;
        this.lens.colour(0xffc890, 0.5);
        this.jolt(3);
        break;
      case 'won': this.party = 0.001; break;
      default:
    }
  }

  /** The colour of the rocket's shots. */
  private get heat(): number { return [ICE, 0xb98aff, 0xff7ac0][weaponsAt(this.game?.power ?? 0).plasma]!; }

  /** The boss is beaten, so it comes apart before it blows up. */
  private sink(station: Boss): void {
    station.gone = true;
    this.actors.delete(station.enemy);
    this.wreck = { station, age: 0, next: 0 };
    const { x, y, radius } = station.enemy;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      this.burst(1, x + Math.cos(a) * radius, y + Math.sin(a) * radius, 80, { texture: this.shapes.shard, life: 1.1, size: 5, end: 1, colour: 0xffe9e2, fade: RED, drag: 1.4, spin: 9 }, a, 0.8);
    }
    this.wave(x, y, 20);
    this.lens.colour(0xffffff, 0.35);
    this.jolt(2);
  }

  private updateWreck(dt: number, clock: number): void {
    const wreck = this.wreck;
    if (!wreck) return;
    const { station } = wreck, { x, y, radius } = station.enemy, bits = DEBRIS[station.enemy.kind as BossKind];
    wreck.age += dt;
    station.dying = Math.min(1, wreck.age / G.show.wreckS);
    station.enemy.flash = Math.max(0, station.enemy.flash - dt); // the rules have finished with it
    station.update(dt, 1, clock);
    this.jolt(0.4 + station.dying * 1.4);
    if ((wreck.next -= dt) <= 0) {
      wreck.next = 0.17 - station.dying * 0.1;
      const a = wide(0, TAU), far = Math.sqrt(Math.random()) * radius, ex = x + Math.cos(a) * far, ey = y + Math.sin(a) * far;
      this.explode(ex, ey, wide(9, 20), 0.5);
      this.sparks(7, ex, ey, 100, bits.light, a, 1.6);
      this.smoke(2, ex, ey, 9, 0x3a3048);
    }
    if (station.dying < 1) return;
    station.box.destroy({ children: true });
    this.wreck = null;
    this.explode(x, y, 78, 1);
    for (let i = 0; i < 8; i++) this.explode(x + wide(-24, 24), y + wide(-24, 24), wide(18, 38), wide(0.6, 1.1));
    this.burst(44, x, y, 130, { texture: this.shapes.shard, life: 1.9, size: 6, end: 1.5, colour: bits.pale, fade: bits.dark, drag: 0.9, spin: 7 });
    this.burst(30, x, y, 95, { texture: this.shapes.shard, life: 1.7, size: 7, end: 2, colour: 0x8a78b0, fade: 0x2f2547, drag: 0.9, spin: 6, solid: true });
    this.sparks(70, x, y, 260, GOLD, 0, TAU, 1.1);
    this.smoke(20, x, y, 24, 0x3a3048, 28);
    this.ripple(x, y, 8, 170, 1.2, bits.light, 4);
    this.ripple(x, y, 4, 110, 0.9, 0xffffff, 3);
    this.wave(x, y, 60, 130);
    this.wave(x, y, 34, 70);
    this.lens.split = 40;
    this.lens.colour(bits.flash, 0.85);
    this.jolt(4);
  }

  // ---- every picture ----

  /** `dt` is how much time passed in the game, and `real` how much passed for the player. */
  update(dt: number, real: number, world: World, view: GameView): void {
    const { clock } = view, alpha = world.alpha;
    this.updateSpace(dt, real, world, view);
    this.updateWarnings(world.entries, world, clock);

    for (const e of world.enemies) {
      let a = this.actors.get(e);
      if (!a) {
        this.actors.set(e, a = makeActor(this.art, this.shapes, e));
        this.enemies.addChild(a.box);
      }
      a.update(dt, alpha, clock);
      if (dt > 0) this.trail(e, dt);
    }
    if (this.actors.size > world.enemies.length) {
      const here = new Set(world.enemies);
      for (const [e, a] of this.actors) {
        if (here.has(e)) continue;
        if (e.health <= 0) this.breakUp(a); // the rocket ran into it
        a.box.destroy({ children: true });
        this.actors.delete(e);
      }
    }
    this.updateWreck(dt, clock);
    const { heat } = this, busy = world.shots.reduce((k, q) => k + (q.active ? 1 : 0), 0);
    this.place(world.shots, this.shots, alpha, (p, q) => {
      p.rotation = Math.atan2(q.vy, q.vx) + UP;
      const look = q.homing > 0 ? 'missile' : q.damage >= 2 ? 'shot-3' : q.damage > 1 ? 'shot-2' : 'shot';
      if (p.label !== look) this.art.dress(p, p.label = look);
      if (dt === 0) return;
      if (q.homing > 0) {
        if (Math.random() < dt * 60) this.spark(q.x - q.vx * 0.03, q.y - q.vy * 0.03, { texture: this.shapes.smoke, vx: -q.vx * 0.12 + wide(-5, 5), vy: -q.vy * 0.12 + wide(-5, 5), life: 0.6, size: 2.4, end: 6, colour: 0xc9c2d8, alpha: 0.4, solid: true });
        if (Math.random() < dt * 50) this.spark(q.x - q.vx * 0.03, q.y - q.vy * 0.03, { texture: this.shapes.glow, life: 0.22, size: 4.5, end: 1, colour: 0xffd98a, fade: 0xe0431a });
      } else if (Math.random() < dt * 40 / Math.max(1, busy / 6)) this.spark(q.x, q.y, { texture: this.shapes.dot, vx: wide(-8, 8), vy: wide(-8, 8), life: 0.3, size: 1.6, colour: 0xffffff, fade: heat });
    });
    this.updateGifts(world, alpha, clock, dt);
    this.place(world.enemyShots, this.enemyShots, alpha, (p, _, i) => {
      p.rotation = clock * 5 + i;
      p.scale.set(this.art.get('enemy-shot').mm * (this.calm_ ? 1 : 1 + 0.09 * Math.sin(clock * 16 + i * 2)));
    });

    this.updateRocket(dt, real, world, view);
    this.updateBlasts(dt);
    this.particles.update(dt);
    this.lens.update(dt);
    this.shake = Math.max(0, this.shake - real * 6);
    this.world.position.set(wide(-0.5, 0.5) * this.shake * this.s, wide(-0.5, 0.5) * this.shake * this.s);
    this.drawLines(dt, world, view);
    // Nothing to read until the game has started.
    this.hud.box.visible = this.started;
    this.hud.update(dt, world, view.pose, this.calm_, clock);
    this.updateLogo(view);
    this.app.render();
  }

  private place(pool: readonly Shot[], sprites: readonly Sprite[], alpha: number, look: (p: Sprite, s: Shot, i: number) => void): void {
    for (let i = 0; i < pool.length; i++) {
      const s = pool[i]!, p = sprites[i]!;
      p.visible = s.active;
      if (!s.active) continue;
      p.position.set(s.px + (s.x - s.px) * alpha, s.py + (s.y - s.py) * alpha);
      look(p, s, i);
    }
  }

  private updateGifts(world: World, alpha: number, clock: number, dt: number): void {
    world.pickups.forEach((p, i) => {
      let q = this.gifts[i];
      if (!q) {
        const box = new Container(), light = glowOf(this.shapes, 34, ICE, box), icon = this.art.sprite('pickup-blaster');
        box.addChild(icon);
        this.giftBox.addChild(box);
        this.gifts.push(q = { box, icon, light, kind: null });
      }
      const kind = world.nextPickup, { colour } = PICKUPS[kind], calm = this.calm_;
      if (q.kind !== kind) {
        q.kind = kind;
        this.art.dress(q.icon, `pickup-${kind}`);
        q.light.tint = colour;
      }
      q.box.visible = true;
      q.box.position.set(p.px + (p.x - p.px) * alpha, p.py + (p.y - p.py) * alpha);
      q.box.scale.set(outBack(Math.min(1, p.age / 0.4)) * (calm ? 1 : 1 + 0.07 * Math.sin(clock * 6)));
      q.icon.rotation = calm ? 0 : 0.16 * Math.sin(clock * 3 + i);
      q.light.alpha = calm ? 0.5 : 0.5 + 0.25 * Math.sin(clock * 8);
      if (dt > 0 && Math.random() < dt * 14) {
        const a = wide(0, TAU);
        this.spark(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 8, { texture: this.shapes.dot, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6 - 8, life: 0.6, size: 2, colour: 0xffffff, fade: colour });
      }
    });
    for (let i = world.pickups.length; i < this.gifts.length; i++) this.gifts[i]!.box.visible = false;
  }

  private trail(e: Enemy, dt: number): void {
    const often = (perSecond: number) => Math.random() < dt * perSecond;
    if (e.kind === 'drone' && often(26)) {
      this.spark(e.x - Math.cos(e.angle) * 4, e.y - Math.sin(e.angle) * 4, { texture: this.shapes.glow, vx: -Math.cos(e.angle) * 14, vy: -Math.sin(e.angle) * 14, life: 0.5, size: 4.5, colour: 0xff9df0, fade: 0x5a1fd0, alpha: 0.7 });
    } else if (e.kind === 'large' && often(3)) {
      this.spark(e.x + wide(-7, 7), e.y + wide(-7, 7), { texture: this.shapes.smoke, vx: e.vx * 0.3, vy: e.vy * 0.3, life: 1.2, size: 4, end: 8, colour: SAND, alpha: 0.25, solid: true });
    } else if (e.kind === 'weaver' && often(16)) {
      this.spark(e.x - Math.cos(e.angle) * 5, e.y - Math.sin(e.angle) * 5, { texture: this.shapes.glow, life: 0.6, size: 3.6, end: 1, colour: 0x8dffe0, fade: 0x0f7a68, alpha: 0.6 });
    } else if (e.kind === 'phantom' && e.hidden && often(12)) {
      // A shimmer, for anybody who's watching for it.
      this.spark(e.x + wide(-3, 3), e.y + wide(-3, 3), { texture: this.shapes.dot, life: 0.5, size: 1.5, colour: 0xdfe6ff, fade: 0x4a5fff, alpha: 0.7 });
    } else if (e.boss?.beam && e.boss.beam.age < G.dread.beam.followS + G.dread.beam.holdS && often(60)) {
      // Light is drawn into the core while it charges.
      const a = wide(0, TAU), far = wide(26, 42);
      this.spark(e.x + Math.cos(a) * far, e.y + Math.sin(a) * far, { texture: this.shapes.dot, life: 0.35, size: 2.4, end: 1, colour: 0xffffff, fade: RED, to: { x: e.x * FINE, y: e.y * FINE }, bend: 0.2 });
    } else if (isBoss(e.kind)) {
      // The worse it's doing, the more it smokes.
      const hurt = 1 - e.health / G.enemies[e.kind].health, a = wide(0, TAU), x = e.x + Math.cos(a) * 14, y = e.y + Math.sin(a) * 14;
      if (often(hurt * 14)) this.spark(x, y, { texture: this.shapes.smoke, vx: wide(-5, 5), vy: wide(-14, -5), life: 1.3, size: 5, end: 15, colour: 0x2c2438, alpha: 0.6, solid: true });
      if (hurt > 0.5 && often(7)) this.sparks(4, x, y, 60, AMBER, a, 1.2, 0.3);
    }
  }

  private updateSpace(dt: number, real: number, world: World, { pose, phase, clock }: GameView): void {
    if (phase === 'countdown') this.started = true;
    if (this.started && phase !== 'countdown') this.intro += real;
    // It jumps to light speed before the first wave, and again when the station has gone.
    const jump = (phase === 'countdown' && world.time === 0) || (world.outcome === 'won' && !this.wreck);
    const want = this.calm_ ? 0 : jump ? WARP : dt === 0 ? CRUISE * 0.3 : CRUISE;
    this.flight += (want - this.flight) * (1 - Math.exp(-(jump ? 2.6 : 3.4) * real));
    const { w, h } = this, move = this.flight * real, wrap = (v: number, n: number) => ((v % n) + n) % n;
    const px = this.calm_ ? 0 : pose.x - w / 2, py = this.calm_ ? 0 : pose.y - h / 2; // things further off move less
    for (const { sprite, depth } of this.clouds) {
      sprite.tilePosition.y += move * depth * 0.5;
      sprite.tilePosition.x = -px * depth * 0.25;
      sprite.pivot.y = 0;
    }
    const long = Math.min(1, this.flight / WARP);
    for (const q of this.stars) {
      q.y = wrap(q.y + (move * q.depth) / h, 1);
      q.sprite.position.set(wrap(q.x * w - px * 0.08 * q.depth, w), wrap(q.y * h - py * 0.08 * q.depth, h));
      const twinkle = this.calm_ ? 0.8 : 0.72 + 0.28 * Math.sin(clock * (1 + q.depth) + q.twinkle);
      q.sprite.alpha = (0.2 + q.depth * 0.7) * twinkle;
      q.sprite.width = q.size * (1 - long * 0.35);
      q.sprite.height = q.size + long * q.depth * 70;
    }
    for (const q of this.drifters) {
      q.y = wrap(q.y + (move * q.depth * 0.45) / (h + 20), 1);
      q.sprite.position.set(wrap(q.x * (w + 20) - px * 0.12 * q.depth, w + 20) - 10, q.y * (h + 20) - 10);
      if (!this.calm_) q.sprite.rotation += q.spin * real;
      q.sprite.alpha = 1 - long;
    }
    // Red pulses round the edges when the station is coming, or when there's only one shield left.
    this.danger = Math.max(0, this.danger - dt / 3.2);
    const low = world.outcome === 'playing' && world.shields === 1 ? 0.3 : 0;
    this.alarm.alpha = Math.max(this.danger * 0.75, low) * (this.calm_ ? 0.6 : 0.6 + 0.4 * Math.sin(clock * 7));
  }

  private updateWarnings(entries: readonly Entry[], world: World, clock: number): void {
    let n = 0;
    for (const e of entries) {
      if (e.warning < 0) continue;
      let q = this.arrows[n];
      if (!q) {
        const box = new Container(), light = glowOf(this.shapes, 46, RED, box), arrow = this.art.sprite('warning');
        box.addChild(arrow);
        this.warnings.addChild(box);
        this.arrows.push(q = { box, arrow, light });
      }
      n++;
      const inset = 6, t = this.calm_ ? 0 : (e.warning * 3.5) % 1, boss = isBoss(e.kind);
      q.box.visible = true;
      q.box.position.set(Math.max(inset, Math.min(world.width - inset, e.x)), Math.max(inset, Math.min(world.height - inset, e.y)));
      q.box.rotation = INWARD[e.edge] + UP;
      q.box.scale.set(boss ? 2.2 : 1);
      q.arrow.y = 2 - (1 - t) * 4;
      q.arrow.alpha = this.calm_ ? 1 : 0.45 + 0.55 * Math.sin((1 - t) * Math.PI);
      q.light.alpha = this.calm_ ? 0.5 : 0.35 + 0.25 * Math.sin(clock * 20);
    }
    for (; n < this.arrows.length; n++) this.arrows[n]!.box.visible = false;
  }

  private updateRocket(dt: number, real: number, world: World, view: GameView): void {
    const { pose, phase, clock, speed } = view, calm = this.calm_;
    this.rocket.visible = world.outcome !== 'lost';
    this.rocket.position.set(pose.x, pose.y);
    this.rocket.rotation = pose.heading + UP;
    const held = phase === 'playing' || phase === 'countdown', waiting = phase === 'placing' || phase === 'paused';

    // It leans the way it's going.
    const dx = pose.x - this.last.x, dy = pose.y - this.last.y;
    const across = real > 0 && Math.hypot(dx, dy) < 40 ? (-dx * Math.sin(pose.heading) + dy * Math.cos(pose.heading)) / real : 0;
    this.last = { ...pose };
    this.lean += ((calm ? 0 : Math.max(-1, Math.min(1, across / 160))) - this.lean) * Math.min(1, real * 9);
    this.kick *= Math.exp(-14 * real);
    this.flash *= Math.exp(-20 * real);
    this.struck *= Math.exp(-3 * dt);
    this.healed = Math.max(0, this.healed - dt * 1.4);
    this.hull.scale.x = 1 - Math.abs(this.lean) * 0.22;
    this.hull.skew.y = this.lean * 0.14;
    this.hull.y = calm ? 0 : this.kick * 1.6;
    this.hull.alpha = waiting ? 0.55 : 1;

    const hurt = world.rocket.invulnerable > 0, blink = hurt ? (calm ? 0.6 : 0.35 + 0.65 * Math.abs(Math.sin(clock * 14))) : 1;
    const breath = calm ? 0 : Math.sin(clock * 2.6);
    for (const q of [this.ring, this.ringBloom]) { q.visible = !hurt; q.rotation = calm ? 0 : clock * 0.35; }
    this.ring.alpha = waiting ? 0.45 + 0.25 * Math.sin(clock * 4) : 0.95;
    this.ring.tint = this.healed > 0 ? MINT : 0xffffff;
    this.ringBloom.rotation *= -1.6;
    this.ringBloom.alpha = (0.22 + breath * 0.1) + this.healed * 0.7 + this.flash * 0.3;
    this.ringHurt.visible = hurt;
    this.ringHurt.alpha = blink;
    this.ringHurt.rotation = -this.ring.rotation * 3;
    this.ringHurt.scale.set(this.art.get('shield-hurt').mm * (1 + (calm ? 0 : this.struck * 0.07 * Math.sin(clock * 60))));
    this.glare.tint = hurt ? RED : ICE;
    this.glare.alpha = 0.13 + breath * 0.03 + this.struck * 0.35 + this.healed * 0.2;
    this.pointer.y = -(R + 3.4) + (calm ? 0 : this.kick * 1.4);
    this.pointer.alpha = waiting ? 0.5 : 1;

    const { heat } = this, barrels = G.weapons.barrels[weaponsAt(world.power).blaster]!;
    this.aim.tint = this.muzzle.tint = heat;
    this.guns.forEach((q, i) => {
      const barrel = barrels[i];
      q.visible = !!barrel && barrels.length > 1 && !waiting;
      if (!barrel) return;
      q.tint = heat;
      q.position.set(barrel[0]!, -Math.sqrt(R * R - barrel[0]! ** 2) - 1);
      q.width = q.height = 4 + this.flash * 9;
      q.alpha = 0.6 + this.flash * 0.4;
    });
    this.aim.visible = held;
    this.aimDots.forEach((q, i) => {
      const t = calm ? (i + 0.5) / 4 : (clock * 0.9 + i / 4) % 1;
      q.visible = held;
      q.tint = heat;
      q.y = -(G.rocket.muzzle + 6 + t * G.rocket.aimLength);
      q.alpha = Math.sin(t * Math.PI) * 0.8;
    });
    this.muzzle.width = (26 + world.power * 3) * this.flash;
    this.muzzle.height = (38 + world.power * 3) * this.flash;
    this.muzzle.visible = this.flash > 0.03 && !calm;

    // The flame reaches past the ring, or a Slidebit would hide it.
    const boost = Math.min(1, speed / 200) + (this.flight > 60 ? Math.min(1, this.flight / WARP) * 0.9 : 0);
    const flicker = calm ? 1 : 0.92 + 0.08 * Math.sin(clock * 50) + 0.05 * Math.sin(clock * 83);
    const frame = calm ? 1 : 1 + (Math.floor(clock * 18) % 4);
    this.flames.forEach(({ sprite, size }, i) => {
      sprite.visible = !waiting;
      this.art.dress(sprite, `flame-${((frame + i) % 4) + 1}`, size);
      sprite.scale.y *= (i === 0 ? 0.78 : 0.7) * (1 + boost * 0.75) * flicker;
    });
    if (waiting || dt === 0 || world.outcome === 'lost') return;
    const tail = pose.heading + Math.PI, c = Math.cos(tail), sn = Math.sin(tail);
    this.puff += dt * (22 + boost * 70);
    for (; this.puff >= 1; this.puff--) {
      const side = wide(-2.4, 2.4), back = 17 + wide(0, 8), v = wide(45, 90) * (1 + boost);
      this.spark(pose.x + c * back - sn * side, pose.y + sn * back + c * side, {
        texture: this.shapes.glow, vx: c * v + wide(-9, 9), vy: sn * v + wide(-9, 9), life: wide(0.25, 0.55), size: wide(3, 6), end: 1, colour: 0xffd98a, fade: 0xe0431a, drag: 1.5, alpha: 0.8,
      });
    }
  }

  private updateBlasts(dt: number): void {
    let kept = 0;
    for (const b of this.playing) {
      b.age += dt;
      const t = b.age / b.length;
      if (t >= 1) { this.retire(b.sprite); continue; }
      this.playing[kept++] = b;
      // Quick at first, and then the smoke hangs about.
      this.art.dress(b.sprite, `explosion-${1 + Math.min(7, Math.floor(t ** 0.75 * 8))}`, b.size * (1 + t * 0.12));
      b.sprite.alpha = Math.min(1, (1 - t) * 4);
    }
    this.playing.length = kept;
  }

  private drawLines(dt: number, world: World, { pose, phase, progress, fingers }: GameView): void {
    const g = this.lines.clear();
    for (const r of this.ripples) {
      r.age += dt;
      const t = Math.min(1, r.age / r.length), out = 1 - (1 - t) ** 3, at = r.from + (r.to - r.from) * out;
      if (t < 1) g.circle(r.x, r.y, at).stroke({ color: r.colour, width: r.width * (1 - t) + 0.1, alpha: 1 - t });
    }
    this.ripples = this.ripples.filter((r) => r.age < r.length);
    if (world.outcome === 'playing' && (phase === 'countdown' || phase === 'slow')) {
      // Fills up while counting down to play, and drains in slow motion.
      const left = phase === 'countdown' ? progress : 1 - progress, colour = phase === 'countdown' ? MINT : GOLD;
      if (left > 0.001) {
        for (const [width, alpha] of [[5, 0.2], [1.6, 1]] as const) g.moveTo(pose.x, pose.y - R - 6).arc(pose.x, pose.y, R + 6, -UP, -UP + TAU * left).stroke({ color: colour, width, alpha });
      }
    }
    if (world.outcome === 'playing') {
      this.drawStrike(g, world);
      if (phase === 'playing') this.drawHeat(g, world, pose);
    }
    // Wide enough to see past a fingertip.
    for (const f of fingers?.fingers ?? []) g.circle(f.x, f.y, 10).stroke({ color: f.trigger ? 0xffffff : 0x5fd4ff, width: f.trigger ? 1.2 : 0.7, alpha: f.trigger ? 0.9 : 0.45 });

    if (this.party > 0 && !this.wreck) {
      // Green and gold light for winning.
      this.party += dt;
      if (Math.random() < dt * 34) {
        this.spark(wide(0, this.w), -4, { texture: this.shapes.shard, vx: wide(-10, 10), vy: wide(35, 80), life: wide(1.6, 2.8), size: wide(2, 4), end: 1, colour: [GREEN, GOLD, ICE, VIOLET][Math.floor(wide(0, 4))]!, spin: wide(-6, 6) });
      }
    }
  }

  /** Where something is about to land, with a ring that closes in on it. */
  private drawStrike(g: Graphics, { strike }: World): void {
    if (!strike) return;
    const { radius, aimS } = G.strike, { x, y } = strike, t = Math.min(1, strike.age / aimS), blink = this.calm_ || Math.sin(strike.age * (14 + t * 22)) > -0.3 ? 1 : 0.45;
    g.circle(x, y, radius).fill({ color: RED, alpha: 0.08 + t * 0.16 }).stroke({ color: RED, width: 1.4, alpha: blink });
    g.circle(x, y, radius + (1 - t) * 26).stroke({ color: 0xffffff, width: 0.9, alpha: 0.35 + t * 0.5 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + UP / 2, c = Math.cos(a), s = Math.sin(a);
      g.moveTo(x + c * (radius - 5), y + s * (radius - 5)).lineTo(x + c * (radius + 6), y + s * (radius + 6)).stroke({ color: RED, width: 2, alpha: blink });
    }
  }

  /** The heat of the guns, climbing up both sides of the ring from the tail to the nose. */
  private drawHeat(g: Graphics, world: World, pose: Pose2): void {
    const { heat, overheated } = world;
    if (heat < 0.04) return;
    const at = R + 3.4, tail = pose.heading + Math.PI, colour = overheated ? RED : heat > G.heat.warnAt ? AMBER : ICE;
    const alpha = overheated && !this.calm_ ? 0.6 + 0.4 * Math.sin(world.time * 18) : 0.9;
    for (const way of [-1, 1]) {
      const from = tail + way * 0.45, to = from + way * heat * 2.3; // clear of the flame and the pointer
      g.moveTo(pose.x + Math.cos(from) * at, pose.y + Math.sin(from) * at).arc(pose.x, pose.y, at, from, to, way < 0).stroke({ color: colour, width: 2, alpha });
    }
  }

  /** The name comes in as the rocket jumps, and flies past when the first wave is near. */
  private updateLogo({ phase, progress }: GameView): void {
    const { logo } = this, on = this.game?.time === 0 || this.intro < 1.6;
    logo.visible = on && this.level === 0 && this.started && this.game?.outcome === 'playing' && phase !== 'paused';
    if (!logo.visible) return;
    const come = phase === 'countdown' && this.intro === 0 ? Math.min(1, progress / 0.45) : 1, go = Math.max(0, (this.intro - 1.1) / 0.5);
    const fit = Math.min(1.3, (this.w * 0.86) / (this.art.texture('logo').width * this.art.get('logo').mm));
    logo.anchor.set(0.5);
    logo.scale.set(this.art.get('logo').mm * this.s * fit * (this.calm_ ? 1 : (0.35 + 0.65 * outBack(come)) * (1 + go * go * 1.4)));
    logo.alpha = Math.min(1, come * 2) * (1 - go);
    logo.position.set((this.w / 2) * this.s, this.h * 0.3 * this.s);
  }

  destroy(): void {
    this.app.stage.removeChildren();
    for (const c of [this.view, this.hud.box, this.logo]) c.destroy({ children: true });
    for (const p of this.spare) if (!p.destroyed) p.destroy();
    this.art.destroy();
    for (const t of Object.values(this.shapes)) t.destroy(true);
    this.edge.destroy(true);
  }
}
