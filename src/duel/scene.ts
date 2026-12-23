import { type Application, Container, Graphics, MeshRope, Point, Sprite, Text, type TextStyleFontWeight, type Texture } from 'pixi.js';
import { Lens } from '../clash/lens';
import { Particles } from '../clash/particles';
import { makeShapes } from '../clash/shapes';
import { CONFIG } from '../config';
import type { FingerTracker } from '../piece';
import type { Burst, DuelArt } from './art';
import { formatClock, SIDE_COLOURS } from './look';
import type { DuelEventType, DuelWorld, Side } from './world';

const D = CONFIG.duel;
const R = D.player.ringRadius;
const TAU = Math.PI * 2, UP = Math.PI / 2;
const SIDES = [0, 1] as const;
const TEAM = ['blue', 'orange'] as const;
const TINT = [0x5fd4ff, 0xffa64d] as const;
const PALE = [0xc9f5ff, 0xffe6b0] as const;
const ICE = 0xdcecff, OPEN = 0xb6ff6b, RED = 0xff5d5d;
const FONT = 'system-ui, sans-serif';
const TRAIL_S = 0.17, TRAIL_POINTS = 16;

const outBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const ease = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
const wide = (min: number, max: number) => min + Math.random() * (max - min);
const other = (side: Side): Side => (side === 0 ? 1 : 0);

export interface DuelView {
  /** Big text in the middle: the countdown or a goal. */
  banner: string | null;
  bannerSide: Side | null;
  /** The match menu is open, so leave out the score and tie-break. */
  menu: boolean;
  /** The match is being played, not waiting for somebody or over. */
  live: boolean;
  /** The hands being tracked, when playing without a Slidestick. */
  fingers: readonly [FingerTracker, FingerTracker] | null;
  /** Is each piece on the screen? */
  held: readonly [boolean, boolean];
}

interface PlayerLook {
  box: Container; pool: Sprite; goal: Sprite; ring: Sprite; bloom: Sprite; ice: Sprite; piece: Sprite; ready: Sprite;
  /** How frozen, how lit up and how open it looks, from 0 to 1. These follow the rules smoothly. */
  frozen: number; hot: number; open: number; loaded: number; flicker: number;
}
interface PuckLook {
  box: Container; light: Sprite; disc: Sprite; life: Graphics; rope: MeshRope; points: Point[];
  past: { x: number; y: number; t: number }[]; ember: number;
}
interface HudLook { box: Container; score: Text; top: Text; bottom: Text; seconds: Text; dot: Sprite; shown: number; bump: number }
interface Playing { sprite: Sprite; frames: Texture[]; age: number; span: number }
interface Runner { side: Side; at: number; speed: number; age: number; span: number; size: number; sprite: Sprite }

/** Draws the table and everything that happens on it. Sizes are mm, apart from the lens, which works in CSS pixels. */
export class DuelScene {
  private readonly particles = new Particles(CONFIG.clash.maxParticles);
  private readonly shapes = makeShapes();
  private readonly lens = new Lens();
  private readonly view = new Container(); // what the lens looks at
  private readonly world = new Container(); // in mm, and what shakes
  private readonly table = new Sprite();
  private readonly ends: Sprite[]; // light from each end of the arena
  private readonly lights = new Container(); // running along the walls
  private readonly hud = new Container();
  private readonly huds: HudLook[];
  private readonly bar = new Graphics();
  private readonly players: PlayerLook[];
  private readonly arrows: Sprite[];
  private readonly pucks: PuckLook[];
  private readonly over = new Graphics(); // rings and fingers
  private readonly shows = new Container();
  private readonly banners: Text[];
  private runners: Runner[] = [];
  private playing: Playing[] = [];
  private readonly clock: Text;
  private readonly tie: Text;
  private banner = '';
  private bannerAge = 0;
  private time = 0;
  private shake = 0;
  private surge: [number, number] = [0, 0]; // how brightly each end is lit
  private idle = 0; // until the next light runs along a wall
  private party = 0;
  private winner: Side | null = null;
  private w = 0;
  private h = 0;
  private calm_ = false;

