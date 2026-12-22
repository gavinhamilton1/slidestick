import { Application, Container, Graphics, MeshRope, Point, Rectangle, Sprite, Text } from 'pixi.js';
import { CONFIG } from '../config';
import { ShowdownLayout } from '../showdown/render';
import { guardOf, ROSTER, seeded, type Pick, type Side } from '../showdown/world';
import { CAST, outText } from './cast';
import { Lens } from './lens';
import { Particles } from './particles';
import { makeShapes, type Pictures, type Shapes } from './pictures';
import type { Puppet } from './puppet';
import type { ClashSound } from './sound';
import type { ClashWorld, Round } from './world';

const C = CONFIG.clash;
const SIDES = [0, 1] as const;
const TINT = [0x35b6c9, 0xf08a24] as const, BRIGHT = [0x7ff0f5, 0xffb457] as const, PALE = [0xd8fdff, 0xffedc8] as const;
const DEEP = [0x2a4fd0, 0xc22a10] as const;
const GOLD = 0xffd166, PINK = 0xf5306f, NAVY = 0x10123e;
const FONT = 'system-ui, sans-serif';

type Spot = { x: number; y: number };
const other = (side: Side): Side => (side === 0 ? 1 : 0);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const outBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const smooth = (t: number) => t * t * (3 - 2 * t);
const wide = (min: number, max: number) => min + Math.random() * (max - min);

/** What the game wants to have on the screen, besides the show itself. */
export interface View {
  charge: readonly [number, number];
  who: readonly [Pick | null, Pick | null];
  /** Picked, but kept secret for now. */
  hidden: readonly [boolean, boolean];
  world: ClashWorld;
}

type Hit = { side: Side; to: Spot; hit: boolean };
interface Job { age: number; length: number; step: (t: number) => void; done: () => void }

/** Draws the battlefield and plays out each round on it. All sizes are CSS pixels. */
export class ClashScene {
  layout: ShowdownLayout;
  /** Called when the shots land, which is when everyone sees the result. */
  onLand: () => void = () => {};
  readonly particles = new Particles(C.maxParticles);
  private readonly shapes: Shapes = makeShapes();
  private readonly lens = new Lens();
  private readonly view = new Container(); // what the lens looks at
  private readonly world = new Container(); // what the camera moves
  private readonly ground: Sprite;
  private readonly portal: Sprite;
  private readonly crystal: Sprite;
  private readonly stand_: Sprite;
  private readonly heart: Sprite; // the glow behind the crystal
  private readonly bolts = new Graphics();
  private readonly slabs: Sprite[][];
  private readonly pools: Sprite[]; // light on the ground under each side
  private readonly rings = new Graphics();
  private readonly shots = new Container();
  private readonly beams = new Graphics();
  private readonly signs = new Container();
  private readonly puppets: Puppet[]; // all eight, by piece
  private readonly locks: [Sprite, Sprite]; // each side's target lock, on the other side's piece
  private readonly secrets: Text[];
  private readonly on: [number | null, number | null] = [null, null]; // the pieces on the screen
  private readonly seen: [number, number] = [0, 0]; // how far each has appeared
  private readonly leaving: [number, number] = [0, 0]; // how far through the portal
  private round: Round | null = null; // being shown
  private readonly gone = new Set<number>(); // knocked out during this show
  private open = 1; // how big the portal is
  private lift = 0; // the crystal rising out of its stand
  private readonly shadows: [Graphics, Graphics];
  private readonly stats: { box: Container; words: Text; bar: Graphics }[];
  private readonly vaults: { box: Container; meter: Sprite; icon: Sprite; glow: Sprite }[];
  private portalSize = 1;
  private heartSize = 1;
  private jobs: Job[] = [];
  private time = 0;
  private freeze = 0;
  private shake = 0;
  private zoom = 0; // extra, on top of 1
  private dim = 0;
  private boltAge = 1;
  private storm = 0; // how wild the rift is
  private fighting = 0; // rises to 1 in the Guard fight, when everything is more tense
  private at: [Spot, Spot] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private row: [number, number] = [1, 1]; // the box each champion stands at
  private charged: [number, number] = [0, 0];
  private calm_ = false;
  private playing = false;
  private locked: [boolean, boolean] = [false, false];
  private shown: [number, number] = [0, 0]; // defence, which only drops once a hit has landed

  constructor(app: Application, private readonly pictures: Pictures, private readonly sound: ClashSound, private wanted: number) {
    this.layout = new ShowdownLayout(1, 1, wanted);
    const sprite = (name: string, parent: Container = this.world) => {
      const s = new Sprite(pictures.get(name));
      s.anchor.set(0.5);
      parent.addChild(s);
      return s;
    };
    const glow = (colour: number, parent: Container = this.world) => {
      const s = new Sprite(this.shapes.glow);
      s.anchor.set(0.5);
      s.tint = colour;
      s.blendMode = 'add';
      parent.addChild(s);
      return s;
    };
    app.stage.eventMode = 'none';
    app.stage.addChild(this.view);
    this.view.addChild(this.world);
    this.view.filters = [this.lens.filter];

    this.ground = sprite('board');
    this.pools = SIDES.map((s) => glow(TINT[s]));
    this.bolts.blendMode = 'add';
    this.portal = sprite('portal');
    this.portal.blendMode = 'add';
    this.world.addChild(this.bolts);
    this.heart = glow(0x9fd8ff);
    this.stand_ = sprite('crystal-stand');
    this.crystal = sprite('crystal');
    this.slabs = SIDES.map((s) => [1, 2, 3].map((n) => sprite(`slab-${s === 0 ? 'teal' : 'orange'}-${n}`)));
    this.shadows = SIDES.map(() => {
      const g = new Graphics().ellipse(0, 0, 100, 26).fill({ color: 0x05070d, alpha: 0.4 });
      this.world.addChild(g);
      return g;
    }) as [Graphics, Graphics];
    this.world.addChild(this.particles.solid);
    this.puppets = CAST.map(({ make, art }) => make(pictures.get(art), this.shapes));
    for (const c of this.puppets) c.visible = false;
    this.world.addChild(...this.puppets);
    this.rings.blendMode = 'normal';
    this.beams.blendMode = 'add';
    this.world.addChild(this.rings, this.shots, this.beams, this.particles.bright);
    this.locks = SIDES.map((s) => {
      const lock = sprite(`lock-${s === 0 ? 'teal' : 'orange'}`);
      lock.visible = false;
      return lock;
    }) as [Sprite, Sprite];
    this.secrets = SIDES.map((s) => {
      const t = new Text({ text: '?', style: { fontFamily: FONT, fontSize: 96, fontWeight: '900', fill: PALE[s], stroke: { color: NAVY, width: 16, join: 'round' } } });
      t.anchor.set(0.5);
      this.world.addChild(t);
      return t;
    });
    this.stats = SIDES.map((s) => {
      const box = new Container(), bar = new Graphics();
      const words = new Text({ text: '', style: { fontFamily: FONT, fontSize: 30, fontWeight: '800', fill: PALE[s], stroke: { color: NAVY, width: 8, join: 'round' } } });
      words.anchor.set(0.5, 1);
      box.addChild(bar, words);
      this.world.addChild(box);
      return { box, words, bar };
    });
    this.world.addChild(this.signs);
    this.vaults = SIDES.map((s) => {
      const name = s === 0 ? 'teal' : 'orange', box = new Container();
      this.view.addChild(box);
      const light = glow(TINT[s], box);
      const meter = sprite(`energy-${name}-0`, box), icon = sprite(`vault-${name}`, box);
      return { box, meter, icon, glow: light };
    });
  }

