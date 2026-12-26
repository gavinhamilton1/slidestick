import { Application, Container, Graphics, MeshRope, Point, Rectangle, Sprite, Text } from 'pixi.js';
import { CONFIG } from '../config';
import { ClashLayout } from './layout';
import { other, ROSTER, seeded, sideOf, type Pick, type Side } from './pieces';
import { SHOTS, type Shot } from './cast';
import { Lens } from './lens';
import type { Look } from './look';
import { Particles } from './particles';
import { makeShapes, type Pictures, type Shapes } from './pictures';
import type { Puppet } from './puppet';
import type { ClashSound } from './sound';
import { CRYSTAL, type ClashWorld, type Round } from './world';

const C = CONFIG.clash;
const SEATS = [0, 1] as const; // the near end of the tablet and the far one
const SIDES = [0, 1] as const;
const GOLD = 0xffd166, PINK = 0xf5306f, NAVY = 0x10123e;
const FONT = 'system-ui, sans-serif';

export type Spot = { x: number; y: number };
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
  /** Where each side's printed piece is, if it is using one. It takes the champion's place. */
  printed: readonly [Spot | null, Spot | null];
  world: ClashWorld;
  /** A side that could put the piece it has chosen on the crystal. */
  offer: Side | null;
}

/** `part` is for one of the three from the crystal. */
type Hit = { side: Side; box: number; to: Spot; hit: boolean; part: number | null };
/** A side's turn to fire. The preview runs ahead of the shot, to show where it will go. */
interface Firing { side: Side; boxes: number[]; drawn: number; fade: number; previews: ((drawn: number, fade: number) => void)[] }
/** How far the winners' celebration has got. The first two go from 0 to 1, and the last is in seconds. */
interface Party { side: Side; grown: number; moved: number; age: number }
interface Job { age: number; length: number; step: (t: number) => void; done: () => void }

/** Draws the battlefield and plays out each round on it. All sizes are CSS pixels. */
export class ClashScene {
  layout: ClashLayout;
  /** Two people with the tablet between them, so everything has to be read from both ends. */
  table = false;
  /** Called as each side's shot lands, which is when everyone sees what it did. */
  onLand: (side: Side) => void = () => {};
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
  private readonly aims = new Graphics(); // glowing lines under a shot that is still to come
  private readonly ghosts = new Container();
  private readonly marks: Sprite[]; // in the box that a champion on the crystal counts as being in
  private readonly rings = new Graphics();
  private readonly shots = new Container();
  private readonly signs = new Container();
  private puppets: Puppet[] = []; // all eight, by piece
  private readonly secrets: Text[];
  private on: [number | null, number | null] = [null, null]; // the pieces on the screen
  private readonly seen: [number, number] = [0, 0]; // how far each has appeared
  private party: Party | null = null;
  private readonly home = new Container(); // where the champions are kept, except when they celebrate
  private readonly celebration = new Container();
  private readonly shade = new Graphics();
  private readonly rays = new Graphics();
  private readonly halo: Sprite;
  private readonly prize: Sprite; // the crystal, once it has been won
  private readonly team = new Container();
  private round: Round | null = null; // being shown
  private readonly gone = new Set<number>(); // knocked out during this show
  private open = 1; // how big the portal is
  private readonly shadows: [Graphics, Graphics];
  private readonly stats: { box: Container; words: Text; bar: Graphics }[][]; // by side, then by who reads it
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
  private tense = 0; // rises to 1 when somebody is one hit from winning
  private at: [Spot, Spot] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private row: [number, number] = [1, 1]; // the box each champion stands at
  private charged: [number, number] = [0, 0];
  private calm_ = false;
  private playing = false;
  private turns = 0; // rounds shown, for who fires first
  private printed: [Spot | null, Spot | null] = [null, null];
  private firing: Firing | null = null;
  private readonly crosses: { box: number | null; age: number }[] = [{ box: null, age: 0 }, { box: null, age: 0 }]; // over the box each side can't use
  private blocked: Round['blocked'] = [null, null]; // the same during a round, until the shot at that side has landed
  private shown: [number, number] = [0, 0]; // defence, which only drops once a hit has landed