  constructor(private readonly app: Application, private readonly art: DuelArt, private readonly scale: number) {
    const sprite = (t: Texture, parent: Container, mm: number, x = 0.5, y = 0.5) => {
      const s = new Sprite(t);
      s.anchor.set(x, y);
      s.scale.set(mm / t.width);
      parent.addChild(s);
      return s;
    };
    const glow = (parent: Container, mm: number, tint: number) => {
      const s = sprite(this.shapes.glow, parent, mm);
      s.tint = tint;
      s.blendMode = 'add';
      return s;
    };
    app.stage.eventMode = 'none';
    app.stage.addChild(this.view);
    this.view.addChild(this.world);
    this.view.filters = [this.lens.filter];
    this.lens.rift = 0;
    this.world.scale.set(scale);
    this.world.addChild(this.table);
    this.ends = SIDES.map((s) => glow(this.world, 1, TINT[s]));
    this.world.addChild(this.lights, this.hud);

    // Letters are drawn at their real size, or they would be blurred.
    this.hud.scale.set(1 / scale);
    const words = (parent: Container, mm: number, weight: TextStyleFontWeight, fill: number | string = 0xffffff) => {
      const t = new Text({ text: '', style: { fontFamily: FONT, fontSize: mm * scale, fontWeight: weight, fill, align: 'center' } });
      t.anchor.set(0.5);
      parent.addChild(t);
      return t;
    };
    this.huds = SIDES.map((s) => {
      const box = new Container();
      this.hud.addChild(box);
      return {
        box, score: words(box, 14.5, '800', TINT[s]), top: words(box, 5, '700'), bottom: words(box, 5, '600'),
        seconds: words(this.hud, 5, '700', TINT[s]), dot: glow(this.hud, 5 * scale, OPEN), shown: 0, bump: 0,
      };
    });
    // Sideways, so that neither player has it upside down. They face into the table, with the bottom of the letters towards the middle.
    this.clock = words(this.hud, 9, '700');
    this.clock.rotation = -UP;
    this.tie = words(this.hud, D.tieLabelMm, '600', 0xa9b8cf);
    this.tie.text = 'tie breaker';
    this.tie.rotation = UP;
    this.world.addChild(this.bar);

    this.players = SIDES.map((s) => {
      const box = new Container(), name = TEAM[s];
      this.world.addChild(box);
      const pool = glow(box, 120, TINT[s]);
      const goal = sprite(art.get('goal-glow'), box, 56, 0.5, 42 / 30);
      goal.blendMode = 'add';
      const ring = sprite(art.get(`ring-${name}`), box, 64), bloom = sprite(art.get(`ring-${name}`), box, 64), ice = sprite(art.get('ring-frozen'), box, 64);
      bloom.blendMode = 'add';
      const piece = sprite(art.get(`piece-${name}`), box, 40, 0.5, 26 / 46), ready = sprite(art.get(`puck-${name}`), box, 10.4);
      ready.position.y = -(R + 1);
      return { box, pool, goal, ring, bloom, ice, piece, ready, frozen: 0, hot: 0, open: 0, loaded: 0, flicker: 0 };
    });
    this.arrows = SIDES.map(() => sprite(art.get('turn-arrow'), this.world, 13));
    this.pucks = SIDES.map((s) => {
      const points = Array.from({ length: TRAIL_POINTS }, () => new Point());
      const rope = new MeshRope({ texture: art.get(`trail-${TEAM[s]}`), points });
      rope.blendMode = 'add';
      const box = new Container(), life = new Graphics();
      this.world.addChild(rope, box);
      return { box, light: glow(box, 34, TINT[s]), disc: sprite(art.get(`puck-${TEAM[s]}`), box, 10.4), life: box.addChild(life), rope, points, past: [], ember: 0 };
    });
    this.world.addChild(this.particles.solid, this.shows, this.particles.bright, this.over);
    this.banners = SIDES.map((s) => {
      const t = words(this.world, 22, '900');
      t.style.stroke = { color: 0x081019, width: 3 * scale, join: 'round' };
      t.rotation = s === 0 ? 0 : Math.PI;
      return t;
    });
  }