  set calm(value: boolean) {
    this.calm_ = value;
    this.lens.calm = value;
  }

  /** From 0 to 1, for screens that can't keep up. */
  set detail(value: number) { this.particles.amount = value; }

  resize(w: number, h: number): void {
    const l = this.layout = new ShowdownLayout(w, h, this.wanted, true), cx = w / 2, cy = h / 2;
    this.view.filterArea = new Rectangle(0, 0, w, h);
    this.lens.place(w, h, l.facing);
    this.world.pivot.set(cx, cy);
    this.world.position.set(cx, cy);
    // The board fills the screen, turned so that Teal is at the bottom when they face each other.
    const g = this.ground, tw = g.texture.width, th = g.texture.height;
    const [long, short] = l.facing ? [h, w] : [w, h];
    g.scale.set(Math.max(long / tw, short / th) * 1.04); // a little over, so a shake never shows the edge
    g.rotation = l.facing ? -Math.PI / 2 : 0;
    g.position.set(cx, cy);
    const s = l.size, heart = this.duel ? Math.min(s * 1.1, l.field().h * 0.72) : Math.min(s * 1.25, (l.facing ? h : w) * (l.facing ? 0.19 : 0.24));
    this.portal.position.set(cx, cy);
    this.portalSize = heart * 1.6;
    this.heartSize = heart;
    this.heart.position.set(cx, cy);
    this.heart.width = this.heart.height = heart * 2;
    this.crystal.height = heart;
    this.crystal.scale.x = this.crystal.scale.y;
    for (const side of SIDES) {
      this.slabs[side]!.forEach((slab, i) => {
        const m = this.boxMiddle(side, i);
        slab.position.set(m.x, m.y);
        slab.scale.set((s * 1.24) / slab.texture.width); // the picture has a glow round it
      });
      const v = this.vaults[side]!, long = Math.min((l.facing ? h : w) * 0.36, l.band * 4.6), high = l.band * 0.86;
      v.meter.scale.set(Math.min(long / v.meter.texture.width, high / v.meter.texture.height));
      v.icon.scale.set((l.band * 1.15) / v.icon.texture.height);
      v.icon.x = -v.meter.width / 2 - v.icon.width * 0.42;
      v.glow.width = v.meter.width * 1.5;
      v.glow.height = l.band * 3;
      v.glow.alpha = 0;
      if (l.facing) {
        v.box.rotation = -Math.PI / 2;
        v.box.position.set(side === 0 ? w - l.band * 0.55 : l.band * 0.55, side === 0 ? h * 0.74 : h * 0.24);
      } else {
        v.box.rotation = 0;
        v.box.position.set(side === 0 ? w * 0.27 : w * 0.76, l.band * 0.6);
      }
      this.at[side] = this.stand(side, this.row[side]);
    }
  }

  boxMiddle(side: Side, i: number): Spot {
    const b = this.layout.box(side, i);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  }

  /** The boxes face each other with not much room between, so the champions stand side by side in the middle. */
  private get duel(): boolean { return this.layout.facing && this.layout.field().h < this.layout.size * 1.9; }

  /** The champion appears in front of the box, where a hand won't cover it. */
  private stand(side: Side, box: number): Spot {
    const l = this.layout, m = this.boxMiddle(side, box), s = l.size, dir = side === 0 ? 1 : -1, f = l.field();
    if (this.duel) return { x: l.width * (side === 0 ? 0.25 : 0.75), y: f.y + f.h * 0.86 };
    if (l.facing) {
      // The middle box is right by the crystal, so step to one side of it.
      const aside = box === 1 ? -dir * (s * 0.35 + this.tall * 0.3) : 0;
      return { x: m.x + aside, y: side === 0 ? f.y + f.h * 0.96 : f.y + f.h * 0.36 };
    }
    return { x: m.x + dir * (s * 0.5 + this.tall * 0.52), y: m.y + this.tall * 0.42 };
  }

  private get tall(): number {
    const l = this.layout, f = l.field();
    if (this.duel) return Math.min(f.h * 0.86, l.width * 0.29);
    return l.facing ? Math.min(l.size * 1.2, f.h * 0.34) : Math.min(l.size * 1.45, f.w * 0.34);
  }

  private champion(side: Side): Puppet | null {
    const id = this.on[side];
    return id === null ? null : this.puppets[id]!;
  }

  /** The middle of a side's champion, or its box if there is nobody to see. */
  private target(side: Side): Spot {
    return this.champion(side)?.middle ?? this.boxMiddle(side, this.row[side]);
  }

  // ---- a small timeline ----

  private run(length: number, step: (t: number) => void): Promise<void> {
    return new Promise((done) => { this.jobs.push({ age: 0, length, step, done }); });
  }
  private wait(s: number): Promise<void> { return this.run(s, () => {}); }