  constructor(app: Application, private readonly pictures: Pictures, private readonly sound: ClashSound, private readonly look: Look, private wanted: number) {
    this.layout = new ClashLayout(1, 1, wanted);
    const sprite = (name: string, parent: Container = this.world) => {
      const s = new Sprite(pictures.get(name));
      s.anchor.set(0.5);
      parent.addChild(s);
      return s;
    };
    const glow = (parent: Container = this.world, colour = 0xffffff) => {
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
    this.pools = SIDES.map(() => glow());
    this.bolts.blendMode = 'add';
    this.portal = sprite('portal');
    this.portal.blendMode = 'add';
    this.world.addChild(this.bolts);
    this.heart = glow(this.world, 0x9fd8ff);
    this.stand_ = sprite('crystal-stand');
    this.crystal = sprite('crystal');
    this.slabs = SIDES.map((s) => [1, 2, 3].map((n) => sprite(`slab-${look.ink(s).key}-${n}`)));
    this.shadows = SIDES.map(() => {
      const g = new Graphics().ellipse(0, 0, 100, 26).fill({ color: 0x05070d, alpha: 0.4 });
      this.world.addChild(g);
      return g;
    }) as [Graphics, Graphics];
    this.aims.blendMode = 'add';
    this.world.addChild(this.aims, this.ghosts, this.particles.solid);
    this.marks = SIDES.map(() => { const m = sprite('hit'); m.visible = false; return m; });
    this.world.addChild(this.home);
    this.rings.blendMode = 'normal';
    this.rays.blendMode = 'add';
    this.celebration.visible = false;
    this.celebration.addChild(this.shade, this.rays);
    this.halo = glow(this.celebration);
    this.prize = sprite('crystal-only', this.celebration);
    this.celebration.addChild(this.team);
    this.world.addChild(this.rings, this.shots);
    this.secrets = SIDES.map((s) => {
      const t = new Text({ text: '?', style: { fontFamily: FONT, fontSize: 96, fontWeight: '900', fill: look.ink(s).pale, stroke: { color: NAVY, width: 16, join: 'round' } } });
      t.anchor.set(0.5);
      this.world.addChild(t);
      return t;
    });
    // One to read from each end, though the far one only shows when somebody is there.
    this.stats = SIDES.map((s) => SEATS.map(() => {
      const box = new Container(), bar = new Graphics();
      const words = new Text({ text: '', style: { fontFamily: FONT, fontSize: 30, fontWeight: '800', fill: look.ink(s).pale, stroke: { color: NAVY, width: 8, join: 'round' } } });
      words.anchor.set(0.5, 1);
      box.addChild(bar, words);
      this.world.addChild(box);
      return { box, words, bar };
    }));
    this.world.addChild(this.celebration, this.particles.bright, this.signs);
    this.vaults = SIDES.map((s) => {
      const box = new Container();
      this.view.addChild(box);
      const light = glow(box);
      const meter = sprite(`energy-${look.ink(s).key}-0`, box), icon = new Sprite();
      icon.anchor.set(0.5);
      box.addChild(icon);
      return { box, meter, icon, glow: light };
    });
  }

  /** Brings on the figures that have been chosen, in their colours. Their pictures have to be loaded first. */
  dress(): void {
    const { look } = this;
    for (const side of SIDES) {
      const { key, tint, pale } = look.ink(side), v = this.vaults[side]!;
      this.pools[side]!.tint = v.glow.tint = tint;
      this.slabs[side]!.forEach((slab, i) => { slab.texture = this.pictures.get(`slab-${key}-${i + 1}`); });
      this.secrets[side]!.style.fill = pale;
      for (const { words } of this.stats[side]!) { words.style.fill = pale; words.text = ''; } // so that the bar is drawn again
      v.icon.texture = look.texture(look.vault(side), side);
      this.meter(side, 0);
    }
    this.on = [null, null];
    for (const c of this.puppets) c.destroy();
    this.puppets = ROSTER.map(({ side }, id) => {
      const { make, art } = look.champion(id);
      return Object.assign(make(look.texture(art, side), this.shapes), { visible: false });
    });
    this.home.addChild(...this.puppets);
    this.resize(this.layout.width, this.layout.height);
  }

  private meter(side: Side, energy: number): void {
    this.vaults[side]!.meter.texture = this.pictures.get(`energy-${this.look.ink(side).key}-${energy}`);
  }

  /** Whether reduced motion is on. */
  get still(): boolean { return this.calm_; }

  set calm(value: boolean) {
    this.calm_ = value;
    this.lens.calm = value;
  }

  /** From 0 to 1, for screens that can't keep up. */
  set detail(value: number) { this.particles.amount = value; }

  resize(w: number, h: number): void {
    const l = this.layout = new ClashLayout(w, h, this.wanted, this.table ? 'always' : true), cx = w / 2, cy = h / 2;
    this.view.filterArea = new Rectangle(0, 0, w, h);
    this.lens.place(w, h, l.facing);
    this.world.pivot.set(cx, cy);
    this.world.position.set(cx, cy);
    // The board fills the screen, turned so that whoever is on the left is at the bottom when they face
    // each other, and flipped if that suits their figures better.
    const g = this.ground, tw = g.texture.width, th = g.texture.height;
    const [long, short] = l.facing ? [h, w] : [w, h];
    g.scale.set(Math.max(long / tw, short / th) * 1.04); // a little over, so a shake never shows the edge
    if (this.look.figures(0).from === 'factory' && this.look.figures(1).from === 'castle') g.scale.x *= -1;
    g.rotation = l.facing ? -Math.PI / 2 : 0;
    g.position.set(cx, cy);
    const s = l.size, heart = Math.min(s * 1.25, (l.facing ? h : w) * (l.facing ? 0.19 : 0.24), (l.facing ? l.field().h : l.field().w) * 0.78);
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
        slab.rotation = this.table && side === 1 ? Math.PI : 0; // its number faces its player
        slab.scale.set((s * 1.24) / slab.texture.width); // the picture has a glow round it
      });
      const v = this.vaults[side]!, near = side === 0, long = Math.min((l.facing ? h : w) * 0.36, l.band * 4.6), high = l.band * 0.86;
      v.meter.scale.set(Math.min(long / v.meter.texture.width, high / v.meter.texture.height));
      v.icon.scale.set((l.band * 1.15) / v.icon.texture.height);
      v.icon.x = -v.meter.width / 2 - v.icon.width * 0.42;
      v.glow.width = v.meter.width * 1.5;
      v.glow.height = l.band * 3;
      v.glow.alpha = 0;
      if (l.facing) {
        v.box.rotation = -Math.PI / 2;
        v.box.position.set(near ? w - l.band * 0.55 : l.band * 0.55, near ? h * 0.74 : h * 0.24);
      } else {
        v.box.rotation = 0;
        v.box.position.set(near ? w * 0.27 : w * 0.76, l.band * 0.6);
      }
      this.at[side] = this.stand(side, this.row[side]);
    }
  }

  boxMiddle(side: Side, i: number): Spot {
    if (i === CRYSTAL) return { x: this.layout.width / 2, y: this.layout.height / 2 };
    const b = this.layout.box(side, i);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  }

  boxAt(x: number, y: number): { side: Side; box: number } | null {
    const at = this.layout.anyBoxAt(x, y);
    return at && { side: at.side, box: at.box };
  }

  /** On the crystal, which is as big as a box or not far off. The boxes come first where they are close to it. */
  onCrystal(x: number, y: number): boolean {
    return !this.boxAt(x, y) && Math.hypot(x - this.layout.width / 2, y - this.layout.height / 2) < this.layout.size * 0.55;
  }

  /** Whose half of the board this is. */
  nearer(x: number, y: number): Side {
    return (this.layout.facing ? y > this.layout.height / 2 : x < this.layout.width / 2) ? 0 : 1;
  }

  /** The way to the other side: 1 is right or up. */
  private way(side: Side): 1 | -1 { return side === 0 ? 1 : -1; }

  /** Where the champion's feet go, near the bottom of its box. */
  private stand(side: Side, box: number): Spot {
    const m = this.boxMiddle(side, box);
    return { x: m.x, y: m.y + this.layout.size * (this.layout.facing ? 0.35 : 0.3) };
  }

  /** Boxes along the top have no room over them. */
  private get tall(): number { return this.layout.size * (this.layout.facing ? 0.95 : 1.12); }

  /** Beside a side's box, towards the middle, where a printed piece and a hand don't cover it. */
  private beside(side: Side, far: number): Spot {
    const m = this.boxMiddle(side, this.row[side]), s = this.layout.size;
    // The boxes are close to the crystal, so go along the rift from there.
    if (this.row[side] === CRYSTAL) return this.layout.facing ? { x: m.x + this.way(side) * s * (0.5 + far), y: m.y } : { x: m.x, y: m.y + s * (0.5 + far) };
    return this.layout.facing ? { x: m.x, y: m.y - this.way(side) * s * (0.5 + far) } : { x: m.x + this.way(side) * s * (0.5 + far), y: m.y };
  }

  private champion(side: Side): Puppet | null {
    const id = this.on[side];
    return id === null ? null : this.puppets[id]!;
  }

  /** The middle of a side's printed piece or champion, or its box if there is nobody to see. */
  private target(side: Side): Spot {
    return this.printed[side] ?? this.champion(side)?.middle ?? this.boxMiddle(side, this.row[side]);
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
    this.printed = [...view.printed];
    this.charging(d, view);
    this.aiming(d);
    for (const side of SIDES) this.marking(side, d, view);
    this.particles.update(d);
    this.tense += (Number(view.world.state.energy.some((n) => n >= C.vault - 1)) - this.tense) * Math.min(1, d * 2);
    this.rift(d);
    for (const side of SIDES) { if (this.party?.side !== side) this.pose(side, d, view); this.cross(side, d, view); }
    this.celebrate(d);
    this.lens.rift = 0.7 + this.wild * 2.2;
    this.lens.update(d);
    this.camera(dt);
  }

  private get wild(): number { return Math.max(this.storm, this.tense * 0.3); }

  private camera(dt: number): void {
    this.shake *= Math.exp(-6.5 * dt);
    const k = this.calm_ ? 0 : this.shake;
    const cx = this.layout.width / 2, cy = this.layout.height / 2;
    this.world.position.set(cx + wide(-k, k), cy + wide(-k, k));
    this.world.rotation = wide(-k, k) * 0.0006;
    this.world.scale.set(1 + (this.calm_ ? 0 : this.zoom));
    const g = Math.round(255 * (1 - Math.max(this.dim, this.tense * 0.45) * 0.5));
    this.ground.tint = (g << 16) | (g << 8) | Math.round(255 * (1 - Math.max(this.dim, this.tense * 0.45) * 0.34));
  }

  private charging(dt: number, view: View): void {
    const s = this.layout.size, g = this.rings.clear();
    if (view.offer !== null && !this.playing) {
      // The crystal is there for the taking.
      const beat = 0.5 + 0.5 * Math.sin(this.time * 4), r = s * (0.56 + (this.calm_ ? 0 : beat * 0.05)), { x, y } = this.boxMiddle(0, CRYSTAL);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + (this.calm_ ? 0 : this.time * 0.5);
        for (const [width, color] of [[0.075, NAVY], [0.045, this.look.ink(view.offer).bright]] as const) g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r).arc(x, y, r, a, a + 0.3).stroke({ width: s * width, color, cap: 'round', alpha: 0.6 + beat * 0.4 });
      }
    }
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
        const lit = box === i || this.markOf(side, view) === i || (this.playing && (this.row[side] === i || (this.firing?.side === other(side) && this.firing.boxes.includes(i))));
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
        .stroke({ width: w, color: full ? GOLD : this.look.ink(side).bright, cap: 'round' });
      g.moveTo(m.x + Math.cos(from) * r, m.y + Math.sin(from) * r).arc(m.x, m.y, r, from, to)
        .stroke({ width: w * 0.3, color: 0xffffff, alpha: 0.7, cap: 'round' });
      const tip = { x: m.x + Math.cos(to) * r, y: m.y + Math.sin(to) * r };
      const rate = dt * (40 + v * 110);
      for (let n = rate; n > Math.random(); n--) {
        const a = Math.random() * 6.28, far = s * wide(0.9, 1.5);
        this.particles.add({ texture: this.shapes.dot, x: m.x + Math.cos(a) * far, y: m.y + Math.sin(a) * far, to: m, bend: 0.5, life: wide(0.3, 0.55), size: s * 0.09, end: s * 0.02, colour: this.look.ink(side).bright, fade: this.look.ink(side).pale });
      }
      this.particles.add({ texture: this.shapes.dot, ...tip, vx: wide(-70, 70), vy: wide(-70, 70), life: 0.3, size: w * 2, colour: 0xffffff, fade: this.look.ink(side).bright });
    }
  }

  /** Where the next shot will go, and a border round the box it is aimed at. */
  private aiming(dt: number): void {
    const f = this.firing;
    this.aims.clear();
    if (!f) return;
    f.fade = Math.max(0, f.fade - dt * 3);
    for (const preview of f.previews) preview(f.drawn, f.fade);
    if (f.drawn < 1) return;
    const s = this.layout.size, { tint } = this.look.ink(f.side);
    const w = s * 1.1 * (1 + 0.03 * Math.sin(this.time * 14));
    for (const box of f.boxes) for (const [width, color] of [[0.12, NAVY], [0.07, tint], [0.03, 0xffffff]] as const) {
      const to = this.boxMiddle(other(f.side), box);
      this.rings.roundRect(to.x - w / 2, to.y - w / 2, w, w, s * 0.14).stroke({ width: s * width, color, alpha: Math.min(1, f.fade * 2) });
    }
  }

  /** The box that a side's champion counts as being in while it is on the crystal, once everybody can know about it. */
  private markOf(side: Side, view: View): number | null {
    if (this.playing) return this.round && !this.gone.has(this.round.picks[side].id) ? this.round.marks[side] : null;
    return view.who[side]?.box === CRYSTAL && !view.hidden[side] ? view.world.state.marks[side] : null;
  }

  /** A ghost of the champion in its marked box, with lights running between the two, so that everyone can see where a shot has to go. */
  private marking(side: Side, dt: number, view: View): void {
    const box = this.markOf(side, view), ghost = this.marks[side]!;
    if (box === null || this.party) { ghost.visible = false; ghost.alpha = 0; return; }
    const id = this.playing ? this.round!.picks[side].id : view.who[side]!.id, who = this.look.champion(id);
    const s = this.layout.size, m = this.boxMiddle(side, box), { bright, pale } = this.look.ink(side), wave = this.calm_ ? 0 : Math.sin(this.time * 4);
    ghost.texture = this.look.texture(who.art, side);
    const k = Math.min((s * 0.84) / ghost.texture.height, (s * 0.9) / ghost.texture.width);
    ghost.visible = true;
    ghost.alpha = Math.min(1, ghost.alpha + dt * 4);
    ghost.scale.set(k * who.face * this.way(side), k);
    ghost.position.set(m.x, m.y + wave * s * 0.012);
    ghost.tint = pale;
    const seen = ghost.alpha, w = s * (1.02 + wave * 0.015), dash = s * 0.2, g = this.rings, c = this.gem;
    // Four corners round the box, like a target that is waiting for a shot.
    for (const [width, color] of [[0.13, NAVY], [0.075, GOLD]] as const) {
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const cx = m.x + (x * w) / 2, cy = m.y + (y * w) / 2;
        g.moveTo(cx - x * dash, cy).lineTo(cx, cy).lineTo(cx, cy - y * dash).stroke({ width: s * width, color, alpha: seen, cap: 'round', join: 'round' });
      }
    }
    const far = Math.hypot(c.x - m.x, c.y - m.y), from = (s * 0.66) / far, to = 1 - Math.min(0.4, (s * 0.7) / far), n = Math.max(2, Math.round(((to - from) * far) / (s * 0.24)));
    for (let i = 0; i < n; i++) {
      const v = from + ((i + (this.calm_ ? 0.5 : (this.time * 1.2) % 1)) / n) * (to - from), x = lerp(m.x, c.x, v), y = lerp(m.y, c.y, v);
      g.circle(x, y, s * 0.045).fill({ color: NAVY, alpha: 0.8 * seen }).circle(x, y, s * 0.028).fill({ color: bright, alpha: seen });
    }
  }

  /** A thinner version of the champion's own attack, running along the way it will go. */
  private preview({ side, to }: Hit): Firing['previews'][number] {
    const w = this.look.champion(this.round!.picks[side].id).weapon, path = this.path(side, to), { bright, tint, deep, pale } = this.look.ink(side);
    const line = (end: number, from = 0) => Array.from({ length: 41 }, (_, i) => path(lerp(from, end, i / 40)));
    const stroke = (points: Spot[], width: number, color: number, alpha: number) => {
      this.aims.moveTo(points[0]!.x, points[0]!.y);
      for (const p of points) this.aims.lineTo(p.x, p.y);
      this.aims.stroke({ width: width * this.layout.size, color, alpha, cap: 'round', join: 'round' });
    };
    if (w.type === 'fire') {
      // A narrow tongue of the same fire.
      const n = 30, points = Array.from({ length: n }, () => new Point()), rope = new MeshRope({ texture: this.look.texture('fire', side), points });
      this.ghosts.addChild(rope);
      return (drawn, fade) => {
        const s = this.layout.size, k = (s * 0.42) / rope.texture.height;
        rope.scale.set(k);
        rope.alpha = fade * 0.9;
        stroke(line(drawn), 0.3, tint, 0.14 * fade);
        points.forEach((p, i) => {
          const v = i / (n - 1), a = path(v * drawn), b = path(Math.min(1, v * drawn + 0.01)), turn = Math.atan2(b.y - a.y, b.x - a.x);
          const sway = Math.sin(this.time * 22 - i * 1.1) * s * 0.035;
          p.set((a.x - Math.sin(turn) * sway) / k, (a.y + Math.cos(turn) * sway) / k);
        });
        for (let i = 0; i < 2; i++) {
          const v = Math.random() * drawn, a = path(v), b = path(Math.min(1, v + 0.12));
          this.particles.add({ texture: this.shapes.dot, x: a.x, y: a.y, vx: (b.x - a.x) * 3, vy: (b.y - a.y) * 3, life: 0.35, size: s * wide(0.05, 0.13), colour: bright, fade: deep, alpha: 0.8 * fade });
        }
      };
    }
    if (w.type === 'beam') {
      // The laser warming up, with pulses running along it.
      return (drawn, fade) => {
        const flicker = 0.8 + 0.2 * Math.sin(this.time * 60), points = line(drawn);
        for (const [width, colour, alpha] of [[0.2, tint, 0.16], [0.08, bright, 0.4], [0.025, 0xffffff, 0.9]] as const) stroke(points, width * (0.6 + w.width * 0.4), colour, alpha * fade * flicker);
        for (let v = (this.time * 1.5) % 0.16; v < drawn; v += 0.16) stroke(line(Math.min(drawn, v + 0.05), v), 0.075, pale, 0.9 * fade);
      };
    }
    // Small arrows, bolts or whatever it fires, one behind another.
    const texture = this.look.texture(w.type, side), { grip, spin } = SHOTS[w.type], size = Math.min(0.85, w.size), ghosts = Array.from({ length: 7 }, () => new Sprite(texture));
    for (const g of ghosts) { g.anchor.set(grip, 0.5); this.ghosts.addChild(g); }
    return (drawn, fade) => {
      stroke(line(drawn), 0.22, tint, 0.16 * fade);
      ghosts.forEach((g, i) => {
        const v = (i / ghosts.length + this.time * 0.75) % 1, a = path(v), b = path(Math.min(1, v + 0.02)), c = path(Math.max(0, v - 0.02));
        g.visible = v < drawn;
        g.position.set(a.x, a.y);
        g.rotation = Math.atan2(b.y - c.y, b.x - c.x) + v * spin * Math.PI * 2;
        g.scale.set((this.layout.size * size) / texture.width);
        g.alpha = fade * Math.min(1, v * 8);
      });
    };
  }

  /** Which champion should be on the screen. */
  private wantedOn(side: Side, view: View): number | null {
    if (this.printed[side]) return null; // it is already there, on the glass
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
            this.particles.add({ texture: this.shapes.spark, x: to.x + wide(-0.4, 0.4) * this.tall, y: to.y + wide(-0.1, 0.1) * this.tall, vy: -wide(1, 4) * s, life: wide(0.3, 0.6), size: s * 0.24, colour: this.look.ink(side).pale, fade: this.look.ink(side).tint, streak: true, drag: 2 });
          }
        }
      }
    } else if (want !== null) this.seen[side] = Math.min(1, this.seen[side] + dt * 5);
    const c = this.champion(side), seen = this.seen[side], shadow = this.shadows[side];
    const v = this.vaults[side]!;
    if (!this.playing) this.meter(side, view.world.state.energy[side]);
    v.glow.alpha = Math.max(view.world.state.energy[side] >= C.vault - 1 ? 0.35 + 0.2 * Math.sin(this.time * 5) : 0, v.glow.alpha - dt * 0.9);
    shadow.visible = c !== null;
    this.plate(side, view);
    if (!c) return;
    const id = this.on[side]!, tall = this.tall * this.look.champion(id).size, move = 1 - Math.exp(-14 * dt);
    at.x = lerp(at.x, to.x, move);
    at.y = lerp(at.y, to.y, move);
    const k = tall / c.high, pop = this.on[side] === want ? outBack(seen) : seen;
    c.position.set(at.x, at.y);
    c.rotation = 0;
    c.scale.set(k * (0.55 + 0.45 * pop) * this.look.champion(id).face * this.way(side), k * (0.4 + 0.6 * pop));
    c.alpha = Math.min(1, seen * 1.6);
    c.power = this.playing ? c.power * Math.exp(-4 * dt) : this.charged[side];
    c.update(dt);
    shadow.position.set(at.x, at.y);
    shadow.scale.set(this.tall / 210);
    shadow.alpha = seen;
  }

  /** The attack and defence of whoever is playing: under the champion, or beside a printed piece. */
  private plate(side: Side, view: View): void {
    for (const seat of SEATS) this.numbers(side, seat, view);
  }

  private numbers(side: Side, seat: Side, view: View): void {
    const { box, words, bar } = this.stats[side]![seat]!, on = this.printed[side], s = this.layout.size;
    const id = on ? (this.playing ? this.round?.picks[side].id : view.who[side]?.id) ?? null : this.on[side];
    box.visible = id !== null && (seat === 0 || this.table);
    if (id === null || !box.visible) return;
    const piece = view.world.state.pieces[id]!;
    if (on) this.shown[side] = this.playing ? this.shown[side] : piece.defence;
    const defence = this.shown[side], text = `Attack ${view.world.power(id, this.row[side], this.playing ? this.round?.picks[other(side)].box : undefined)}   Defence ${defence}`, scale = Math.max(0.42, Math.min(0.7, s / 310));
    if (words.text !== text) {
      words.text = text;
      const share = defence / piece.max;
      bar.clear().roundRect(-105, 4, 210, 16, 8).fill(NAVY).roundRect(-101, 8, 202, 8, 4).fill(0x26324f);
      if (share > 0) bar.roundRect(-101, 8, 202 * share, 8, 4).fill(share > 0.5 ? this.look.ink(side).bright : PINK);
    }
    box.scale.set(scale);
    box.alpha = on ? 1 : this.seen[side];
    const m = this.boxMiddle(side, this.row[side]);
    box.rotation = seat * Math.PI;
    // The two are the same way round the box for each reader, or one behind the other beside a printed piece.
    if (!on) box.position.set(m.x, m.y + s * (seat === 0 ? 0.44 : -0.44));
    else if (this.row[side] === CRYSTAL) {
      // Each reads it on their own right, along the rift.
      const at = this.beside(0, 0.2), far = this.layout.facing ? at.x - m.x + 100 * scale : 0;
      box.position.set(m.x + far * (seat === 0 ? 1 : -1), this.layout.facing ? m.y : at.y);
    } else if (this.table) box.position.set(m.x, this.beside(side, side === seat ? 0.17 : 0.4).y);
    else if (this.layout.facing) box.position.set(m.x, this.beside(side, 0.17).y);
    // Out of the way of its shot, which can only go down from the top box.
    else box.position.set(this.beside(side, 0.2).x + this.way(side) * 150 * scale, m.y + s * (this.row[side] === 0 ? -0.3 : 0.45));
  }

  /** A cross in the other side's colour over the box that this side can't use. */
  private cross(side: Side, dt: number, view: View): void {
    const c = this.crosses[side]!, { blocked, over } = view.world.state, box = this.playing ? this.blocked[side] : over ? null : blocked[side];
    if (box !== c.box) {
      Object.assign(c, { box, age: 0 });
      if (box !== null) this.sound.scouted();
    }
    if (box === null) return;
    c.age += dt;
    const s = this.layout.size, m = this.boxMiddle(side, box), pop = Math.min(1, c.age * 5);
    const r = s * 0.34 * (1 + 0.6 * (1 - pop)), { bright } = this.look.ink(other(side));
    this.rings.roundRect(m.x - s / 2, m.y - s / 2, s, s, s * 0.12).fill({ color: NAVY, alpha: 0.55 * pop });
    for (const [width, color] of [[0.2, NAVY], [0.11, bright]] as const) {
      this.rings.moveTo(m.x - r, m.y - r).lineTo(m.x + r, m.y + r).moveTo(m.x + r, m.y - r).lineTo(m.x - r, m.y + r)
        .stroke({ width: s * width, color, alpha: pop, cap: 'round' });
    }
  }

  /** Lightning down the split, and the portal turning behind the crystal. */
  private rift(dt: number): void {
    const { width: w, height: h, facing, size } = this.layout, cx = w / 2, cy = h / 2, wild = this.wild;
    this.portal.rotation += dt * (0.5 + wild * 5);
    this.portal.width = this.portal.height = this.portalSize * this.open;
    this.portal.alpha = 0.34 + 0.08 * Math.sin(this.time * 2) + wild * 0.22;
    this.heart.alpha = 0.3 + 0.1 * Math.sin(this.time * 3.1) + wild * 0.2;
    this.crystal.position.set(cx, cy + Math.sin(this.time * 1.6) * size * 0.02);
    this.crystal.height = this.heartSize;
    this.crystal.scale.x = this.crystal.scale.y;
    this.crystal.visible = !this.party; // the winners have it
    this.stand_.visible = !!this.party;
    this.stand_.position.set(cx, cy);
    this.stand_.height = this.heartSize;
    this.stand_.scale.x = this.stand_.scale.y;
    if (Math.random() < dt * (9 + wild * 60)) {
      const along = Math.random(), off = wide(-14, 14);
      this.particles.add({ texture: this.shapes.dot, x: facing ? along * w : cx + off, y: facing ? cy + off : along * h, vx: wide(-40, 40), vy: wide(-60, 10), life: wide(0.6, 1.4), size: size * wide(0.03, 0.08), colour: this.look.ink(Math.random() < 0.5 ? 0 : 1).bright });
    }
    this.boltAge += dt;
    if (this.boltAge < (this.calm_ ? 0.4 : 0.07)) return;
    this.boltAge = 0;
    const g = this.bolts.clear(), length = facing ? w : h, hole = size * 0.7;
    for (const seat of SIDES) for (let n = 0; n < 1 + Math.round(wild * 2); n++) {
      const ink = this.look.ink((seat));
      const points: Spot[] = [];
      for (let i = 0; i <= 26; i++) {
        const a = (i / 26) * length, from = (a - length / 2) / hole;
        // Splits to go round the crystal.
        const round = Math.abs(from) < 1 ? Math.sqrt(1 - from * from) * hole * 0.95 : 0;
        const off = (seat === 0 ? -1 : 1) * round + wide(-1, 1) * (7 + wild * 16);
        points.push(facing ? { x: a, y: cy - off } : { x: cx + off, y: a });
      }
      for (const [width, alpha, colour] of [[11, 0.16, ink.tint], [4, 0.5, ink.bright], [1.6, 0.95, 0xffffff]] as const) {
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
    this.blocked = [...round.blocked];
    for (const side of SIDES) this.row[side] = round.picks[side].box;
    this.sound.charge([0, 0]);
    this.sound.ready();
    const s = this.layout.size;
    for (const side of SIDES) {
      const m = this.boxMiddle(side, this.row[side]);
      this.particles.burst(26, s * 4, { texture: this.shapes.spark, ...m, life: 0.45, size: s * 0.3, end: s * 0.08, colour: this.look.ink(side).pale, fade: this.look.ink(side).tint, streak: true, drag: 3 });
      this.lens.wave(m.x, m.y, 9);
    }
    this.shown = [...round.before];
    await this.wait(C.meetS);
    // One and then the other, so that everyone can see who is firing at what. Both always get
    // their shot, and they take it in turns to go first.
    const first: Side = ((this.turns++ % 2) as Side), banks: Promise<void>[] = [];
    for (const side of [first, other(first)]) {
      await this.turn(side, round);
      if (round.gained[side]) banks.push(this.bank(side, round.filled[side]));
      await this.wait(C.nextS);
    }
    this.firing = null;
    this.clearGhosts();
    void this.run(0.9, (t) => { this.dim = 0.8 * (1 - smooth(t)); this.zoom = 0.03 * (1 - smooth(t)); this.storm = 0.4 * (1 - t); });
    const fallen = SIDES.filter((side) => round.after[side] === 0);
    for (const side of fallen) this.fall(side, round.picks[side].id);
    await Promise.all(banks);
    if (fallen.length) await this.wait(0.8);
    if (round.tied) {
      this.sound.tied();
      this.lens.wave(this.layout.width / 2, this.layout.height / 2, 22, 700);
      this.news('Both vaults are full! Next hit wins!', 0xffd166);
      void this.run(1.2, (t) => { this.storm = Math.sin(t * Math.PI); });
      await this.wait(C.newsS);
    }
    if (round.over) await this.finish(round);
    else await this.wait(C.restS);
    if (!round.over) this.playing = false;
    this.charged = [0, 0];
  }

  /** One side takes aim, fires and lands its shot. */
  private async turn(side: Side, round: Round): Promise<void> {
    const s = this.layout.size, shots = this.shotsOf(side, round), split = shots.length > 1;
    this.clearGhosts();
    const me: Firing = this.firing = { side, boxes: shots.map(({ box }) => box), drawn: 0, fade: 1, previews: shots.map((at) => this.preview(at)) };
    if (split) {
      this.sound.rise(C.aimS);
      this.news('Crystal shot!', this.look.ink(side).pale);
    }
    const move = (how: (c: Puppet) => void) => { const c = this.champion(side); if (c) how(c); };
    void this.run(C.aimS * 0.6, (t) => { me.drawn = smooth(t); });
    // Lean back and draw breath while the preview runs across.
    await this.run(C.aimS, (t) => {
      const e = smooth(t), m = this.muzzle(side), a = Math.random() * 6.28, { bright, tint } = this.look.ink(side);
      me.fade = 1;
      move((c) => { c.wind = e; c.power = 0.5 + e * 0.5; });
      this.dim = Math.max(this.dim, e * 0.8);
      this.zoom = Math.max(this.zoom, e * 0.03);
      this.storm = Math.max(this.storm, e * 0.4);
      this.particles.add({ texture: this.shapes.dot, x: m.x + Math.cos(a) * s * 0.5, y: m.y + Math.sin(a) * s * 0.5, to: m, life: 0.22, size: s * 0.12, colour: bright, fade: 0xffffff });
      this.particles.add({ texture: this.shapes.glow, ...m, life: 0.09, size: s * (0.3 + e * 0.7), end: s * 0.3, colour: tint, alpha: 0.7 });
    });
    void this.run(0.12, (t) => { move((c) => { c.wind = 1 - t; c.lunge = t; }); })
      .then(() => this.wait(0.45))
      .then(() => this.run(0.4, (t) => { move((c) => { c.lunge = 1 - smooth(t); }); }));
    // It fades as the real thing follows it.
    void this.run(C.fireS, (t) => { me.fade = 1 - t * 0.6; });
    await Promise.all(shots.map((at) => this.attack(at)));
    this.blocked[other(side)] = null;
    if (round.hits[side]) {
      this.freeze = this.calm_ ? 0 : C.freezeS;
      this.lens.split = 13;
      this.lens.colour(this.look.ink(side).bright, 0.16);
    }
    this.onLand(side);
    for (const at of this.shotsOf(side, round)) this.land(at, round);
  }

  private attack(at: Hit): Promise<void> {
    const w = this.look.champion(this.round!.picks[at.side].id).weapon;
    const thin = at.part === null ? 1 : 0.7; // a third of the way each, so there's less of it
    if (w.type === 'fire') return this.breathe(at, thin);
    if (w.type === 'beam') return this.wait(C.fireS - C.beamS - 0.1).then(() => this.laser(at, w.width * thin));
    return this.volley(at, w.type, w.count, w.size * thin);
  }

  /** Where a side's shot goes, or all three of them from the crystal: the middle of their champion for a hit, or its marked box if it is on the crystal, or an empty box. */
  private shotsOf(side: Side, { picks, hits, to, marks }: Round): Hit[] {
    const them = other(side), split = picks[side].box === CRYSTAL;
    return (split ? [0, 1, 2] : [to[side]]).map((box) => {
      const hit = hits[side] && box === to[side];
      return { side, box, hit, to: hit && marks[them] === null ? this.target(them) : this.boxMiddle(them, box), part: split ? box : null };
    });
  }

  /** Where a side's attack comes from. A shot from a printed piece comes out from under its edge. */
  private muzzle(side: Side): Spot {
    if (this.row[side] === CRYSTAL) return this.gem; // which does the firing
    const at = this.printed[side], c = this.champion(side);
    if (!at) return c?.muzzle ?? this.boxMiddle(side, this.row[side]);
    const to = this.gem, a = Math.atan2(to.y - at.y, to.x - at.x), far = this.layout.size * 0.5;
    return { x: at.x + Math.cos(a) * far, y: at.y + Math.sin(a) * far };
  }

  /** Where the middle of the crystal is, above its stand. */
  private get gem(): Spot { return { x: this.layout.width / 2, y: this.layout.height / 2 - this.heartSize * 0.12 }; }

  /** Straight into the Time Crystal, and out of it towards wherever it's going. */
  private path(side: Side, to: Spot): (t: number) => Spot {
    return (t) => {
      // The head moves while it attacks, so always start from where it is now.
      const a = this.muzzle(side), c = this.gem;
      const first = Math.hypot(c.x - a.x, c.y - a.y), second = Math.hypot(to.x - c.x, to.y - c.y), u = t * (first + second);
      return u < first ? { x: lerp(a.x, c.x, u / first), y: lerp(a.y, c.y, u / first) }
        : { x: lerp(c.x, to.x, (u - first) / (second || 1)), y: lerp(c.y, to.y, (u - first) / (second || 1)) };
    };
  }

  /** Lights up the crystal as the front of a shot goes through it. */
  private through(side: Side, to: Spot): (head: number) => void {
    const c = this.gem, a = this.muzzle(side), first = Math.hypot(c.x - a.x, c.y - a.y), half = first / (first + Math.hypot(to.x - c.x, to.y - c.y));
    let done = false;
    return (head) => {
      if (done || head < half) return;
      done = true;
      const s = this.layout.size, { bright, pale, tint } = this.look.ink(side), out = Math.atan2(to.y - c.y, to.x - c.x);
      this.lens.wave(c.x, c.y, 9, 480);
      this.particles.add({ texture: this.shapes.glow, ...c, life: 0.35, size: s * 2.4, end: s, colour: bright });
      this.particles.burst(16, s * 5, { texture: this.shapes.spark, ...c, life: 0.45, size: s * 0.28, colour: pale, fade: tint, streak: true, drag: 3 }, out, 0.9);
    };
  }

  private clearGhosts(): void {
    for (const g of this.ghosts.removeChildren()) {
      if (g instanceof MeshRope) g.geometry.destroy();
      g.destroy();
    }
  }

  private async breathe({ side, to, part }: Hit, thick: number): Promise<void> {
    if (!part) this.sound.roar(); // once is enough for all three
    const s = this.layout.size, path = this.path(side, to), cross = this.through(side, to), n = 14;
    const points = Array.from({ length: n }, () => new Point());
    const rope = new MeshRope({ texture: this.look.texture('fire', side), points });
    const light = new Sprite(this.shapes.glow);
    light.anchor.set(0.5);
    light.blendMode = 'add';
    light.tint = this.look.ink(side).tint;
    light.width = light.height = s * 2.4;
    // The rope is as thick as its picture is tall, so shrink it and stretch the points to match.
    const k = (s * 1.05 * thick) / rope.texture.height;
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
      cross(head);
      const at = path(head), m = this.muzzle(side);
      light.position.set(at.x, at.y);
      light.alpha = 0.8 + 0.2 * Math.sin(this.time * 50);
      for (let i = 0; i < 4; i++) {
        const v = Math.random() * head, p = path(v);
        this.particles.add({ texture: this.shapes.dot, x: p.x + wide(-1, 1) * s * 0.1, y: p.y + wide(-1, 1) * s * 0.1, vx: wide(-60, 60), vy: wide(-90, 20), life: wide(0.25, 0.6), size: s * wide(0.08, 0.26), colour: this.look.ink(side).bright, fade: this.look.ink(side).deep, alpha: 0.8, drag: 2 });
      }
      this.particles.add({ texture: this.shapes.spark, ...at, vx: wide(-260, 260), vy: wide(-260, 260), life: 0.3, size: s * 0.2, colour: this.look.ink(side).pale, fade: this.look.ink(side).tint, streak: true, drag: 2 });
      if (t < 0.7) {
        const a = path(0.04), out = Math.atan2(a.y - m.y, a.x - m.x);
        this.particles.burst(3, s * 4.5, { texture: this.shapes.dot, ...m, life: 0.4, size: s * 0.26, end: s * 0.4, colour: this.look.ink(side).pale, fade: this.look.ink(side).tint, alpha: 0.7, drag: 2.5 }, out, 0.4);
      }
    });
    rope.geometry.destroy();
    rope.destroy();
    light.destroy();
  }

  /** Arrows, bolts and everything else that flies, one after another. The last lands as everything else does. */
  private async volley({ side, to, part }: Hit, type: Shot, count: number, size: number): Promise<void> {
    const s = this.layout.size, gap = 0.12, flight = C.fireS - gap * (count - 1), path = this.path(side, to), cross = this.through(side, to), texture = this.look.texture(type, side), { grip, spin, ease } = SHOTS[type], hold = (s * size) / texture.width;
    const one = async (i: number) => {
      if (i > 0) await this.wait(i * gap);
      if (!part) this.sound.shot(type, i);
      this.particles.burst(8, s * 3, { texture: this.shapes.spark, ...this.muzzle(side), life: 0.3, size: s * 0.2, colour: this.look.ink(side).pale, fade: this.look.ink(side).tint, streak: true, drag: 3 });
      const shot = new Sprite(texture), light = new Sprite(this.shapes.glow), out = (i - (count - 1) / 2) * s * 0.3;
      shot.anchor.set(grip, 0.5);
      light.anchor.set(0.5);
      light.blendMode = 'add';
      light.tint = this.look.ink(side).tint;
      light.width = light.height = s * (spin ? 2 : 1.3) * size;
      this.shots.addChild(light, shot);
      // Each takes its own way, and they all end up in the same place.
      const spot = (t: number) => {
        const a = path(t), b = path(Math.min(1, t + 0.01)), c = path(Math.max(0, t - 0.01));
        const turn = Math.atan2(b.y - c.y, b.x - c.x), off = Math.sin(t * Math.PI) * out;
        return { x: a.x - Math.sin(turn) * off, y: a.y + Math.cos(turn) * off };
      };
      await this.run(flight, (t) => {
        const e = t ** ease, at = spot(e), next = spot(Math.min(1, e + 0.02)), last = spot(Math.max(0, e - 0.02));
        cross(e);
        shot.position.set(at.x, at.y);
        const way = Math.atan2(next.y - last.y, next.x - last.x);
        shot.rotation = way + spin * t * Math.PI * 2;
        shot.alpha = Math.min(1, t * 8);
        shot.scale.set(hold * (0.25 + 0.75 * Math.min(1, t * 3))); // grows out of the weapon
        light.position.set(at.x, at.y);
        for (let n = 0; n < 2; n++) {
          const back = Math.random() * s * size * 0.7;
          this.particles.add({ texture: this.shapes.dot, x: at.x - Math.cos(way) * back + wide(-5, 5), y: at.y - Math.sin(way) * back + wide(-5, 5), vx: wide(-40, 40), vy: wide(-40, 40), life: wide(0.25, 0.5), size: s * size * 0.15, colour: this.look.ink(side).bright, fade: this.look.ink(side).deep, alpha: 0.8 });
        }
      });
      shot.destroy();
      light.destroy();
      if (i < count - 1) this.particles.burst(10, s * 2.5, { texture: this.shapes.spark, ...to, life: 0.35, size: s * 0.2, colour: this.look.ink(side).pale, fade: this.look.ink(side).tint, streak: true, drag: 3 });
    };
    await Promise.all(Array.from({ length: count }, (_, i) => one(i)));
  }

  private async laser({ side, to, part }: Hit, thick: number): Promise<void> {
    if (!part) this.sound.laser();
    this.shake = Math.max(this.shake, 4);
    const s = this.layout.size, path = this.path(side, to), cross = this.through(side, to), g = new Graphics();
    g.blendMode = 'add';
    const muzzle = new Sprite(this.shapes.glow);
    muzzle.anchor.set(0.5);
    muzzle.blendMode = 'add';
    muzzle.tint = this.look.ink(side).bright;
    this.shots.addChild(muzzle, g);
    const draw = (from: number, end: number, power: number) => {
      const steps = 24, line = Array.from({ length: steps + 1 }, (_, i) => path(lerp(from, end, i / steps)));
      line[0] = from === 0 ? this.muzzle(side) : line[0]!;
      const pulse = thick * power * (1 + 0.18 * Math.sin(this.time * 90));
      g.clear();
      for (const [w, a, c] of [[0.34, 0.1, this.look.ink(side).deep], [0.2, 0.22, this.look.ink(side).tint], [0.11, 0.6, this.look.ink(side).bright], [0.05, 1, 0xffffff]] as const) {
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
        g.stroke({ width: Math.max(1.5, s * 0.014), color: this.look.ink(side).pale, alpha: 0.85 * power, join: 'round' });
      }
      const m = this.muzzle(side);
      muzzle.position.set(m.x, m.y);
      muzzle.width = muzzle.height = s * (1.5 + 0.3 * Math.sin(this.time * 70)) * power * (0.4 + thick * 0.6);
      const p = line[Math.floor(Math.random() * line.length)]!;
      this.particles.add({ texture: this.shapes.spark, ...p, vx: wide(-220, 220), vy: wide(-220, 220), life: 0.35, size: s * 0.16, colour: this.look.ink(side).pale, fade: this.look.ink(side).tint, streak: true, drag: 3 });
    };
    await this.run(C.beamS, (t) => { cross(t); draw(0, t, 1); });
    // It burns on for a moment after it lands.
    await this.run(0.1, () => draw(0, 1, 1.1));
    void this.run(0.22, (t) => draw(t * 0.6, 1, 1 - t)).then(() => { g.destroy(); muzzle.destroy(); });
  }

  private land({ side, to, hit, part }: Hit, round: Round): void {
    const them = other(side), s = this.layout.size, P = this.particles, tex = this.shapes;
    const near = this.way(side) === 1, facing = this.layout.facing ? (near ? -Math.PI / 2 : Math.PI / 2) : near ? 0 : Math.PI;
    if (hit || part === null) this.sound.boom(hit); // one of the three always hits
    this.lens.wave(to.x, to.y, hit ? 26 : 9, hit ? 820 : 480);
    this.shake = Math.max(this.shake, hit ? 17 : 6);
    P.add({ texture: tex.glow, ...to, life: hit ? 0.5 : 0.35, size: s * (hit ? 3.4 : 1.8), end: s, colour: this.look.ink(side).bright });
    if (hit) P.add({ texture: tex.glow, ...to, life: 0.18, size: s * 1.7, end: s * 0.8, colour: 0xffffff });
    P.burst(hit ? 46 : 16, s * (hit ? 6.5 : 3.5), { texture: tex.spark, ...to, life: 0.7, size: s * 0.34, end: s * 0.1, colour: this.look.ink(side).pale, fade: this.look.ink(side).deep, streak: true, drag: 3.2, gravity: 300 });
    P.burst(hit ? 34 : 14, s * (hit ? 2.6 : 1.5), { texture: tex.dot, ...to, life: 0.9, size: s * 0.3, end: s * 0.1, colour: this.look.ink(side).bright, fade: this.look.ink(side).deep, drag: 3 });
    P.burst(hit ? 12 : 9, s * 2, { texture: tex.smoke, ...to, life: 1.3, size: s * 0.6, end: s * 1.1, colour: 0x8b93a8, alpha: 0.5, drag: 2.5, solid: true });
    P.burst(hit ? 14 : 8, s * 4, { texture: tex.rock, x: to.x, y: to.y, life: 1, size: s * 0.15, end: s * 0.08, colour: this.look.figures(them).from === 'castle' ? 0x9fb1b6 : 0x8f8a8c, gravity: 1100, spin: 9, solid: true }, facing, 2.4);
    if (!hit) {
      if (part === null) this.words('Miss', to, s * 0.2, 0xcdd6f0);
      return;
    }
    const c = this.champion(them);
    if (c) c.hurt = c.flash = 1;
    const sign = new Sprite(this.pictures.get('hit'));
    sign.anchor.set(0.5);
    const turned = this.turned(side) ? Math.PI : 0; // to whoever fired
    // Over the champion's head, or beside a printed piece or a box along the top.
    const marked = round.marks[them] !== null, on = !marked && (this.printed[them] !== null || to.y < s), up = marked ? to : on ? this.beside(them, 0.62) : { x: to.x, y: Math.max(s * 0.4, to.y - this.tall * 0.55) };
    sign.position.set(up.x, up.y);
    this.signs.addChild(sign);
    const k = (s * 1.05) / sign.texture.width;
    void this.run(0.8, (t) => {
      sign.scale.set(k * outBack(Math.min(1, t / 0.22)));
      sign.rotation = turned + (1 - Math.min(1, t / 0.22)) * -0.5 + Math.sin(t * 18) * 0.02;
      sign.alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
    }).then(() => sign.destroy());
    this.shown[them] = round.after[them];
    const lost = round.before[them] - round.after[them];
    if (marked) {
      // It hits the marker, and the champion on the crystal feels it.
      const at = this.target(them), { bright, pale } = this.look.ink(side);
      P.add({ texture: tex.glow, ...at, life: 0.5, size: s * 2.2, end: s, colour: bright });
      P.burst(26, s * 5, { texture: tex.spark, ...at, life: 0.6, size: s * 0.3, end: s * 0.1, colour: pale, fade: bright, streak: true, drag: 3.2 });
      const over = this.printed[them] ? this.beside(them, 0.62) : { x: at.x, y: at.y - (this.table ? 0 : s * 0.1) };
      void this.wait(0.12).then(() => this.words(`−${lost}`, over, s * 0.36, GOLD, 1.1, s * 0.62));
      return;
    }
    void this.wait(0.12).then(() => this.words(`−${lost}`, { x: up.x, y: this.table ? up.y : on ? up.y + s * 0.3 : to.y + s * 0.1 }, s * 0.36, GOLD, 1.1, s * 0.62));
  }

  /** How much room there is between the boxes for instructions, and how big a box is. */
  get room(): { w: number; h: number; size: number } {
    const { size, facing } = this.layout, { w, h } = this.layout.field();
    return { w: w * 0.96, h: this.table ? h * 0.42 : facing ? h : size * 0.9, size };
  }

  /** Big news across the middle. */
  private news(text: string, colour: number): void {
    const { width, height, size } = this.layout;
    this.words(text, { x: width / 2, y: height / 2 - (this.table ? 0 : size * 0.2) }, Math.min(size * 0.42, width / (text.length * 0.62)), colour, C.newsS);
  }

  /** Knocked out: robots lose power and go dark, and everybody else turns to light. */
  private fall(side: Side, id: number): void {
    const c = this.puppets[id]!, s = this.layout.size, m = this.target(side), on = this.printed[side], robot = this.look.figures(side).robot;
    this.sound.fall(robot);
    this.words(robot ? 'Out of power!' : 'Out of the battle!', on ? this.beside(side, 0.62) : { x: m.x, y: m.y - s * 0.25 }, s * 0.17, this.look.ink(side).bright, 1.5);
    void this.run(0.75, (t) => {
      c.wind = 0;
      c.hurt = robot ? t * 0.8 : 0;
      c.flash = robot ? (Math.random() < 0.25 ? 0.5 * (1 - t) : 0) : t * 1.4;
      if (robot) this.particles.add({ texture: this.shapes.smoke, x: m.x + wide(-0.3, 0.3) * s, y: m.y, vy: -s * 0.7, vx: wide(-20, 20), life: 1.1, size: s * 0.2, end: s * 0.6, colour: 0x5b6070, alpha: 0.6, solid: true });
      for (let i = 0; i < 3; i++) this.particles.add({ texture: robot ? this.shapes.spark : this.shapes.dot, x: m.x + wide(-0.45, 0.45) * s, y: m.y + wide(-0.5, 0.6) * s, vx: wide(-60, 60), vy: robot ? wide(-200, 100) : -wide(60, 260), life: wide(0.5, 1.2), size: s * (robot ? 0.14 : 0.1), colour: this.look.ink(side).pale, fade: this.look.ink(side).tint, streak: robot, gravity: robot ? 500 : -80 });
    }).then(() => { this.gone.add(id); });
  }

  /** Lettering that pops up and drifts away from the reader. With a player at each end there is one for each, side by side. */
  private words(text: string, at: Spot, size: number, colour: number, length = 1.1, apart = size * 0.95): void {
    for (const seat of this.table ? SEATS : [0]) {
      const t = new Text({ text, style: { fontFamily: FONT, fontSize: 64, fontWeight: '900', fill: colour, stroke: { color: NAVY, width: 14, join: 'round' } } });
      t.anchor.set(0.5);
      t.rotation = seat * Math.PI;
      this.signs.addChild(t);
      const k = size / 64, near = seat === 0 ? 1 : -1;
      void this.run(length, (v) => {
        t.scale.set(k * outBack(Math.min(1, v / 0.2)));
        t.position.set(at.x, this.table ? at.y + near * (apart - smooth(v) * size * 0.35) : at.y - smooth(v) * size * 1.1);
        t.alpha = v > 0.65 ? (1 - v) / 0.35 : 1;
      }).then(() => t.destroy());
    }
  }

  /** Energy streams out of whoever was hit and into the vault. */
  private async bank(side: Side, energy: number): Promise<void> {
    const v = this.vaults[side]!, from = this.target(other(side)), s = this.layout.size;
    // The part it is about to fill. The numbers are from scripts/vault-gauges.mjs.
    const cell = v.box.toGlobal({ x: v.meter.width * ((83 + (energy - 0.5) * (876 / C.vault)) / 1046 - 0.5), y: 0 });
    const shard = new Sprite(this.shapes.shard);
    shard.anchor.set(0.5);
    shard.tint = this.look.ink(side).bright;
    const halo = new Sprite(this.shapes.glow);
    halo.anchor.set(0.5);
    halo.tint = this.look.ink(side).tint;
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
      for (let i = 0; i < 2; i++) this.particles.add({ texture: this.shapes.dot, x: at.x + wide(-6, 6), y: at.y + wide(-6, 6), vx: wide(-30, 30), vy: wide(-30, 30), life: 0.5, size: s * 0.12, colour: this.look.ink(side).pale, fade: this.look.ink(side).tint });
    });
    shard.destroy();
    halo.destroy();
    this.meter(side, energy);
    v.glow.alpha = 0.9;
    this.sound.energy(energy);
    this.particles.burst(22, s * 2, { texture: this.shapes.spark, ...cell, life: 0.5, size: s * 0.2, colour: this.look.ink(side).pale, fade: this.look.ink(side).tint, streak: true, drag: 3 });
    await this.run(0.35, (t) => { v.box.scale.set(1 + Math.sin(t * Math.PI) * 0.12); });
    v.box.scale.set(1);
  }

  /** The crystal comes forward, floats over to the winners, and they all gather round it to celebrate. */
  private async finish({ over }: Round): Promise<void> {
    const cx = this.layout.width / 2, cy = this.layout.height / 2, s = this.layout.size, winner = over!.winner;
    if (winner === null) {
      this.sound.won();
      this.lens.wave(cx, cy, 24, 700);
      await this.run(1.2, (t) => { this.storm = Math.sin(t * Math.PI); });
      return;
    }
    const party: Party = this.party = { side: winner, grown: 0, moved: 0, age: 0 }, { pale, tint, bright } = this.look.ink(winner);
    const [outerLeft, innerLeft, outerRight, innerRight] = this.puppets.filter((_, id) => sideOf(id) === winner);
    // The two in front go last, so that they're drawn over the others.
    this.team.addChild(outerLeft!, outerRight!, innerLeft!, innerRight!);
    for (const c of this.team.children) Object.assign(c, { visible: false, alpha: 1, rotation: 0, wind: 0, lunge: 0, hurt: 0, flash: 0, power: 0 });
    this.celebration.visible = true;
    this.celebration.alpha = 1;
    this.sound.rise(C.growS);
    await this.run(C.growS, (t) => {
      party.grown = t;
      this.storm = 0.4 + smooth(t) * 0.7;
      this.open = 1 + smooth(t) * 0.9;
      const a = Math.random() * 6.28, far = s * wide(1.4, 2.6);
      for (let i = 0; i < 3; i++) this.particles.add({ texture: this.shapes.dot, x: cx + Math.cos(a + i * 2) * far, y: cy + Math.sin(a + i * 2) * far, to: { x: cx, y: cy }, bend: 0.8, life: wide(0.5, 0.9), size: s * 0.12, colour: pale, fade: bright });
    });
    this.lens.wave(cx, cy, 30, 800);
    this.sound.energy(C.vault);
    this.particles.burst(60, s * 5, { texture: this.shapes.spark, x: cx, y: cy, life: 0.9, size: s * 0.36, colour: pale, fade: tint, streak: true, drag: 2.5 });
    await this.wait(C.shineS);
    await this.run(C.floatS, (t) => {
      party.moved = t;
      this.storm = 1.1 * (1 - t);
      this.open = 1.9 - 0.9 * smooth(t);
      const at = this.prizeAt();
      this.particles.add({ texture: this.shapes.spark, x: at.x + wide(-0.3, 0.3) * s, y: at.y + wide(-0.3, 0.3) * s, vx: wide(-40, 40), vy: wide(-40, 40), life: wide(0.5, 1), size: s * 0.2, colour: pale, fade: bright });
    });
    this.sound.won();
    const { x, y, room } = this.gather(winner), text = `${this.look.name(winner)} wins!`, { width, height, facing } = this.layout;
    // In the space that the winners leave.
    const free = facing ? room : width - room, away = facing ? { x: cx, y: y > cy ? height * 0.23 : height * 0.77 } : { x: x < cx ? width - free / 2 : free / 2, y: cy };
    this.lens.wave(x, y, 24, 700);
    this.words(text, away, Math.min(s * (this.table ? 0.38 : 0.6), (free * 0.94) / (text.length * 0.62)), GOLD, C.cheerS);
    let bang = 0;
    await this.run(C.cheerS, (t) => {
      party.age = t * C.cheerS;
      if (this.calm_ || party.age < bang) return;
      // Fireworks over the winners, one after another.
      bang += 0.32;
      const colour = [bright, GOLD, PINK, 0xffffff][Math.floor(Math.random() * 4)]!;
      const at = { x: x + wide(-0.5, 0.5) * room, y: y + wide(-0.6, 0.6) * Math.min(room, this.layout.height) * 0.5 };
      this.particles.burst(34, s * 3.4, { texture: this.shapes.spark, ...at, life: 1, size: s * 0.24, end: s * 0.05, colour, fade: tint, streak: true, drag: 2.4, gravity: 160 });
      this.particles.add({ texture: this.shapes.glow, ...at, life: 0.3, size: s * 1.4, colour });
    });
    await this.run(0.3, (t) => { this.celebration.alpha = 1 - t; });
    this.disband();
  }

  /** Where the winners gather, how wide that is, and how big each of them can be. */
  private gather(side: Side): Spot & { room: number; tall: number } {
    const { width: w, height: h, size, facing } = this.layout, near = side === 0;
    const room = facing ? w - this.layout.band * 2.2 : w * 0.58, // between the vaults
      across = facing ? h * 0.6 : h;
    const tall = Math.min(room / 4.3, across / 2.1, size * 1.5);
    return facing ? { x: w / 2, y: near ? h - across / 2 : across / 2, room, tall } : { x: near ? room / 2 : w - room / 2, y: h / 2, room, tall };
  }

  /** Where the crystal is on its way from the middle to the winners. */
  private prizeAt(): Spot {
    const { side, moved } = this.party!, to = this.gather(side), e = smooth(moved), { width, height } = this.layout;
    const up = to.tall * 0.42 * (this.turned(side) ? -1 : 1), arc = this.layout.facing ? { x: Math.sin(e * Math.PI) * width * 0.12, y: 0 } : { x: 0, y: -Math.sin(e * Math.PI) * height * 0.12 };
    return { x: lerp(width / 2, to.x, e) + arc.x, y: lerp(height / 2, to.y - up, e) + arc.y };
  }

  /** Whether a side reads from the far end. */
  private turned(side: Side): boolean { return this.table && side === 1; }

  private celebrate(dt: number): void {
    if (!this.party) return;
    const { side, grown, moved, age } = this.party, { width: w, height: h } = this.layout, { x, y, tall } = this.gather(side), { bright, pale } = this.look.ink(side);
    this.shadows[side].visible = false;
    for (const { box } of this.stats[side]!) box.visible = false;
    const at = this.prizeAt(), e = smooth(moved), beat = this.calm_ ? 0 : Math.sin(this.time * 6);
    this.shade.clear().rect(-w * 0.1, -h * 0.1, w * 1.2, h * 1.2).fill({ color: 0x05070d, alpha: 0.72 * smooth(Math.min(1, grown * 1.5)) });
    const big = lerp(this.heartSize, Math.min(w, h) * 0.6, this.calm_ ? smooth(grown) : outBack(grown)), high = lerp(big, tall * 1.25, e) * (1 + beat * 0.02);
    this.prize.position.set(at.x, at.y);
    this.prize.height = high;
    this.prize.scale.x = this.prize.scale.y;
    this.prize.rotation = (this.turned(side) ? Math.PI * e : 0) + (this.calm_ ? 0 : Math.sin(this.time * 2) * 0.05);
    this.halo.position.set(at.x, at.y);
    this.halo.width = this.halo.height = high * (2.1 + beat * 0.08);
    this.halo.tint = pale;
    this.halo.alpha = 0.55 * grown;
    // Beams of light turning behind it.
    this.rays.clear();
    this.rays.position.set(at.x, at.y);
    this.rays.rotation += this.calm_ ? 0 : dt * 0.35;
    const long = high * 1.7, beams = 12;
    for (let i = 0; i < beams; i++) {
      const a = (i / beams) * Math.PI * 2, half = Math.PI / beams / 2;
      for (let k = 1; k > 0.2; k -= 0.08) this.rays.moveTo(0, 0).lineTo(Math.cos(a - half) * long * k, Math.sin(a - half) * long * k).lineTo(Math.cos(a + half) * long * k, Math.sin(a + half) * long * k).closePath().fill({ color: i % 2 ? bright : GOLD, alpha: 0.05 * grown });
    }
    this.team.position.set(x, y);
    this.team.rotation = this.turned(side) ? Math.PI : 0;
    this.team.children.forEach((c, i) => {
      const p = c as Puppet, inner = i > 1, left = i % 2 === 0, since = age - i * 0.14, pop = Math.max(0, Math.min(1, since / 0.35));
      p.visible = age > 0 && pop > 0;
      if (!p.visible) return;
      const { size, face } = this.look.champion(this.puppets.indexOf(p)), k = (tall / p.high) * size * (this.calm_ ? pop : outBack(pop)), turn = this.time * 5.5 + i * 1.7;
      const hop = this.calm_ ? 0 : Math.abs(Math.sin(turn));
      p.scale.set(k * face * (left ? 1 : -1), k * (0.94 + hop * 0.08));
      p.position.set((left ? -1 : 1) * tall * (inner ? 0.62 : 1.52), tall * (inner ? 0.92 : 0.6) - hop * tall * 0.2);
      p.rotation = this.calm_ ? 0 : Math.sin(turn) * 0.07;
      p.wind = this.calm_ ? 0 : 0.3 + 0.3 * Math.sin(turn * 0.5);
      p.power = this.calm_ ? 0.3 : 0.5 + 0.5 * Math.sin(turn);
      p.update(dt);
    });
  }

  /** The celebration is over, so everyone goes back to where they're kept. */
  private disband(): void {
    this.party = null;
    this.celebration.visible = false;
    for (const c of [...this.team.children]) c.visible = false;
    this.home.addChild(...this.puppets);
  }

  /** Puts everything back for a new game. */
  reset(): void {
    this.jobs = [];
    this.particles.clear();
    for (const box of [this.shots, this.signs]) for (const c of box.removeChildren()) c.destroy();
    for (const c of this.puppets) c.visible = false;
    for (const side of SIDES) { this.on[side] = null; this.seen[side] = 0; }
    this.disband();
    this.gone.clear();
    this.turns = 0;
    this.round = null;
    this.blocked = [null, null];
    this.firing = null;
    this.aims.clear();
    this.clearGhosts();
    this.open = 1;
    this.tense = 0;
    for (const v of this.vaults) v.box.scale.set(1);
    this.dim = this.zoom = this.storm = this.shake = this.freeze = 0;
    this.charged = [0, 0];
    this.playing = false;
  }
}