  set calm(on: boolean) {
    this.calm_ = on;
    this.lens.calm = on;
    this.particles.amount = on ? 0.3 : 1;
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    const dots = this.scale * this.app.renderer.resolution, strip = this.strip;
    this.table.texture = this.art.table(w, h, dots, (ctx) => {
      // Rings stop here.
      ctx.lineWidth = 0.4;
      ctx.setLineDash([2, 3]);
      ctx.globalAlpha = 0.3;
      for (const side of SIDES) {
        ctx.strokeStyle = SIDE_COLOURS[side];
        const y = h / 2 + (side === 0 ? 1 : -1) * strip;
        ctx.beginPath();
        ctx.moveTo(5, y);
        ctx.lineTo(w - 5, y);
        ctx.stroke();
      }
    });
    this.table.setSize(w, h);
    this.lens.place(w * this.scale, h * this.scale, false);
    this.ends.forEach((s, side) => {
      s.position.set(w / 2, side === 0 ? h : 0);
      s.setSize(w * 1.7, h * 0.75);
    });
    this.clock.style.fontSize = strip * 0.55 * this.scale;
    this.clock.position.set(D.clockMm * this.scale, (h / 2) * this.scale);
    this.tie.position.set((w - 10 - 1.2 - D.tieLabelMm * 0.75) * this.scale, (h / 2) * this.scale);
    this.huds.forEach((t, side) => {
      const s = this.scale, out = side === 0 ? 1 : -1;
      t.box.position.set((w / 2) * s, (h / 2) * s);
      t.box.rotation = side === 0 ? 0 : Math.PI;
      t.score.style.fontSize = strip * 0.8 * s;
      t.score.position.set(0, (strip / 2) * s);
      const middle = h / 2 + out * (this.barLength / 2 + 5);
      t.seconds.position.set((w - 8) * s, middle * s);
      t.dot.position.set((w - 8) * s, (middle + out * 6) * s);
      t.seconds.rotation = t.box.rotation;
    });
  }

  /** How much is kept clear on each side of the middle, which is where the scores go. */
  private get strip(): number { return this.h * D.player.neutralFraction; }
  private get barLength(): number { return Math.min(90, this.h * 0.36); }

  // ---- things that happen ----

  /** Puts everything back for a new match. */
  reset(): void {
    this.particles.clear();
    for (const p of this.playing) p.sprite.destroy();
    for (const r of this.runners) r.sprite.destroy();
    this.playing = [];
    this.runners = [];
    this.party = this.shake = 0;
    this.winner = null;
    this.surge = [0, 0];
    this.players.forEach((p) => { p.frozen = p.hot = p.flicker = 0; });
    this.pucks.forEach((k) => { k.past = []; });
    this.huds.forEach((t) => { t.shown = 0; });
  }

  private wave(x: number, y: number, power: number, speed = 620): void {
    this.lens.wave(x * this.scale, y * this.scale, power, speed);
  }

  private play(name: Burst, x: number, y: number, mm: number, span: number, turn = Math.random() * TAU): void {
    const frames = this.art.frames(name), sprite = new Sprite(frames[0]);
    sprite.anchor.set(0.5);
    sprite.scale.set(mm / frames[0]!.width);
    sprite.position.set(x, y);
    sprite.rotation = turn;
    sprite.blendMode = 'add';
    this.shows.addChild(sprite);
    this.playing.push({ sprite, frames, age: 0, span });
  }

  /** Sends lights along the wall in both directions, from the place nearest to a spot. */
  private run(side: Side, x: number, y: number, size: number, span: number): void {
    if (this.calm_) return;
    const at = this.along(x, y);
    for (const way of [-1, 1]) {
      const sprite = new Sprite(this.shapes.glow);
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add';
      sprite.tint = TINT[side];
      this.lights.addChild(sprite);
      this.runners.push({ side, at, speed: way * 190, age: 0, span, size, sprite });
    }
  }

  /** How far round the walls a spot is, clockwise from the top left. */
  private along(x: number, y: number): number {
    const { w, h } = this, near = Math.min(x, y, w - x, h - y);
    return near === y ? x : near === w - x ? w + y : near === h - y ? w + h + (w - x) : 2 * w + h + (h - y);
  }

  private wallAt(d: number): { x: number; y: number; upright: boolean } {
    const { w, h } = this, all = 2 * (w + h), p = ((d % all) + all) % all, edge = 2;
    if (p < w) return { x: p, y: edge, upright: false };
    if (p < w + h) return { x: w - edge, y: p - w, upright: true };
    if (p < 2 * w + h) return { x: 2 * w + h - p, y: h - edge, upright: false };
    return { x: edge, y: all - p, upright: true };
  }

