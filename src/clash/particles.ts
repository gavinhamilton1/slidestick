import { Container, Sprite, type Texture } from 'pixi.js';

interface Spec {
  texture: Texture;
  x: number; y: number;
  vx?: number; vy?: number;
  life: number;
  /** Size in pixels when it appears and when it goes. */
  size: number; end?: number;
  colour?: number; fade?: number; // the colour it turns to
  alpha?: number;
  drag?: number; gravity?: number;
  spin?: number;
  /** Points the way it is going, and stretches with speed. */
  streak?: boolean;
  /** Normal instead of glowing. */
  solid?: boolean;
  /** Pulls it to a spot, getting there as its life ends. */
  to?: { x: number; y: number }; bend?: number;
}

interface Live extends Required<Omit<Spec, 'to' | 'texture'>> {
  sprite: Sprite; age: number; unit: number;
  to: { x: number; y: number } | null; x0: number; y0: number; turn: number;
}

const mix = (a: number, b: number, t: number): number => {
  const f = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t) << s;
  return f(16) | f(8) | f(0);
};

/** Sparks, embers, smoke and rocks. Sprites are used again and again, so nothing is made mid-game. */
export class Particles {
  readonly solid = new Container();
  readonly bright = new Container();
  private live: Live[] = [];
  private readonly spare: Sprite[] = [];
  /** From 0 to 1: how many of the ones asked for are made. */
  amount = 1;

  constructor(private readonly max: number) {}

  get count(): number { return this.live.length; }

  add(s: Spec): void {
    if (this.live.length >= this.max || (this.amount < 1 && Math.random() > this.amount)) return;
    const sprite = this.spare.pop() ?? new Sprite();
    sprite.texture = s.texture;
    sprite.anchor.set(0.5);
    sprite.blendMode = s.solid ? 'normal' : 'add';
    sprite.visible = true;
    (s.solid ? this.solid : this.bright).addChild(sprite);
    const colour = s.colour ?? 0xffffff;
    this.live.push({
      sprite, age: 0, unit: 1 / Math.max(s.texture.width, s.texture.height),
      x: s.x, y: s.y, x0: s.x, y0: s.y, vx: s.vx ?? 0, vy: s.vy ?? 0, life: s.life, size: s.size, end: s.end ?? 0,
      colour, fade: s.fade ?? colour, alpha: s.alpha ?? 1, drag: s.drag ?? 0, gravity: s.gravity ?? 0,
      spin: s.spin ?? 0, streak: s.streak ?? false, solid: s.solid ?? false, to: s.to ?? null, bend: s.bend ?? 0,
      turn: s.streak ? 0 : Math.random() * 6.28,
    });
  }

  /** Lots at once, flying out from one spot. */
  burst(n: number, speed: number, spec: Spec, from = 0, spread = Math.PI * 2): void {
    for (let i = 0; i < n; i++) {
      const a = from + (Math.random() - 0.5) * spread, v = speed * (0.25 + Math.random() * 0.75);
      this.add({ ...spec, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: spec.life * (0.5 + Math.random() * 0.5), size: spec.size * (0.5 + Math.random() * 0.5) });
    }
  }

  update(dt: number): void {
    let kept = 0;
    for (const p of this.live) {
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.sprite.visible = false;
        p.sprite.removeFromParent();
        this.spare.push(p.sprite);
        continue;
      }
      this.live[kept++] = p;
      if (p.to) {
        const e = t * t * (3 - 2 * t), dx = p.to.x - p.x0, dy = p.to.y - p.y0, side = Math.sin(t * Math.PI) * p.bend;
        p.x = p.x0 + dx * e - dy * side;
        p.y = p.y0 + dy * e + dx * side;
      } else {
        const slow = Math.exp(-p.drag * dt);
        p.vx *= slow;
        p.vy = p.vy * slow + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      const size = (p.size + (p.end - p.size) * t) * p.unit;
      p.sprite.position.set(p.x, p.y);
      p.sprite.scale.set(p.streak ? size * (0.5 + Math.min(1.5, Math.hypot(p.vx, p.vy) / 500)) : size, size);
      p.sprite.rotation = p.streak ? Math.atan2(p.vy, p.vx) : (p.turn += p.spin * dt);
      p.sprite.tint = p.colour === p.fade ? p.colour : mix(p.colour, p.fade, t);
      p.sprite.alpha = p.alpha * Math.min(1, t * 12) * (1 - t * t);
    }
    this.live.length = kept;
  }

  clear(): void {
    for (const p of this.live) p.age = p.life;
    this.update(0);
  }
}
