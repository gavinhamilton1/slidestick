import { Container, Graphics, Sprite, Text, type TextStyleFontWeight } from 'pixi.js';
import { CONFIG } from '../config';
import { outBack } from './actors';
import type { Art } from './art';
import type { BossKind, Weapon } from './entities';
import { type Pose2, weaponsAt, type World } from './world';

const G = CONFIG.game;
const FONT = 'system-ui, sans-serif';
const MINT = 0x7ee0a1, DARK = 0x1c2745, RED = 0xff5d5d, AMBER = 0xffb347;
const BARS: Record<BossKind, number> = { boss: 0xb9a3ff, hive: 0xf06ab8, dread: 0xffb347 };
const WEAPONS: readonly { kind: Weapon; colour: number }[] = [{ kind: 'blaster', colour: 0x4fc6ee }, { kind: 'plasma', colour: 0xb06aff }, { kind: 'missile', colour: 0xff9a2e }];

/** The shields, the score, the station's health and the names of the waves. Letters are drawn in px, or they would be blurred. */
export class Hud {
  readonly box = new Container();
  private readonly left = new Container();
  private readonly right = new Container();
  private readonly middle = new Container();
  private readonly shields: Graphics[];
  private readonly score: Text;
  private readonly combo: Text;
  private readonly bar = new Graphics();
  private readonly banner: Text;
  private readonly lines = new Graphics();
  private readonly pops: { text: Text; age: number; y: number }[] = [];
  private readonly pulse: number[];
  private readonly weapons: { icon: Sprite; size: number; most: number }[];
  private readonly pips = new Graphics();
  private power = -1; // what the pips show
  private gained = 0; // from 1 to 0 after a change
  private had = G.rocket.shields;
  private counted = 0; // the score on the screen, which runs up to the real one
  private bump = 0;
  private times = 1;
  private health = 0; // on the bar, which drops a little after the real one
  private bannerAge = Infinity;
  private wide = 0; // px

  constructor(private readonly s: number, art: Art) {
    const word = (parent: Container, mm: number, weight: TextStyleFontWeight, fill: number) => {
      const t = new Text({ text: '', style: { fontFamily: FONT, fontSize: mm * s, fontWeight: weight, fill, stroke: { color: 0x060914, width: mm * s * 0.12, join: 'round' } } });
      parent.addChild(t);
      return t;
    };
    this.box.addChild(this.left, this.right, this.middle);
    // Small shields in a row.
    this.shields = Array.from({ length: G.rocket.shields }, (_, i) => {
      const g = new Graphics().moveTo(0, -3.4).lineTo(2.9, -2.3).lineTo(2.9, 0.5).quadraticCurveTo(2.5, 2.8, 0, 3.8).quadraticCurveTo(-2.5, 2.8, -2.9, 0.5).lineTo(-2.9, -2.3).closePath()
        .fill(0xffffff).stroke({ color: 0x060914, width: 0.6 });
      g.position.set((8 + i * 7.2) * s, 9 * s);
      this.left.addChild(g);
      return g;
    });
    this.pulse = this.shields.map(() => 0);
    // What the rocket is firing, under the shields. Weapons it doesn't have yet are dark.
    this.weapons = WEAPONS.map(({ kind }, i) => {
      const icon = art.sprite(`pickup-${kind}`), size = icon.scale.x * s * 0.52;
      icon.position.set((8.4 + i * 12) * s, 18 * s);
      this.left.addChild(icon);
      return { icon, size, most: weaponsAt(G.weapons.order.length)[kind] };
    });
    this.left.addChild(this.pips);
    this.score = word(this.right, 8, '800', 0xffffff);
    this.combo = word(this.right, 5, '800', AMBER);
    this.score.anchor.set(1, 0.5);
    this.combo.anchor.set(1, 0.5);
    this.middle.addChild(this.bar);
    this.banner = word(this.box, 10, '900', 0xffffff);
    this.banner.anchor.set(0.5);
    this.box.addChild(this.lines);
  }