  event(type: DuelEventType, x: number, y: number, side: Side, world: DuelWorld): void {
    const { spark, dot, glow, smoke, shard, rock } = this.shapes, fx = this.particles, tint = TINT[side], pale = PALE[side];
    const player = this.players[side]!, p = world.players[side];
    switch (type) {
      case 'fire':
        player.hot = 1;
        fx.burst(16, 190, { texture: spark, x, y, life: 0.3, size: 13, colour: 0xffffff, fade: tint, drag: 5, streak: true }, p.heading, 1);
        fx.add({ texture: glow, x, y, life: 0.2, size: 46, end: 12, colour: pale, fade: tint });
        this.pucks[side]!.past = [];
        this.wave(x, y, 5, 520);
        break;
      case 'wall':
        this.run(side, x, y, 24, 0.5);
        fx.add({ texture: glow, x, y, life: 0.3, size: 40, end: 10, colour: pale, fade: tint });
        fx.burst(9, 110, { texture: spark, x, y, life: 0.35, size: 9, colour: pale, fade: tint, drag: 4, streak: true }, Math.atan2(this.h / 2 - y, this.w / 2 - x), 2.6);
        this.wave(x, y, 4, 480);
        break;
      case 'deflect':
      case 'clash': {
        const away = type === 'deflect' ? Math.atan2(y - p.y, x - p.x) : 0;
        if (type === 'deflect') player.hot = 1;
        this.play('hit', x, y, type === 'clash' ? 30 : 22, 0.3);
        fx.burst(18, 200, { texture: spark, x, y, life: 0.4, size: 11, colour: 0xffffff, fade: tint, drag: 4.5, streak: true }, away, type === 'clash' ? TAU : 2.4);
        fx.add({ texture: glow, x, y, life: 0.25, size: 50, end: 14, colour: 0xffffff, fade: tint });
        if (type === 'clash') fx.burst(12, 170, { texture: spark, x, y, life: 0.4, size: 11, colour: PALE[1], fade: TINT[1], drag: 4.5, streak: true });
        this.wave(x, y, type === 'clash' ? 12 : 7);
        this.lens.split = Math.max(this.lens.split, type === 'clash' ? 7 : 3);
        break;
      }
      case 'expire':
        fx.burst(22, 90, { texture: dot, x, y, life: 0.7, size: 3, colour: pale, fade: tint, drag: 3 });
        fx.burst(6, 22, { texture: smoke, x, y, life: 0.8, size: 14, end: 26, colour: tint, alpha: 0.35, drag: 2, spin: 1 });
        this.wave(x, y, 5, 420);
        break;
      case 'goal': {
        const lost = other(side);
        this.play(`goal-${TEAM[side]}`, x, y, 104, 0.95);
        fx.burst(70, 300, { texture: spark, x, y, life: 0.9, size: 18, colour: 0xffffff, fade: tint, drag: 2.6, streak: true });
        fx.burst(46, 210, { texture: rock, x, y, life: 1.5, size: 3.4, end: 2.6, colour: tint, drag: 2.4, spin: 9, solid: true });
        fx.burst(18, 190, { texture: rock, x, y, life: 1.5, size: 3.2, end: 2.4, colour: TINT[lost], drag: 2.4, spin: -9, solid: true });
        fx.add({ texture: glow, x, y, life: 0.6, size: 230, end: 60, colour: 0xffffff, fade: tint, alpha: 0.85 });
        this.surge[side] = 1.6;
        this.players[lost]!.flicker = 1;
        // All the way round the arena.
        for (const end of [0, 1]) for (const at of [0.2, 0.5, 0.8]) this.run(side, this.w * at, end * this.h, 46, 1.3);
        this.wave(x, y, 34, 560);
        this.wave(x, y, 18, 340);
        this.lens.split = 26;
        this.lens.colour(tint, 0.22);
        this.shake = 3;
        break;
      }
      case 'penalty':
        this.play('freeze', x, y, 84, 0.75, 0);
        fx.burst(26, 95, { texture: shard, x, y, life: 0.9, size: 7, end: 3, colour: ICE, alpha: 0.9, drag: 3, spin: 4 });
        fx.burst(12, 36, { texture: smoke, x, y, life: 1.6, size: 26, end: 48, colour: ICE, alpha: 0.3, drag: 1.6, spin: 0.6 });
        this.lens.colour(ICE, 0.12);
        this.lens.split = 8;
        this.wave(x, y, 14, 420);
        break;
      case 'unlock':
        // The ice breaks off all the way round.
        for (let i = 0; i < 34; i++) {
          const a = wide(0, TAU), v = wide(50, 150);
          fx.add({ texture: shard, x: x + Math.cos(a) * 24, y: y + Math.sin(a) * 24, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: wide(0.4, 0.9), size: wide(4, 9), end: 2, colour: ICE, fade: tint, drag: 3, spin: wide(-9, 9) });
        }
        player.hot = 1;
        this.wave(x, y, 10);
        break;
      case 'over':
        this.party = 4;
        this.winner = world.result?.winner ?? null;
        if (this.winner !== null) this.surge[this.winner] = 2;
        break;
      case 'refused':
        fx.burst(5, 40, { texture: smoke, x: x + Math.cos(p.heading) * R, y: y + Math.sin(p.heading) * R, life: 0.5, size: 10, end: 18, colour: 0x8fa3c4, alpha: 0.4, drag: 3 }, p.heading, 1.4);
        break;
      default:
    }
  }