  /** Every picture. Returns nothing, and never waits. */
  update(dt: number, view: View): void {
    this.freeze -= dt;
    const slow = this.freeze > 0 ? 0.04 : 1, d = dt * slow;
    this.time += d;
    // Finishing a job can start another, so go through a copy.
    const jobs = this.jobs;
    this.jobs = [];
    for (const j of jobs) {
      j.age += d;
      j.step(Math.min(1, j.age / j.length));
      if (j.age >= j.length) j.done();
      else this.jobs.push(j);
    }
    this.charging(d, view);
    this.particles.update(d);
    this.fighting += ((view.world.state.fight === null ? 0 : 1) - this.fighting) * Math.min(1, d * 2);
    this.rift(d);
    for (const side of SIDES) { this.pose(side, d, view); this.lock(side, view); }
    this.lens.rift = 0.7 + this.wild * 2.2;
    this.lens.update(d);
    this.camera(dt);
  }

  private get wild(): number { return Math.max(this.storm, this.fighting * 0.3); }

  private camera(dt: number): void {
    this.shake *= Math.exp(-6.5 * dt);
    const k = this.calm_ ? 0 : this.shake;
    const cx = this.layout.width / 2, cy = this.layout.height / 2;
    this.world.position.set(cx + wide(-k, k), cy + wide(-k, k));
    this.world.rotation = wide(-k, k) * 0.0006;
    this.world.scale.set(1 + (this.calm_ ? 0 : this.zoom));
    const g = Math.round(255 * (1 - Math.max(this.dim, this.fighting * 0.45) * 0.5));
    this.ground.tint = (g << 16) | (g << 8) | Math.round(255 * (1 - Math.max(this.dim, this.fighting * 0.45) * 0.34));
  }

  private charging(dt: number, view: View): void {
    const s = this.layout.size, g = this.rings.clear();
    for (const side of SIDES) {
      const target = this.playing ? 0 : view.charge[side], box = view.who[side]?.box ?? null, secret = this.secrets[side]!;
      this.charged[side] = this.playing ? Math.max(0, this.charged[side] - dt * 3) : target;
      const v = this.charged[side], pool = this.pools[side]!;
      if (box !== null && !this.playing && box !== this.row[side]) this.row[side] = box;
      const m = this.boxMiddle(side, this.row[side]);
      secret.visible = !this.playing && box !== null && view.hidden[side];
      secret.position.set(m.x, m.y);
      secret.scale.set((s * 0.7) / 110 * (1 + 0.04 * Math.sin(this.time * 4)));
      pool.position.set(m.x, m.y);
      pool.width = pool.height = s * (2 + v * 1.6 + Math.sin(this.time * 14) * 0.08 * v);
      pool.alpha = v * 0.75;
      this.slabs[side]!.forEach((slab, i) => {
        const lit = box === i || (this.playing && this.row[side] === i);
        const wave = 0.8 + 0.2 * Math.sin(this.time * 3 + i * 0.9 + side * 2);
        slab.alpha = lit ? 1 : this.playing ? 0.75 : 0.86 + 0.14 * wave;
        const k = Math.round(255 * (lit ? 1 : 0.72 + 0.2 * wave));
        slab.tint = (k << 16) | (k << 8) | k;
      });
      if (v <= 0 || this.playing) continue;
      // The ring goes round the outside, where a hand on the piece doesn't hide it.
      const r = s * 0.62, w = Math.max(6, s * 0.06), from = -Math.PI / 2, to = from + v * Math.PI * 2, full = v >= 1;
      g.circle(m.x, m.y, r).stroke({ width: w * 1.7, color: NAVY, alpha: 0.85 });
      g.circle(m.x, m.y, r).stroke({ width: w, color: 0x26324f });
      g.moveTo(m.x + Math.cos(from) * r, m.y + Math.sin(from) * r).arc(m.x, m.y, r, from, to)
        .stroke({ width: w, color: full ? GOLD : BRIGHT[side], cap: 'round' });
      g.moveTo(m.x + Math.cos(from) * r, m.y + Math.sin(from) * r).arc(m.x, m.y, r, from, to)
        .stroke({ width: w * 0.3, color: 0xffffff, alpha: 0.7, cap: 'round' });
      const tip = { x: m.x + Math.cos(to) * r, y: m.y + Math.sin(to) * r };
      const rate = dt * (40 + v * 110);
      for (let n = rate; n > Math.random(); n--) {
        const a = Math.random() * 6.28, far = s * wide(0.9, 1.5);
        this.particles.add({ texture: this.shapes.dot, x: m.x + Math.cos(a) * far, y: m.y + Math.sin(a) * far, to: m, bend: 0.5, life: wide(0.3, 0.55), size: s * 0.09, end: s * 0.02, colour: BRIGHT[side], fade: PALE[side] });
      }
      this.particles.add({ texture: this.shapes.dot, ...tip, vx: wide(-70, 70), vy: wide(-70, 70), life: 0.3, size: w * 2, colour: 0xffffff, fade: BRIGHT[side] });
    }
  }

  /** Which champion should be on the screen. */
  private wantedOn(side: Side, view: View): number | null {
    if (this.playing) {
      const id = this.round?.picks[side].id ?? null;
      return id === null || this.gone.has(id) ? null : id;
    }
    return view.hidden[side] ? null : view.who[side]?.id ?? null;
  }