  private showWeapons(dt: number, world: World, calm: boolean): void {
    this.gained = Math.max(0, this.gained - dt * 1.6);
    if (this.power !== world.power) {
      if (this.power >= 0) this.gained = 1;
      this.power = world.power;
      const has = weaponsAt(this.power), g = this.pips.clear(), { s } = this;
      this.weapons.forEach(({ icon, most }, i) => {
        const { kind, colour } = WEAPONS[i]!, n = has[kind];
        icon.tint = n > 0 ? 0xffffff : 0x4a5478;
        icon.alpha = n > 0 ? 1 : 0.55;
        for (let k = 0; k < most; k++) g.circle((8.4 + i * 12 + (k - (most - 1) / 2) * 2.4) * s, 24 * s, 0.85 * s).fill(k < n ? colour : DARK);
      });
    }
    for (const { icon, size } of this.weapons) icon.scale.set(size * (1 + (calm ? 0 : this.gained * 0.3 * Math.abs(Math.sin(this.gained * 9)))));
  }

  announce(name: string, danger: boolean): void {
    this.banner.text = name;
    this.banner.style.fill = danger ? RED : 0xffffff;
    this.bannerAge = 0;
  }

  /** Points, or a few words, that float up from what earned them. */
  pop(x: number, y: number, what: number | string, big: boolean, colour = 0xffe9b0): void {
    let p = this.pops.find((q) => q.age >= 1);
    if (!p) {
      if (this.pops.length >= 12) return;
      const text = new Text({ text: '', style: { fontFamily: FONT, fontSize: 5 * this.s, fontWeight: '800', fill: 0xffe9b0, stroke: { color: 0x060914, width: 0.9 * this.s, join: 'round' } } });
      text.anchor.set(0.5);
      this.box.addChild(text);
      this.pops.push(p = { text, age: 1, y: 0 });
    }
    p.text.text = typeof what === 'number' ? `+${what}` : what;
    p.text.style.fill = colour;
    const half = p.text.width / p.text.scale.x / 2 * (big ? 1.8 : 1) + this.s;
    p.text.x = Math.max(half, Math.min(this.wide - half, x * this.s));
    p.y = y * this.s;
    p.text.scale.set(big ? 1.8 : 1);
    p.age = 0;
  }

  /** For a new level, which may carry on from the last. */
  reset(score = 0): void {
    this.power = -1;
    this.gained = 0;
    this.had = G.rocket.shields;
    this.counted = score;
    this.score.text = score.toLocaleString('en');
    this.pulse.fill(0);
    this.health = 0;
    this.bannerAge = Infinity;
    for (const p of this.pops) p.age = 1;
  }