  // ---- every frame ----

  update(dt: number, world: DuelWorld, view: DuelView): void {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 5);
    const s = this.calm_ ? 0 : this.shake * this.scale;
    this.world.position.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    this.over.clear();
    this.arena(dt);
    this.score(dt, world, view);
    for (const side of SIDES) {
      this.player(dt, world, side, view);
      this.puck(dt, world, side, view);
    }
    if (view.fingers) this.fingers(view.fingers);
    this.celebrate(dt);
    this.advance(dt);
    this.words(dt, view);
    this.particles.update(dt);
    this.lens.update(dt);
    this.app.renderer.render(this.app.stage);
  }

  private arena(dt: number): void {
    const { w, h } = this;
    SIDES.forEach((side) => {
      this.surge[side] = Math.max(0, this.surge[side] - dt * 0.9);
      const breath = this.calm_ ? 0 : 0.035 * Math.sin(this.time * 0.9 + side * Math.PI);
      this.ends[side]!.alpha = 0.13 + breath + Math.min(1, this.surge[side]) * 0.5;
    });
    if (this.calm_) return;
    // Now and then a light sets off along each half of the wall, and dust drifts through the air.
    if ((this.idle -= dt) <= 0) {
      this.idle = 2.6;
      this.run(0, w / 2, h, 15, 1.5);
      this.run(1, w / 2, 0, 15, 1.5);
    }
    if (Math.random() < dt * 7) {
      const y = Math.random() * h;
      this.particles.add({ texture: this.shapes.dot, x: Math.random() * w, y, vx: wide(-3, 3), vy: wide(-4, 4), life: wide(3, 6), size: wide(0.6, 1.5), end: 0.5, colour: TINT[y > h / 2 ? 0 : 1], alpha: 0.5 });
    }
  }

  private score(dt: number, world: DuelWorld, view: DuelView): void {
    const { w, h } = this, s = this.scale, strip = this.strip, y = (strip / 2) * s;
    this.hud.visible = this.bar.visible = !view.menu;
    if (view.menu) return;
    const last = world.clock <= 10 && world.phase !== 'over';
    this.clock.text = formatClock(world.clock);
    this.clock.tint = last ? 0xff7a7a : 0xffffff;
    this.clock.scale.set(last && view.live && !this.calm_ ? 1 + 0.16 * (world.clock % 1) ** 3 : 1);
    for (const side of SIDES) {
      // On the right of the screen for both, because the clock and the pause button are on the left.
      const t = this.huds[side]!, p = world.players[side], x = (side === 0 ? 1 : -1) * w * 0.27 * s;
      if (p.score !== t.shown) {
        t.bump = p.score > t.shown ? 1 : 0;
        t.shown = p.score;
      }
      t.bump = Math.max(0, t.bump - dt * 1.6);
      t.score.text = String(p.score);
      t.score.scale.set(this.calm_ ? 1 : 1 + 0.9 * t.bump ** 2);
      // How to get moving again if you are frozen.
      const set = (top: string, bottom: string, a: number, b: number, inkA: number, inkB: number) => {
        t.top.text = top;
        t.bottom.text = bottom;
        t.top.style.fontSize = a * s;
        t.bottom.style.fontSize = b * s;
        t.top.tint = inkA;
        t.bottom.tint = inkB;
        t.top.position.set(x, y - a * 0.62 * s);
        t.bottom.position.set(x, y + a * 0.66 * s);
      };
      if (p.locked) {
        const size = Math.min(6.5, w * 0.038);
        if (p.penalty > 0) set('Frozen', String(Math.ceil(p.penalty)), size, size, ICE, ICE);
        else set('Put your', view.fingers ? 'fingers back' : 'Slidestick back', size, size, ICE, ICE);
      } else t.top.text = t.bottom.text = '';
      t.seconds.text = `${p.exposure.toFixed(0)}s`;
      t.dot.visible = !p.locked && world.facesOpponent(side);
    }

    // Tug of war: the bar grows towards the end of whoever would win a tie.
    const [a, b] = world.players, length = this.barLength, x = w - 10, middle = h / 2, g = this.bar.clear();
    g.roundRect(x, middle - length / 2, 4, length, 2).fill({ color: 0x101c2e, alpha: 0.9 }).stroke({ color: 0x4b5872, width: 0.4 });
    const lead = Math.max(-1, Math.min(1, (a.exposure - b.exposure) / 10)); // full at 10 s ahead
    if (lead !== 0) {
      const tall = (Math.abs(lead) * (length - 1.6)) / 2, top = lead > 0 ? middle : middle - tall, side = lead > 0 ? 0 : 1;
      g.roundRect(x - 0.6, top - 0.6, 5.2, tall + 1.2, 2).fill({ color: TINT[side], alpha: 0.2 });
      g.roundRect(x + 0.8, top, 2.4, tall, 1).fill(TINT[side]);
      g.roundRect(x + 1.6, top + 0.5, 0.8, Math.max(0, tall - 1), 0.4).fill({ color: PALE[side], alpha: 0.9 });
    }
    g.rect(x - 1.2, middle - 0.4, 6.4, 0.8).fill(0xffffff);
  }

  private player(dt: number, world: DuelWorld, side: Side, view: DuelView): void {
    const p = world.players[side], t = this.players[side]!, a = world.alpha, pulse = this.calm_ ? 0 : Math.sin(this.time * 3 + side * 2);
    const x = p.px + (p.x - p.px) * a, y = p.py + (p.y - p.py) * a, facing = world.facesOpponent(side);
    t.box.position.set(x, y);
    t.box.rotation = p.heading + UP; // the pictures point up
    t.frozen = ease(t.frozen, p.locked ? 1 : 0, p.locked ? 9 : 16, dt);
    t.hot = Math.max(0, t.hot - dt * 3.2);
    t.flicker = Math.max(0, t.flicker - dt * 0.9);
    t.open = ease(t.open, !p.locked && facing ? 1 : 0.18, 9, dt);
    const waiting = !p.puck.active && !p.locked && world.phase !== 'over';
    t.loaded = ease(t.loaded, waiting ? 1 : 0, waiting ? 10 : 40, dt);

    const there = view.held[side] || p.locked ? 1 : 0.5;
    // A ring that has just been scored in sputters like a broken light.
    const dead = t.flicker > 0 && !this.calm_ && Math.sin(this.time * 47) + Math.sin(this.time * 31) > 0.5 ? 0.35 : 1;
    t.ring.alpha = there * dead * (1 - t.frozen * 0.8);
    t.bloom.alpha = there * dead * (1 - t.frozen) * (0.16 + 0.08 * pulse + t.hot * 0.85);
    t.ice.alpha = t.frozen;
    t.piece.alpha = there;
    t.piece.tint = p.locked ? 0xbfd6ee : 0xffffff;
    t.pool.tint = p.locked ? ICE : TINT[side];
    t.pool.alpha = there * dead * (0.2 + 0.03 * pulse + t.hot * 0.3);
    t.goal.alpha = t.open * (0.85 + 0.15 * pulse);
    t.ready.alpha = Math.min(1, t.loaded * 1.2);
    t.ready.scale.set((10.4 / t.ready.texture.width) * 0.75 * (this.calm_ ? 1 : Math.max(0, outBack(t.loaded))));
    if (!this.calm_) t.ready.rotation += dt * 2.5;

    if (p.locked) {
      if (Math.random() < dt * 14) {
        const at = wide(0, TAU);
        this.particles.add({ texture: this.shapes.dot, x: x + Math.cos(at) * 25, y: y + Math.sin(at) * 25, vx: Math.cos(at) * 8, vy: Math.sin(at) * 8, life: 1.4, size: wide(1, 2.4), end: 0.4, colour: ICE, alpha: 0.8 });
      }
      const left = p.penalty / D.penaltyS;
      if (left > 0) for (const [width, alpha] of [[4, 0.2], [1.2, 1]] as const) this.ringOf(x, y, R + 5, left).stroke({ color: ICE, width, alpha, cap: 'round' });
    }

    // Points from the ring to the opponent while the goal is turned away.
    const arrow = this.arrows[side]!;
    arrow.visible = world.phase !== 'over' && !p.locked && !facing && !view.menu;
    if (arrow.visible) {
      const way = world.towardsOpponent(side), out = R + 6.5 + (this.calm_ ? 0 : 1.2 * Math.sin(this.time * 6));
      arrow.position.set(x + Math.cos(way) * out, y + Math.sin(way) * out);
      arrow.rotation = way + UP;
      arrow.alpha = this.calm_ ? 1 : 0.8 + 0.2 * Math.sin(this.time * 6);
    }
  }

  private ringOf(x: number, y: number, r: number, part: number): Graphics {
    return this.over.beginPath().arc(x, y, r, -UP, -UP + TAU * Math.min(0.9999, part));
  }

  private puck(dt: number, world: DuelWorld, side: Side, view: DuelView): void {
    const k = world.players[side].puck, t = this.pucks[side]!, a = world.alpha;
    t.box.visible = t.rope.visible = k.active;
    if (!k.active) {
      t.past = [];
      return;
    }
    const x = k.px + (k.x - k.px) * a, y = k.py + (k.y - k.py) * a, speed = Math.hypot(k.vx, k.vy);
    const ending = k.life < 1.5, blink = ending && !this.calm_ ? 0.65 + 0.35 * Math.cos(k.life * 22) : 1;
    t.box.position.set(x, y);
    t.box.alpha = blink;
    t.disc.rotation = this.calm_ ? 0 : (side === 0 ? 1 : -1) * (D.puck.lifeS - k.life) * (4 + speed * 0.03);
    t.light.alpha = 0.45 + Math.min(0.4, speed / 800);
    t.life.clear().arc(0, 0, D.puck.radius + 1.8, -UP, -UP + TAU * Math.min(0.9999, k.life / D.puck.lifeS)).stroke({ color: ending ? RED : 0xffffff, width: 0.8, cap: 'round', alpha: 0.9 });

    // The trail follows where it has been, so it bends round every bounce. It waits when the match does.
    if (view.live) {
      for (const p of t.past) p.t += dt;
      t.past.unshift({ x, y, t: 0 });
      while (t.past.length > 2 && t.past[t.past.length - 2]!.t > TRAIL_S) t.past.pop();
    }
    const wideMm = 8.5, size = wideMm / t.rope.texture.height;
    t.rope.scale.set(size);
    t.rope.alpha = blink;
    let i = 0;
    t.points.forEach((point, n) => {
      const age = (n / (TRAIL_POINTS - 1)) * TRAIL_S;
      while (i < t.past.length - 2 && t.past[i + 1]!.t < age) i++;
      const from = t.past[i] ?? { x, y, t: 0 }, to = t.past[i + 1] ?? from, f = to.t > from.t ? Math.max(0, Math.min(1, (age - from.t) / (to.t - from.t))) : 0;
      // Points on top of each other would twist the rope, so a new trail starts out tiny.
      point.set((from.x + (to.x - from.x) * f - k.vx * n * 1e-5) / size, (from.y + (to.y - from.y) * f - k.vy * n * 1e-5) / size);
    });
    if (view.live && (t.ember -= dt * speed) <= 0) {
      t.ember = 5; // mm between them
      this.particles.add({ texture: this.shapes.dot, x: x + wide(-2, 2), y: y + wide(-2, 2), vx: -k.vx * 0.12 + wide(-12, 12), vy: -k.vy * 0.12 + wide(-12, 12), life: wide(0.3, 0.7), size: wide(1.2, 2.8), end: 0.3, colour: PALE[side], fade: TINT[side], drag: 2 });
    }
  }

  /** Rings around each finger in use, wide enough to see past a fingertip. */
  private fingers(trackers: readonly [FingerTracker, FingerTracker]): void {
    for (const side of SIDES) for (const f of trackers[side].fingers) {
      this.over.circle(f.x, f.y, 10).stroke({ color: f.trigger ? 0xffffff : TINT[side], width: f.trigger ? 1.2 : 0.7, alpha: f.trigger ? 0.9 : 0.45 });
    }
  }

  /** Fountains of confetti from both walls for the winner. */
  private celebrate(dt: number): void {
    if (this.party <= 0) return;
    this.party -= dt;
    if (this.winner === null) return;
    const side = this.winner, { w, h } = this;
    this.surge[side] = Math.max(this.surge[side], 0.7);
    for (let n = dt * 70; n > 0; n--) {
      if (Math.random() > n) break;
      const left = Math.random() < 0.5, a = (left ? 0 : Math.PI) + wide(-0.7, 0.7), v = wide(90, 230);
      this.particles.add({ texture: this.shapes.rock, x: left ? 2 : w - 2, y: h * wide(0.2, 0.8), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: wide(1, 2.2), size: wide(2, 4), end: 2, colour: Math.random() < 0.7 ? TINT[side] : PALE[side], drag: 1.8, spin: wide(-10, 10), solid: true });
    }
  }

  private advance(dt: number): void {
    this.playing = this.playing.filter((p) => {
      p.age += dt;
      const t = p.age / p.span;
      if (t >= 1) {
        p.sprite.destroy();
        return false;
      }
      // Without movement, one picture fades away.
      const frame = this.calm_ ? 2 : Math.floor(t * p.frames.length);
      p.sprite.texture = p.frames[frame]!;
      p.sprite.alpha = this.calm_ ? 1 - t : 1;
      return true;
    });
    this.runners = this.runners.filter((r) => {
      r.age += dt;
      const t = r.age / r.span;
      if (t >= 1) {
        r.sprite.destroy();
        return false;
      }
      r.at += r.speed * dt;
      const at = this.wallAt(r.at), long = r.size * 1.8, thin = r.size * 0.4;
      r.sprite.position.set(at.x, at.y);
      r.sprite.setSize(at.upright ? thin : long, at.upright ? long : thin);
      r.sprite.alpha = Math.min(1, t * 8) * (1 - t) ** 1.2;
      return true;
    });
  }

  /** Big text for the countdown or a goal, turned to face each player. */
  private words(dt: number, view: DuelView): void {
    const text = view.menu ? '' : view.banner ?? '';
    if (text !== this.banner) {
      this.banner = text;
      this.bannerAge = 0;
      // Each number of the countdown powers the rings up.
      if (/^\d$/.test(text)) for (const side of SIDES) {
        const p = this.players[side]!;
        p.hot = 0.9;
        this.wave(p.box.x, p.box.y, 7, 460);
      }
    }
    this.bannerAge += dt;
    const size = (this.calm_ ? 1 : Math.max(0.01, outBack(Math.min(1, this.bannerAge / 0.32)))) / this.scale;
    this.banners.forEach((t, side) => {
      t.visible = text !== '';
      if (!t.visible) return;
      t.text = text;
      t.tint = view.bannerSide === null ? 0xffffff : TINT[view.bannerSide];
      t.scale.set(size);
      t.position.set(this.w / 2, this.h / 2 + (side === 0 ? 1 : -1) * (this.strip + 16));
    });
  }

  destroy(): void {
    this.reset();
    for (const k of this.pucks) k.rope.geometry.destroy();
    this.app.stage.removeChildren();
    this.view.destroy({ children: true });
    for (const t of Object.values(this.shapes)) t.destroy(true);
    this.art.destroy();
  }
}