  private pose(side: Side, dt: number, view: View): void {
    const want = this.wantedOn(side, view), to = this.stand(side, this.row[side]), at = this.at[side], s = this.layout.size;
    if (this.on[side] !== want) {
      this.seen[side] = Math.max(0, this.seen[side] - dt * 6);
      if (this.seen[side] === 0) {
        const old = this.champion(side);
        if (old) old.visible = false;
        this.on[side] = want;
        const c = this.champion(side);
        if (c) {
          Object.assign(c, { visible: true, wind: 0, lunge: 0, hurt: 0, flash: 1.2, power: 0 });
          Object.assign(at, to);
          this.shown[side] = view.world.state.pieces[want!]!.defence;
          if (this.playing && this.round) this.shown[side] = this.round.before[side];
          this.sound.appear(side);
          for (let i = 0; i < 26; i++) {
            this.particles.add({ texture: this.shapes.spark, x: to.x + wide(-0.4, 0.4) * this.tall, y: to.y + wide(-0.1, 0.1) * this.tall, vy: -wide(1, 4) * s, life: wide(0.3, 0.6), size: s * 0.24, colour: PALE[side], fade: TINT[side], streak: true, drag: 2 });
          }
        }
      }
    } else if (want !== null) this.seen[side] = Math.min(1, this.seen[side] + dt * 5);
    const c = this.champion(side), { box, words, bar } = this.stats[side]!, seen = this.seen[side], shadow = this.shadows[side];
    const v = this.vaults[side]!, name = side === 0 ? 'teal' : 'orange';
    if (!this.playing) v.meter.texture = this.pictures.get(`energy-${name}-${view.world.state.energy[side]}`);
    v.glow.alpha = Math.max(view.world.state.fight === side ? 0.35 + 0.2 * Math.sin(this.time * 5) : 0, v.glow.alpha - dt * 0.9);
    box.visible = shadow.visible = c !== null;
    if (!c) return;
    const id = this.on[side]!, tall = this.tall * CAST[id]!.size, move = 1 - Math.exp(-14 * dt);
    at.x = lerp(at.x, to.x, move);
    at.y = lerp(at.y, to.y, move);
    const leave = smooth(this.leaving[side]), cx = this.layout.width / 2, cy = this.layout.height / 2;
    const k = (tall / c.high) * (1 - leave * 0.92), pop = this.on[side] === want ? outBack(seen) : seen;
    c.position.set(lerp(at.x, cx, leave), lerp(at.y, cy, leave) - Math.sin(leave * Math.PI) * s * 0.4);
    c.rotation = leave * leave * 5 * (side === 0 ? 1 : -1);
    c.scale.set(k * (0.55 + 0.45 * pop) * c.face * (side === 0 ? 1 : -1), k * (0.4 + 0.6 * pop));
    c.alpha = Math.min(1, seen * 1.6);
    c.power = this.playing ? c.power * Math.exp(-4 * dt) : this.charged[side];
    c.update(dt);
    shadow.position.set(at.x, at.y);
    shadow.scale.set((this.tall / 210) * (1 - leave));
    shadow.alpha = seen;
    const f = ROSTER[id]!, piece = view.world.state.pieces[id]!, defence = this.shown[side];
    const text = `Attack ${piece.attack}   Defence ${defence}`;
    if (words.text !== text || words.label !== f.kind) {
      words.text = text;
      words.label = f.kind;
      const share = defence / piece.max;
      bar.clear().roundRect(-105, 4, 210, 16, 8).fill(NAVY).roundRect(-101, 8, 202, 8, 4).fill(0x26324f);
      if (share > 0) bar.roundRect(-101, 8, 202 * share, 8, 4).fill(share > 0.5 ? BRIGHT[side] : PINK);
    }
    box.alpha = seen * (1 - leave);
    box.scale.set(Math.max(0.46, Math.min(0.7, this.tall / 330)));
    box.position.set(at.x, at.y + this.tall * 0.15);
  }

  /** Locked On: a sight on whoever this side is certain to hit. */
  private lock(side: Side, view: View): void {
    const lock = this.locks[side], them = other(side);
    const sure = this.playing ? this.locked[side] : view.world.state.sure[side] && !view.world.state.over;
    lock.visible = sure && (this.playing || view.who[them] !== null);
    if (!lock.visible) return;
    const at = this.playing || !view.hidden[them] ? this.target(them) : this.boxMiddle(them, this.row[them]);
    lock.position.set(at.x, at.y);
    lock.rotation = this.playing ? lock.rotation * 0.8 : Math.sin(this.time * 1.5) * 0.5;
    lock.width = lock.height = this.layout.size * (this.playing ? 0.95 : 1.1 + 0.06 * Math.sin(this.time * 6));
    lock.alpha = 0.9;
  }

  /** Lightning down the split, and the portal turning behind the crystal. */
  private rift(dt: number): void {
    const { width: w, height: h, facing, size } = this.layout, cx = w / 2, cy = h / 2, wild = this.wild;
    this.portal.rotation += dt * (0.5 + wild * 5);
    this.portal.width = this.portal.height = this.portalSize * this.open;
    this.portal.alpha = 0.34 + 0.08 * Math.sin(this.time * 2) + wild * 0.22;
    this.heart.alpha = 0.3 + 0.1 * Math.sin(this.time * 3.1) + wild * 0.2;
    this.crystal.position.set(cx, cy + Math.sin(this.time * 1.6) * size * 0.02 - this.lift * size * 0.5);
    this.crystal.height = this.heartSize * (1 - this.lift * 0.75);
    this.crystal.scale.x = this.crystal.scale.y;
    this.crystal.rotation = this.lift * this.lift * 3;
    this.crystal.alpha = 1 - this.lift ** 4;
    this.crystal.texture = this.pictures.get(this.lift > 0 ? 'crystal-only' : 'crystal');
    this.stand_.visible = this.lift > 0;
    this.stand_.position.set(cx, cy);
    this.stand_.height = this.heartSize;
    this.stand_.scale.x = this.stand_.scale.y;
    if (Math.random() < dt * (9 + wild * 60)) {
      const along = Math.random(), off = wide(-14, 14);
      this.particles.add({ texture: this.shapes.dot, x: facing ? along * w : cx + off, y: facing ? cy + off : along * h, vx: wide(-40, 40), vy: wide(-60, 10), life: wide(0.6, 1.4), size: size * wide(0.03, 0.08), colour: Math.random() < 0.5 ? BRIGHT[0] : BRIGHT[1] });
    }
    this.boltAge += dt;
    if (this.boltAge < (this.calm_ ? 0.4 : 0.07)) return;
    this.boltAge = 0;
    const g = this.bolts.clear(), length = facing ? w : h, hole = size * 0.7;
    for (const side of SIDES) for (let n = 0; n < 1 + Math.round(wild * 2); n++) {
      const points: Spot[] = [];
      for (let i = 0; i <= 26; i++) {
        const a = (i / 26) * length, from = (a - length / 2) / hole;
        // Splits to go round the crystal.
        const round = Math.abs(from) < 1 ? Math.sqrt(1 - from * from) * hole * 0.95 : 0;
        const off = (side === 0 ? -1 : 1) * round + wide(-1, 1) * (7 + wild * 16);
        points.push(facing ? { x: a, y: cy - off } : { x: cx + off, y: a });
      }
      for (const [width, alpha, colour] of [[11, 0.16, TINT[side]], [4, 0.5, BRIGHT[side]], [1.6, 0.95, 0xffffff]] as const) {
        g.moveTo(points[0]!.x, points[0]!.y);
        for (const p of points) g.lineTo(p.x, p.y);
        g.stroke({ width: width * (1 + wild * 0.5), color: colour, alpha, join: 'round' });
      }
    }
  }