  update(dt: number, world: World, pose: Pose2, calm: boolean, clock: number): void {
    const { s } = this, w = world.width;
    this.wide = w * s;
    /** Fades a corner when the rocket is close to it. */
    const fade = (el: Container, x: number, bw: number, bh: number) => {
      const d = Math.hypot(Math.max(x - pose.x, 0, pose.x - x - bw), Math.max(5 - pose.y, 0, pose.y - 5 - bh));
      el.alpha += ((d < G.hud.fadeDistanceMm ? G.hud.fadedAlpha : 1) - el.alpha) * Math.min(1, dt * 10);
    };
    const right = w * s - CONFIG.pause.sizePx - CONFIG.pause.edgePx * 2; // beside the pause button
    fade(this.left, 5, 40, 20);
    fade(this.right, right / s - 45, 45, 14);

    if (world.shields !== this.had) {
      for (let i = Math.min(world.shields, this.had); i < Math.max(world.shields, this.had); i++) if (this.pulse[i] !== undefined) this.pulse[i] = 1;
      this.had = world.shields;
    }
    this.shields.forEach((g, i) => {
      const p = this.pulse[i] = Math.max(0, this.pulse[i]! - dt * 2.2), full = i < world.shields;
      const last = full && world.shields === 1 && !calm ? 0.12 * Math.sin(clock * 9) : 0;
      g.scale.set(s * (1 + (calm ? 0 : p * 0.7) + last));
      g.tint = full ? (world.shields === 1 ? AMBER : MINT) : p > 0 ? RED : DARK;
    });

    this.showWeapons(dt, world, calm);

    if (this.counted !== world.score) {
      if (world.score > this.counted) this.bump = 1;
      const step = Math.max(1, Math.ceil((world.score - this.counted) * Math.min(1, dt * 12)));
      this.counted = Math.min(world.score, this.counted + step);
      this.score.text = this.counted.toLocaleString('en');
    }
    this.bump *= Math.exp(-8 * dt);
    this.score.scale.set(1 + (calm ? 0 : this.bump * 0.14));
    this.score.position.set(right, 9 * s);
    if (world.multiplier !== this.times || this.combo.text === '') {
      this.times = world.multiplier;
      this.combo.text = `Combo ×${this.times}`;
    }
    this.combo.visible = this.times > 1;
    this.combo.position.set(right, 16 * s);

    const { boss } = world;
    this.middle.visible = !!boss;
    if (boss) {
      const kind = boss.kind as BossKind, bw = Math.min(90, w - 90), x = (w - bw) / 2, full = G.enemies[kind].health, colour = boss.boss!.phase === 1 ? BARS[kind] : RED;
      // It fills up as the station arrives.
      if (this.health < boss.health) this.health = Math.min(boss.health, this.health + dt * full * 0.7);
      else this.health += (boss.health - this.health) * Math.min(1, dt * 4);
      fade(this.middle, x, bw, 5);
      const g = this.bar.clear(), part = (n: number) => Math.max(0.01, (bw - 1) * (n / full)) * s;
      g.roundRect(x * s, 6 * s, bw * s, 5 * s, 2.5 * s).fill({ color: 0x0a0f20, alpha: 0.85 }).stroke({ color: colour, width: 0.5 * s, alpha: 0.8 });
      g.roundRect((x + 0.5) * s, 6.5 * s, part(this.health), 4 * s, 2 * s).fill(0xffffff);
      g.roundRect((x + 0.5) * s, 6.5 * s, part(Math.min(this.health, boss.health)), 4 * s, 2 * s).fill(colour);
      g.roundRect((x + 1.5) * s, 7.1 * s, Math.max(0.01, part(Math.min(this.health, boss.health)) - 2 * s), 1 * s, 0.5 * s).fill({ color: 0xffffff, alpha: 0.4 });
      // Where it gets angrier.
      for (const at of G.phases[kind]) g.rect((x + bw * (at / full)) * s - 0.25 * s, 6 * s, 0.5 * s, 5 * s).fill({ color: 0x0a0f20, alpha: 0.9 });
    } else this.health = 0;

    this.bannerAge += dt;
    const t = this.bannerAge, on = t < 2.2, y = world.height * 0.2 * s;
    this.banner.visible = this.lines.visible = on;
    if (on) {
      const a = Math.min(1, t / 0.15) * Math.min(1, (2.2 - t) * 3), long = 60 * s * (calm ? 1 : 1 - (1 - Math.min(1, t / 0.5)) ** 3);
      this.banner.alpha = a;
      this.banner.position.set((w / 2) * s, y);
      this.banner.scale.set(1);
      this.banner.scale.set(Math.min(1, (w * s * 0.92) / this.banner.width) * (calm ? 1 : 2.2 - 1.2 * outBack(Math.min(1, t / 0.35))));
      const g = this.lines.clear();
      for (const side of [-1, 1]) g.roundRect((w / 2) * s - long / 2, y + side * 8 * s - 0.3 * s, long, 0.6 * s, 0.3 * s).fill({ color: this.banner.style.fill as number, alpha: a * 0.7 });
    }

    for (const p of this.pops) {
      p.age = Math.min(1, p.age + dt * 1.2);
      p.text.visible = p.age < 1;
      p.text.y = p.y - (1 - (1 - p.age) ** 2) * 9 * s;
      p.text.alpha = Math.min(1, (1 - p.age) * 3);
    }
  }
}
