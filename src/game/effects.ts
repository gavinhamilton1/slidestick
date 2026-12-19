import { CONFIG } from '../config';
import type { GameEventType } from './world';

interface Particle {
  active: boolean;
  x: number; y: number; vx: number; vy: number;
  life: number; span: number; size: number; colour: string;
}

interface Ring { x: number; y: number; from: number; to: number; life: number; span: number; colour: string }

export const COLOURS = {
  rocket: '#7fe3ff', flame: '#ffb347', shot: '#eaffff', rock: '#c9b79c', drone: '#ff7ad9',
  turret: '#ffa54d', boss: '#b9a3ff', core: '#b6ff6b', danger: '#ff5d5d', shield: '#7ee0a1',
};

/** Sparks, rings and shake. They are only for show and never affect the rules. */
export class Effects {
  readonly particles: Particle[] = Array.from({ length: CONFIG.game.pools.particles }, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, span: 1, size: 1, colour: '',
  }));
  rings: Ring[] = [];
  shake = 0; // mm
  muzzle = 0; // seconds left of the flash
  private cursor = 0;

  constructor(public reducedMotion: boolean) {}

  handle(type: GameEventType, x: number, y: number, angle: number, size: number): void {
    const all = Math.PI * 2;
    switch (type) {
      case 'fire': this.muzzle = 0.06; break;
      case 'hit': this.burst(x, y, 8, angle, 1.6, 50, 0.3, '#ffffff'); break;
      case 'blocked': this.burst(x, y, 10, angle, 1, 90, 0.25, '#8fb8ff'); break;
      case 'shotDestroyed': this.burst(x, y, 8, 0, all, 40, 0.3, COLOURS.danger); break;
      case 'kill':
        this.burst(x, y, Math.round(8 + size * 3), 0, all, 30 + size * 3, 0.6, COLOURS.flame);
        this.ring(x, y, size * 0.6, size * 2.2, 0.4, COLOURS.flame);
        break;
      case 'damage':
        this.burst(x, y, 24, angle, 2, 90, 0.5, COLOURS.danger);
        this.ring(x, y, size, size * 1.8, 0.4, COLOURS.danger);
        this.shake = 2.5;
        break;
      case 'shield': this.ring(x, y, size * 1.8, size, 0.6, COLOURS.shield); break;
      case 'bossPhase':
        this.ring(x, y, size, size * 3, 0.8, COLOURS.boss);
        this.burst(x, y, 40, 0, all, 70, 0.8, COLOURS.boss);
        this.shake = 2;
        break;
      case 'lost':
        this.burst(x, y, 80, 0, all, 80, 1.2, COLOURS.rocket);
        this.ring(x, y, 5, 60, 0.9, COLOURS.danger);
        break;
      case 'won': this.ring(x, y, 20, 120, 1.2, COLOURS.shield); break;
      default:
    }
  }

  update(dt: number): void {
    this.muzzle = Math.max(0, this.muzzle - dt);
    this.shake = Math.max(0, this.shake - dt * 8);
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      const drag = Math.exp(-2.5 * dt);
      p.vx *= drag; p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (this.rings.length > 0) {
      for (const r of this.rings) r.life -= dt;
      this.rings = this.rings.filter((r) => r.life > 0);
    }
  }

  private ring(x: number, y: number, from: number, to: number, span: number, colour: string): void {
    this.rings.push({ x, y, from, to, life: span, span, colour });
  }

  private burst(
    x: number, y: number, count: number, angle: number, spread: number, speed: number,
    span: number, colour: string,
  ): void {
    const n = this.reducedMotion ? Math.ceil(count / 3) : count;
    for (let i = 0; i < n; i++) {
      const p = this.particles[this.cursor]!;
      this.cursor = (this.cursor + 1) % this.particles.length;
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * (0.3 + 0.7 * Math.random());
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.life = p.span = span * (0.5 + 0.5 * Math.random());
      p.size = 0.4 + Math.random() * 0.8;
      p.colour = colour;
    }
  }
}