  // ---- the round ----

  /** Plays out what happened, and finishes when it's time for the next. */
  async play(round: Round): Promise<void> {
    this.playing = true;
    this.round = round;
    this.gone.clear();
    this.charged = [1, 1];
    this.locked = [...round.sure];
    for (const side of SIDES) this.row[side] = round.picks[side].box;
    this.sound.charge([0, 0]);
    this.sound.ready();
    if (round.sure[0] || round.sure[1]) this.sound.lock();
    const s = this.layout.size;
    for (const side of SIDES) {
      const m = this.boxMiddle(side, this.row[side]);
      this.particles.burst(26, s * 4, { texture: this.shapes.spark, ...m, life: 0.45, size: s * 0.3, end: s * 0.08, colour: PALE[side], fade: TINT[side], streak: true, drag: 3 });
      this.lens.wave(m.x, m.y, 9);
    }
    // Lean back and draw breath.
    await this.run(C.windUpS, (t) => {
      const e = smooth(t);
      this.move((c) => { c.wind = e; c.power = 0.5 + e * 0.5; });
      this.dim = this.zoom = 0;
      this.dim = e * 0.8;
      this.zoom = e * 0.045;
      this.storm = e * 0.5;
      for (const side of SIDES) {
        const m = this.champion(side)?.muzzle, a = Math.random() * 6.28;
        if (!m) continue;
        this.particles.add({ texture: this.shapes.dot, x: m.x + Math.cos(a) * s * 0.5, y: m.y + Math.sin(a) * s * 0.5, to: m, life: 0.22, size: s * 0.12, colour: BRIGHT[side], fade: 0xffffff });
        this.particles.add({ texture: this.shapes.glow, ...m, life: 0.09, size: s * (0.3 + e * 0.7), end: s * 0.3, colour: TINT[side], alpha: 0.7 });
      }
    });
    void this.run(0.12, (t) => { this.move((c) => { c.wind = 1 - t; c.lunge = t; }); })
      .then(() => this.wait(0.45))
      .then(() => this.run(0.4, (t) => { this.move((c) => { c.lunge = 1 - smooth(t); }); }));
    // Both land at the same moment.
    await Promise.all(SIDES.map((side) => this.attack(this.aim(side, round))));
    this.locked = [false, false];
    const hits = SIDES.filter((side) => round.hits[side]);
    if (hits.length) {
      this.freeze = this.calm_ ? 0 : C.freezeS;
      this.lens.split = 13;
      this.lens.colour(hits.length === 2 ? 0xfff0d0 : BRIGHT[hits[0]!], 0.16);
    }
    this.onLand();
    for (const side of SIDES) this.land(side, round);
    void this.run(0.9, (t) => { this.dim = 0.8 * (1 - smooth(t)); this.zoom = 0.045 * (1 - smooth(t)); this.storm = 0.5 * (1 - t); });
    await this.wait(0.35);
    const fallen = SIDES.filter((side) => round.after[side] === 0);
    for (const side of fallen) this.fall(side, round.picks[side].id);
    await Promise.all(hits.filter((side) => round.gained[side]).map((side) => this.bank(side, round.filled[side])));
    if (fallen.length) await this.wait(0.8);
    if (round.starts !== null) {
      this.sound.fight();
      this.lens.wave(this.layout.width / 2, this.layout.height / 2, 22, 700);
      const them = other(round.starts);
      this.vaults[them]!.meter.texture = this.pictures.get(`energy-${them === 0 ? 'teal' : 'orange'}-${round.energy[them]}`);
      this.news(`${round.fight === null ? 'Vault full' : 'Counter-attack'}! Beat the ${CAST[guardOf(other(round.starts))]!.name}!`, BRIGHT[round.starts]);
      void this.run(1.2, (t) => { this.storm = Math.sin(t * Math.PI); });
      await this.wait(C.newsS);
    }
    if (round.over) await this.finish(round);
    else await this.wait(C.restS);
    if (!round.over) this.playing = false;
    this.charged = [0, 0];
  }

  /** Moves both champions at once. */
  private move(how: (c: Puppet) => void): void {
    for (const side of SIDES) {
      const c = this.champion(side);
      if (c) how(c);
    }
  }

  private attack(at: Hit): Promise<void> {
    const w = CAST[this.round!.picks[at.side].id]!.weapon;
    if (w.type === 'fire') return this.breathe(at);
    if (w.type === 'beam') return this.wait(C.fireS - C.beamS - 0.1).then(() => this.laser(at, w.width));
    return this.volley(at, w.type, w.count, w.size);
  }

  /** The middle of their champion for a hit, or the empty box for a miss. */
  private aim(side: Side, { hits, to }: Round): Hit {
    const them = other(side), hit = hits[side];
    return { side, hit, to: hit ? this.target(them) : this.boxMiddle(them, to[side]) };
  }

  /** Where a side's attack comes from. */
  private muzzle(side: Side): Spot { return this.champion(side)?.muzzle ?? this.boxMiddle(side, this.row[side]); }

  /** A curve from the champion, pulled towards the portal on the way. */
  private curve(side: Side, to: Spot): (t: number) => Spot {
    const w = this.layout.width / 2, h = this.layout.height / 2, lift = this.layout.size * 0.35 * (side === 0 ? -1 : 1);
    return (t) => {
      // The head moves while it attacks, so always start from where it is now.
      const a = this.muzzle(side), u = 1 - t;
      const mid = { x: lerp((a.x + to.x) / 2, w, 0.5), y: lerp((a.y + to.y) / 2, h, 0.5) };
      if (this.layout.facing) mid.x += lift; else mid.y += lift;
      return { x: u * u * a.x + 2 * u * t * mid.x + t * t * to.x, y: u * u * a.y + 2 * u * t * mid.y + t * t * to.y };
    };
  }

  private async breathe({ side, to }: Hit): Promise<void> {
    this.sound.roar();
    const s = this.layout.size, path = this.curve(side, to), n = 14;
    const points = Array.from({ length: n }, () => new Point());
    const rope = new MeshRope({ texture: this.pictures.get('fire'), points });
    const light = new Sprite(this.shapes.glow);
    light.anchor.set(0.5);
    light.blendMode = 'add';
    light.tint = TINT[side];
    light.width = light.height = s * 2.4;
    // The rope is as thick as its picture is tall, so shrink it and stretch the points to match.
    const k = (s * 1.05) / rope.texture.height;
    rope.scale.set(k);
    this.shots.addChild(light, rope);
    await this.run(C.fireS, (t) => {
      const head = t ** 1.35, tail = Math.max(0, head - 0.62);
      points.forEach((p, i) => {
        const v = i / (n - 1), at = path(lerp(tail, head, v)), next = path(Math.min(1, lerp(tail, head, v) + 0.01));
        const a = Math.atan2(next.y - at.y, next.x - at.x), sway = Math.sin(this.time * 26 - i * 0.9) * s * 0.07 * (1 - v);
        p.set((at.x - Math.sin(a) * sway) / k, (at.y + Math.cos(a) * sway) / k);
      });
      rope.alpha = Math.min(1, t * 8);
      const at = path(head), m = this.muzzle(side);
      light.position.set(at.x, at.y);
      light.alpha = 0.8 + 0.2 * Math.sin(this.time * 50);
      for (let i = 0; i < 4; i++) {
        const v = Math.random() * head, p = path(v);
        this.particles.add({ texture: this.shapes.dot, x: p.x + wide(-1, 1) * s * 0.1, y: p.y + wide(-1, 1) * s * 0.1, vx: wide(-60, 60), vy: wide(-90, 20), life: wide(0.25, 0.6), size: s * wide(0.08, 0.26), colour: BRIGHT[side], fade: DEEP[side], alpha: 0.8, drag: 2 });
      }
      this.particles.add({ texture: this.shapes.spark, ...at, vx: wide(-260, 260), vy: wide(-260, 260), life: 0.3, size: s * 0.2, colour: PALE[side], fade: TINT[side], streak: true, drag: 2 });
      if (t < 0.7) {
        const a = path(0.04), out = Math.atan2(a.y - m.y, a.x - m.x);
        this.particles.burst(3, s * 4.5, { texture: this.shapes.dot, ...m, life: 0.4, size: s * 0.26, end: s * 0.4, colour: PALE[side], fade: TINT[side], alpha: 0.7, drag: 2.5 }, out, 0.4);
      }
    });
    rope.geometry.destroy();
    rope.destroy();
    light.destroy();
  }

  /** Arrows and bolts, one after another. The last lands as everything else does. */
  private async volley({ side, to }: Hit, type: 'arrow' | 'bolt', count: number, size: number): Promise<void> {
    const s = this.layout.size, gap = 0.12, flight = C.fireS - gap * (count - 1), path = this.curve(side, to), texture = this.pictures.get(type);
    const one = async (i: number) => {
      if (i > 0) await this.wait(i * gap);
      this.sound[type](i);
      this.particles.burst(8, s * 3, { texture: this.shapes.spark, ...this.muzzle(side), life: 0.3, size: s * 0.2, colour: PALE[side], fade: TINT[side], streak: true, drag: 3 });
      const shot = new Sprite(texture), light = new Sprite(this.shapes.glow), out = (i - (count - 1) / 2) * s * 0.3;
      shot.anchor.set(0.86, 0.5);
      shot.scale.set((s * size) / texture.width);
      light.anchor.set(0.5);
      light.blendMode = 'add';
      light.tint = TINT[side];
      light.width = light.height = s * 1.3 * size;
      this.shots.addChild(light, shot);
      // Each takes its own way, and they all end up in the same place.
      const spot = (t: number) => {
        const a = path(t), b = path(Math.min(1, t + 0.01)), c = path(Math.max(0, t - 0.01));
        const turn = Math.atan2(b.y - c.y, b.x - c.x), off = Math.sin(t * Math.PI) * out;
        return { x: a.x - Math.sin(turn) * off, y: a.y + Math.cos(turn) * off };
      };
      await this.run(flight, (t) => {
        const e = type === 'arrow' ? t ** 1.6 : t ** 1.15, at = spot(e), next = spot(Math.min(1, e + 0.02)), last = spot(Math.max(0, e - 0.02));
        shot.position.set(at.x, at.y);
        shot.rotation = Math.atan2(next.y - last.y, next.x - last.x);
        shot.alpha = Math.min(1, t * 8);
        shot.scale.set(((s * size) / texture.width) * (0.25 + 0.75 * Math.min(1, t * 3))); // grows out of the weapon
        light.position.set(at.x, at.y);
        for (let n = 0; n < 2; n++) {
          const back = Math.random() * s * size * 0.7;
          this.particles.add({ texture: this.shapes.dot, x: at.x - Math.cos(shot.rotation) * back + wide(-5, 5), y: at.y - Math.sin(shot.rotation) * back + wide(-5, 5), vx: wide(-40, 40), vy: wide(-40, 40), life: wide(0.25, 0.5), size: s * size * 0.15, colour: BRIGHT[side], fade: DEEP[side], alpha: 0.8 });
        }
      });
      shot.destroy();
      light.destroy();
      if (i < count - 1) this.particles.burst(10, s * 2.5, { texture: this.shapes.spark, ...to, life: 0.35, size: s * 0.2, colour: PALE[side], fade: TINT[side], streak: true, drag: 3 });
    };
    await Promise.all(Array.from({ length: count }, (_, i) => one(i)));
  }

  private async laser({ side, to }: Hit, thick: number): Promise<void> {
    this.sound.laser();
    this.shake = Math.max(this.shake, 4);
    const s = this.layout.size, path = this.curve(side, to), g = this.beams;
    const muzzle = new Sprite(this.shapes.glow);
    muzzle.anchor.set(0.5);
    muzzle.blendMode = 'add';
    muzzle.tint = BRIGHT[side];
    this.shots.addChild(muzzle);
    const draw = (from: number, end: number, power: number) => {
      const steps = 24, line = Array.from({ length: steps + 1 }, (_, i) => path(lerp(from, end, i / steps)));
      line[0] = from === 0 ? this.muzzle(side) : line[0]!;
      const pulse = thick * power * (1 + 0.18 * Math.sin(this.time * 90));
      g.clear();
      for (const [w, a, c] of [[0.34, 0.1, DEEP[side]], [0.2, 0.22, TINT[side]], [0.11, 0.6, BRIGHT[side]], [0.05, 1, 0xffffff]] as const) {
        g.moveTo(line[0]!.x, line[0]!.y);
        for (const p of line) g.lineTo(p.x, p.y);
        g.stroke({ width: s * w * pulse, color: c, alpha: a, cap: 'round', join: 'round' });
      }
      // Lightning wound round it.
      for (let k = 0; k < 2; k++) {
        const random = seeded(Math.floor(this.time * 24) * 2 + k + 1);
        g.moveTo(line[0]!.x, line[0]!.y);
        line.forEach((p, i) => {
          const wild = i === 0 || i === steps ? 0 : s * 0.13;
          g.lineTo(p.x + (random() - 0.5) * 2 * wild, p.y + (random() - 0.5) * 2 * wild);
        });
        g.stroke({ width: Math.max(1.5, s * 0.014), color: PALE[side], alpha: 0.85 * power, join: 'round' });
      }
      const m = this.muzzle(side);
      muzzle.position.set(m.x, m.y);
      muzzle.width = muzzle.height = s * (1.5 + 0.3 * Math.sin(this.time * 70)) * power * (0.4 + thick * 0.6);
      const p = line[Math.floor(Math.random() * line.length)]!;
      this.particles.add({ texture: this.shapes.spark, ...p, vx: wide(-220, 220), vy: wide(-220, 220), life: 0.35, size: s * 0.16, colour: PALE[side], fade: TINT[side], streak: true, drag: 3 });
    };
    await this.run(C.beamS, (t) => draw(0, t, 1));
    // It burns on for a moment after it lands.
    await this.run(0.1, () => draw(0, 1, 1.1));
    void this.run(0.22, (t) => draw(t * 0.6, 1, 1 - t)).then(() => { g.clear(); muzzle.destroy(); });
  }

  private land(side: Side, round: Round): void {
    const { to, hit } = this.aim(side, round), them = other(side), s = this.layout.size, P = this.particles, tex = this.shapes;
    const facing = this.layout.facing ? (side === 0 ? -Math.PI / 2 : Math.PI / 2) : side === 0 ? 0 : Math.PI;
    this.sound.boom(hit);
    this.lens.wave(to.x, to.y, hit ? 26 : 9, hit ? 820 : 480);
    this.shake = Math.max(this.shake, hit ? 17 : 6);
    P.add({ texture: tex.glow, ...to, life: hit ? 0.5 : 0.35, size: s * (hit ? 3.4 : 1.8), end: s, colour: BRIGHT[side] });
    if (hit) P.add({ texture: tex.glow, ...to, life: 0.18, size: s * 1.7, end: s * 0.8, colour: 0xffffff });
    P.burst(hit ? 46 : 16, s * (hit ? 6.5 : 3.5), { texture: tex.spark, ...to, life: 0.7, size: s * 0.34, end: s * 0.1, colour: PALE[side], fade: DEEP[side], streak: true, drag: 3.2, gravity: 300 });
    P.burst(hit ? 34 : 14, s * (hit ? 2.6 : 1.5), { texture: tex.dot, ...to, life: 0.9, size: s * 0.3, end: s * 0.1, colour: BRIGHT[side], fade: DEEP[side], drag: 3 });
    P.burst(hit ? 12 : 9, s * 2, { texture: tex.smoke, ...to, life: 1.3, size: s * 0.6, end: s * 1.1, colour: 0x8b93a8, alpha: 0.5, drag: 2.5, solid: true });
    P.burst(hit ? 14 : 8, s * 4, { texture: tex.rock, x: to.x, y: to.y, life: 1, size: s * 0.15, end: s * 0.08, colour: them === 0 ? 0x9fb1b6 : 0x8f8a8c, gravity: 1100, spin: 9, solid: true }, facing, 2.4);
    if (!hit) {
      this.words('Miss', to, s * 0.2, 0xcdd6f0);
      return;
    }
    const c = this.champion(them);
    if (c) c.hurt = c.flash = 1;
    const sign = new Sprite(this.pictures.get('hit'));
    sign.anchor.set(0.5);
    const up = { x: to.x, y: Math.max(this.layout.band + s * 0.45, to.y - this.tall * 0.62) };
    sign.position.set(up.x, up.y);
    this.signs.addChild(sign);
    const k = (s * 1.05) / sign.texture.width;
    void this.run(0.8, (t) => {
      sign.scale.set(k * outBack(Math.min(1, t / 0.22)));
      sign.rotation = (1 - Math.min(1, t / 0.22)) * -0.5 + Math.sin(t * 18) * 0.02;
      sign.alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
    }).then(() => sign.destroy());
    this.shown[them] = round.after[them];
    const lost = round.before[them] - round.after[them];
    void this.wait(0.12).then(() => this.words(`−${lost}`, { x: up.x, y: to.y + s * 0.1 }, s * 0.36, GOLD));
  }

  /** Big news across the middle. */
  private news(text: string, colour: number): void {
    const { width, height, size } = this.layout;
    this.words(text, { x: width / 2, y: height / 2 - size * 0.2 }, Math.min(size * 0.42, width / (text.length * 0.62)), colour, C.newsS);
  }

  /** Knocked out: the medieval ones turn to light, and the robots lose power and go dark. */
  private fall(side: Side, id: number): void {
    const c = this.puppets[id]!, s = this.layout.size, m = c.middle, robot = side === 1;
    this.sound.fall(robot);
    this.words(outText(id), { x: m.x, y: m.y - s * 0.25 }, s * 0.17, robot ? 0xffb457 : 0x7ff0f5, 1.5);
    void this.run(0.75, (t) => {
      c.wind = 0;
      c.hurt = robot ? t * 0.8 : 0;
      c.flash = robot ? (Math.random() < 0.25 ? 0.5 * (1 - t) : 0) : t * 1.4;
      if (robot) this.particles.add({ texture: this.shapes.smoke, x: m.x + wide(-0.3, 0.3) * s, y: m.y, vy: -s * 0.7, vx: wide(-20, 20), life: 1.1, size: s * 0.2, end: s * 0.6, colour: 0x5b6070, alpha: 0.6, solid: true });
      for (let i = 0; i < 3; i++) this.particles.add({ texture: robot ? this.shapes.spark : this.shapes.dot, x: m.x + wide(-0.45, 0.45) * s, y: m.y + wide(-0.5, 0.6) * s, vx: wide(-60, 60), vy: robot ? wide(-200, 100) : -wide(60, 260), life: wide(0.5, 1.2), size: s * (robot ? 0.14 : 0.1), colour: PALE[side], fade: TINT[side], streak: robot, gravity: robot ? 500 : -80 });
    }).then(() => { this.gone.add(id); });
  }

  private words(text: string, at: Spot, size: number, colour: number, length = 1.1): void {
    const t = new Text({ text, style: { fontFamily: FONT, fontSize: 64, fontWeight: '900', fill: colour, stroke: { color: NAVY, width: 14, join: 'round' } } });
    t.anchor.set(0.5);
    this.signs.addChild(t);
    const k = size / 64;
    void this.run(length, (v) => {
      t.scale.set(k * outBack(Math.min(1, v / 0.2)));
      t.position.set(at.x, at.y - smooth(v) * size * 1.1);
      t.alpha = v > 0.65 ? (1 - v) / 0.35 : 1;
    }).then(() => t.destroy());
  }

  /** Energy streams out of whoever was hit and into the vault. */
  private async bank(side: Side, energy: number): Promise<void> {
    const v = this.vaults[side]!, from = this.target(other(side)), s = this.layout.size, name = side === 0 ? 'teal' : 'orange';
    // The cell it is about to fill.
    const cell = v.box.toGlobal({ x: v.meter.width * (((energy - 1) * 146 + 156) / 900 - 0.5), y: 0 });
    const shard = new Sprite(this.shapes.shard);
    shard.anchor.set(0.5);
    shard.tint = BRIGHT[side];
    const halo = new Sprite(this.shapes.glow);
    halo.anchor.set(0.5);
    halo.tint = TINT[side];
    halo.blendMode = 'add';
    this.signs.addChild(halo, shard);
    const bend = 0.22 * (side === 0 ? -1 : 1);
    await this.run(C.energyS - 0.35, (t) => {
      const e = t * t * (3 - 2 * t), dx = cell.x - from.x, dy = cell.y - from.y, b = Math.sin(t * Math.PI) * bend;
      const at = { x: from.x + dx * e - dy * b, y: from.y + dy * e + dx * b };
      shard.position.set(at.x, at.y);
      halo.position.set(at.x, at.y);
      shard.rotation = Math.sin(t * 14) * 0.5;
      shard.height = s * (0.34 * (1 - t) + 0.16);
      shard.scale.x = shard.scale.y;
      halo.width = halo.height = s * 0.9;
      for (let i = 0; i < 2; i++) this.particles.add({ texture: this.shapes.dot, x: at.x + wide(-6, 6), y: at.y + wide(-6, 6), vx: wide(-30, 30), vy: wide(-30, 30), life: 0.5, size: s * 0.12, colour: PALE[side], fade: TINT[side] });
    });
    shard.destroy();
    halo.destroy();
    v.meter.texture = this.pictures.get(`energy-${name}-${energy}`);
    v.glow.alpha = 0.9;
    this.sound.energy(energy);
    this.particles.burst(22, s * 2, { texture: this.shapes.spark, ...cell, life: 0.5, size: s * 0.2, colour: PALE[side], fade: TINT[side], streak: true, drag: 3 });
    await this.run(0.35, (t) => { v.box.scale.set(1 + Math.sin(t * Math.PI) * 0.12); });
    v.box.scale.set(1);
  }

  /** The winners take the crystal and go home through the portal. */
  private async finish({ over, picks }: Round): Promise<void> {
    const cx = this.layout.width / 2, cy = this.layout.height / 2, s = this.layout.size, winner = over!.winner;
    this.sound.won();
    this.lens.wave(cx, cy, 24, 700);
    if (winner === null) {
      await this.run(1.2, (t) => { this.storm = Math.sin(t * Math.PI); });
      return;
    }
    const home = !this.gone.has(picks[winner].id);
    await this.run(C.winS, (t) => {
      const e = smooth(Math.min(1, t * 1.6));
      this.storm = 0.4 + e * 0.7;
      this.open = 1 + e * 0.9;
      this.lift = smooth(Math.min(1, t * 1.8));
      if (home) this.leaving[winner] = Math.max(0, Math.min(1, (t - 0.45) / 0.45));
      const a = Math.random() * 6.28, far = s * wide(1.2, 2.4);
      for (let i = 0; i < 3; i++) this.particles.add({ texture: this.shapes.dot, x: cx + Math.cos(a + i * 2) * far, y: cy + Math.sin(a + i * 2) * far, to: { x: cx, y: cy }, bend: 0.8, life: wide(0.5, 0.9), size: s * 0.12, colour: PALE[winner], fade: BRIGHT[winner] });
    });
    this.lens.wave(cx, cy, 30, 800);
    this.particles.burst(60, s * 5, { texture: this.shapes.spark, x: cx, y: cy, life: 0.9, size: s * 0.36, colour: PALE[winner], fade: TINT[winner], streak: true, drag: 2.5 });
  }

  /** Puts everything back for a new game. */
  reset(): void {
    this.jobs = [];
    this.particles.clear();
    this.beams.clear();
    for (const box of [this.shots, this.signs]) for (const c of box.removeChildren()) c.destroy();
    for (const c of this.puppets) c.visible = false;
    for (const side of SIDES) { this.on[side] = null; this.seen[side] = this.leaving[side] = 0; }
    this.gone.clear();
    this.round = null;
    this.locked = [false, false];
    this.open = 1;
    this.lift = this.fighting = 0;
    for (const v of this.vaults) v.box.scale.set(1);
    this.dim = this.zoom = this.storm = this.shake = this.freeze = 0;
    this.charged = [0, 0];
    this.playing = false;
  }
}
