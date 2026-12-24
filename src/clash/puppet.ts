import { Container, Mesh, PlaneGeometry, Sprite, type Texture } from 'pixi.js';
import type { Shapes } from './pictures';

const GRID = 22;
const ease = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Turns part of the picture about a spot. How much of it depends on the weight. */
function turn(p: [number, number], cx: number, cy: number, angle: number): void {
  const x = p[0] - cx, y = p[1] - cy, c = Math.cos(angle), s = Math.sin(angle);
  p[0] = cx + x * c - y * s;
  p[1] = cy + x * s + y * c;
}

/**
 * A champion made from one picture, brought to life by bending it. The
 * picture is stretched over a grid, and each kind of champion says how the
 * grid moves. It stands on its own position.
 */
export abstract class Puppet extends Container {
  /** Leaning back before an attack, from 0 to 1, then snapping forward. */
  wind = 0;
  lunge = 0;
  /** Knocked back by a hit, and lit up by one. */
  hurt = 0;
  flash = 0;
  /** How charged up it is. */
  power = 0;
  protected time = Math.random() * 10;
  protected readonly body = new Container();
  private readonly rest: Float32Array;
  private readonly geometry: PlaneGeometry;
  private readonly light: Mesh;
  protected readonly w: number;
  protected readonly h: number;

  constructor(texture: Texture, protected readonly foot: number) {
    super();
    this.w = texture.width;
    this.h = texture.height;
    this.geometry = new PlaneGeometry({ width: this.w, height: this.h, verticesX: GRID, verticesY: GRID });
    this.rest = this.geometry.positions.slice();
    this.light = new Mesh({ geometry: this.geometry, texture });
    this.light.blendMode = 'add';
    this.body.addChild(new Mesh({ geometry: this.geometry, texture }), this.light);
    this.body.position.set(-this.w / 2, -this.h * foot);
    this.addChild(this.body);
  }

  override destroy(): void {
    super.destroy({ children: true });
    this.geometry.destroy();
  }

  /** Where a point of the picture has got to. Both go from 0 to 1. */
  protected abstract bend(p: [number, number]): void;
  /** Where its attack comes from. */
  protected abstract readonly mouth: readonly [number, number];
  protected readonly chest: readonly [number, number] = [0.5, 0.5];

  private spot([x, y]: readonly [number, number]): { x: number; y: number } {
    const p: [number, number] = [x, y];
    this.bend(p);
    const at = { x: p[0] * this.w - this.w / 2, y: (p[1] - this.foot) * this.h };
    return { x: this.x + at.x * this.scale.x, y: this.y + at.y * this.scale.y };
  }
  /** How tall the picture is, before it's scaled. */
  get high(): number { return this.h; }
  get muzzle(): { x: number; y: number } { return this.spot(this.mouth); }
  get middle(): { x: number; y: number } { return this.spot(this.chest); }

  update(dt: number): void {
    this.time += dt;
    this.hurt *= Math.exp(-5 * dt);
    this.flash *= Math.exp(-8 * dt);
    const to = this.geometry.positions, p: [number, number] = [0, 0];
    for (let i = 0; i < to.length; i += 2) {
      p[0] = this.rest[i]! / this.w;
      p[1] = this.rest[i + 1]! / this.h;
      this.bend(p);
      to[i] = p[0] * this.w;
      to[i + 1] = p[1] * this.h;
    }
    this.geometry.getBuffer('aPosition').update();
    this.light.alpha = Math.min(1, this.flash + this.power * (0.16 + 0.08 * Math.sin(this.time * 18)));
    this.light.visible = this.light.alpha > 0.01;
    this.body.x = -this.w / 2 + Math.sin(this.time * 70) * this.hurt * this.w * 0.02;
  }
}

/** Breathes, sways its tail and beats its wing. Rears back and strikes. */
export class Dragon extends Puppet {
  protected readonly mouth = [0.73, 0.335] as const;

  constructor(texture: Texture) { super(texture, 0.93); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time;
    const wing = ease(0.5, 0.2, x) * ease(0.66, 0.5, y);
    const tail = ease(0.4, 0.1, x) * ease(0.5, 0.62, y) * ease(0.93, 0.8, y);
    const neck = ease(0.62, 0.2, y) * ease(0.36, 0.52, x);
    const above = ease(0.88, 0.3, y);
    const beat = Math.sin(t * (2 + this.power * 5)) * (0.07 + this.power * 0.07) - this.wind * 0.22 + this.lunge * 0.3;
    turn(p, 0.5, 0.5, beat * wing);
    p[0] += Math.sin(t * 1.7 + y * 7) * 0.02 * tail;
    p[1] += Math.sin(t * 2.1 + x * 9) * 0.014 * tail;
    turn(p, 0.6, 0.56, (Math.sin(t * 1.3) * 0.03 - this.wind * 0.3 + this.lunge * 0.26 - this.hurt * 0.35) * neck);
    const breath = Math.sin(t * 2.2) * 0.008 + this.wind * 0.035 - this.lunge * 0.03;
    p[1] -= breath * above;
    p[0] += ((x - 0.58) * breath * 1.4 + this.lunge * 0.05 - this.wind * 0.04 - this.hurt * 0.07) * above;
  }
}

/** Hovers over its base with its rotors turning. Tips back and kicks as it fires. */
export class Drone extends Puppet {
  protected readonly mouth = [0.625, 0.445] as const;
  protected override readonly chest = [0.46, 0.33] as const;
  private readonly rotors: { hub: Container; blades: Sprite; at: readonly [number, number] }[];

  constructor(texture: Texture, shapes: Shapes) {
    super(texture, 0.92);
    this.rotors = ([[0.173, 0.133], [0.645, 0.081], [0.83, 0.203], [0.293, 0.284]] as const).map((at) => {
      const hub = new Container(), blades = new Sprite(shapes.rotor);
      blades.anchor.set(0.5);
      blades.width = blades.height = this.w * 0.29;
      hub.scale.y = 0.4;
      hub.addChild(blades);
      this.body.addChild(hub);
      return { hub, blades, at };
    });
  }

  private get lean(): number {
    return Math.sin(this.time * 1.9) * 0.035 - this.wind * 0.2 + this.lunge * 0.12 - this.hurt * 0.4;
  }

  protected bend(p: [number, number]): void {
    const up = ease(0.8, 0.52, p[1]);
    turn(p, 0.46, 0.5, this.lean * ease(0.62, 0.48, p[1]));
    p[1] += (Math.sin(this.time * 2.6) * 0.022 - this.wind * 0.04) * up;
    p[0] += (Math.sin(this.time * 1.4) * 0.012 - this.lunge * 0.05 - this.hurt * 0.06) * up;
  }

  override update(dt: number): void {
    super.update(dt);
    for (const { hub, blades, at } of this.rotors) {
      const p: [number, number] = [at[0], at[1]];
      this.bend(p);
      hub.position.set(p[0] * this.w, p[1] * this.h);
      hub.rotation = this.lean;
      blades.rotation += dt * (26 + this.power * 30);
    }
  }
}

/** Stands tall with a streaming cape and plume. Draws himself up, then thrusts. */
export class Knight extends Puppet {
  protected readonly mouth = [0.56, 0.5] as const;
  protected override readonly chest = [0.55, 0.36] as const;

  constructor(texture: Texture) { super(texture, 0.9); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, up = ease(0.84, 0.3, y);
    const cape = ease(0.38, 0.05, x) * ease(0.42, 0.62, y) * ease(0.84, 0.76, y);
    const plume = ease(0.17, 0.04, y) * ease(0.62, 0.34, x);
    p[0] += Math.sin(t * 2.2 + y * 9) * 0.03 * cape - (this.wind + this.power * 0.4) * 0.05 * cape;
    p[1] += Math.sin(t * 2.7 + x * 8) * 0.012 * cape - this.lunge * 0.05 * cape;
    p[0] += Math.sin(t * 3.1 + x * 12) * 0.03 * plume;
    p[1] += Math.sin(t * 2.4 + x * 10) * 0.01 * plume;
    turn(p, 0.55, 0.82, (Math.sin(t * 1.2) * 0.012 - this.wind * 0.09 + this.lunge * 0.17 - this.hurt * 0.2) * up);
    const breath = Math.sin(t * 2) * 0.006 + this.wind * 0.03 - this.lunge * 0.035;
    p[1] -= breath * up;
    p[0] += (x - 0.55) * breath * 2 * up;
  }
}

/** Sways in a long cloak and swings the staff over. */
export class Scout extends Puppet {
  protected readonly mouth = [0.83, 0.12] as const;
  protected override readonly chest = [0.45, 0.42] as const;

  constructor(texture: Texture) { super(texture, 0.89); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, up = ease(0.82, 0.3, y);
    const cloak = ease(0.36, 0.06, x) * ease(0.36, 0.6, y) * ease(0.82, 0.74, y);
    const staff = ease(0.7, 0.78, x) * ease(0.84, 0.7, y), hood = ease(0.34, 0.2, y) * ease(0.72, 0.62, x);
    p[0] += Math.sin(t * 1.9 + y * 8) * 0.035 * cloak - this.wind * 0.05 * cloak;
    p[1] += Math.sin(t * 2.5 + x * 9) * 0.012 * cloak;
    turn(p, 0.77, 0.6, (Math.sin(t * 1.5) * 0.025 - this.wind * 0.26 + this.lunge * 0.34) * staff);
    p[1] -= this.wind * 0.04 * staff;
    turn(p, 0.48, 0.32, (Math.sin(t * 0.9) * 0.05 + this.lunge * 0.08) * hood);
    turn(p, 0.48, 0.82, (Math.sin(t * 1.1) * 0.02 - this.wind * 0.06 + this.lunge * 0.1 - this.hurt * 0.24) * up);
  }
}

/** Short and round, so he waddles. Stamps, then swings his torch. */
export class Guard extends Puppet {
  protected readonly mouth = [0.84, 0.22] as const;
  protected override readonly chest = [0.5, 0.5] as const;

  constructor(texture: Texture) { super(texture, 0.87); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, up = ease(0.8, 0.5, y);
    const flame = ease(0.7, 0.76, x) * ease(0.3, 0.12, y), torch = ease(0.66, 0.76, x) * ease(0.72, 0.6, y);
    const shield = ease(0.42, 0.32, x) * ease(0.36, 0.44, y);
    p[0] += Math.sin(t * 11 + y * 26) * 0.018 * flame;
    p[1] += (Math.sin(t * 8.3 + x * 20) * 0.014 - this.power * 0.05) * flame;
    turn(p, 0.78, 0.52, (Math.sin(t * 1.4) * 0.03 - this.wind * 0.35 + this.lunge * 0.5) * torch);
    p[1] += (Math.sin(t * 1.7) * 0.006 - this.wind * 0.05) * shield;
    p[0] += (this.lunge * 0.05 - this.hurt * 0.03) * shield;
    turn(p, 0.5, 0.8, (Math.sin(t * 2.3) * 0.022 - this.wind * 0.06 + this.lunge * 0.1 - this.hurt * 0.14) * up);
    p[1] += (Math.abs(Math.sin(t * 2.3)) * -0.008 + this.lunge * 0.03) * up;
  }
}

/** Always on the move, with quivering aerials. Kicks back with every shot. */
export class Runner extends Puppet {
  protected readonly mouth = [0.07, 0.53] as const;
  protected override readonly chest = [0.55, 0.34] as const;

  constructor(texture: Texture) { super(texture, 0.87); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, up = ease(0.8, 0.5, y), pace = 5 + this.power * 5;
    const aerial = ease(0.13, 0.03, y), arm = ease(0.42, 0.28, x) * ease(0.36, 0.42, y) * ease(0.62, 0.57, y);
    const leg = ease(0.66, 0.76, x) * ease(0.52, 0.6, y) * ease(0.75, 0.71, y);
    p[0] += Math.sin(t * 17 + x * 9) * 0.012 * aerial;
    turn(p, 0.42, 0.42, (Math.sin(t * pace) * 0.05 + this.wind * 0.16 + this.lunge * (0.1 + 0.12 * Math.sin(t * 40))) * arm);
    turn(p, 0.66, 0.58, Math.sin(t * pace + 1) * 0.1 * leg);
    p[1] -= Math.abs(Math.sin(t * pace)) * 0.012 * up;
    turn(p, 0.48, 0.78, (Math.sin(t * pace * 0.5) * 0.015 + this.wind * 0.1 - this.lunge * 0.09 + this.hurt * 0.24) * up);
  }
}

/** Looks about, turns its dish and bounces on its wheels. */
export class Rover extends Puppet {
  protected readonly mouth = [0.24, 0.32] as const;
  protected override readonly chest = [0.5, 0.48] as const;

  constructor(texture: Texture) { super(texture, 0.86); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, body = ease(0.72, 0.52, y);
    const head = ease(0.62, 0.55, x) * ease(0.44, 0.36, y), dish = ease(0.6, 0.66, x) * ease(0.38, 0.32, y);
    turn(p, 0.43, 0.42, (Math.sin(t * 0.9) * 0.06 + this.wind * 0.18 - this.lunge * 0.14) * head);
    p[0] += Math.sin(t * 0.7) * 0.012 * head;
    turn(p, 0.7, 0.36, (Math.sin(t * 1.3) * 0.12 - this.wind * 0.35 + this.lunge * 0.2) * dish);
    p[1] += (Math.sin(t * 13) * 0.0025 * (1 + this.power * 3) + this.wind * 0.03 - this.lunge * 0.02) * body;
    turn(p, 0.5, 0.7, (Math.sin(t * 1.8) * 0.01 + this.wind * 0.08 - this.lunge * 0.06 + this.hurt * 0.16) * body);
    p[0] += (this.lunge * 0.05 + this.hurt * 0.05) * body;
  }
}

/** A heavy machine. Rumbles, rears up on its tracks and slams its plate down. */
export class Blocker extends Puppet {
  protected readonly mouth = [0.46, 0.25] as const;
  protected override readonly chest = [0.48, 0.42] as const;

  constructor(texture: Texture) { super(texture, 0.87); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, body = ease(0.86, 0.66, y);
    const head = ease(0.4, 0.3, y) * ease(0.36, 0.42, x), aerial = ease(0.16, 0.05, y) * ease(0.64, 0.68, x);
    const plate = ease(0.66, 0.52, x) * ease(0.5, 0.56, y) * ease(0.9, 0.84, y);
    p[0] += Math.sin(t * 9) * 0.012 * aerial * (1 + this.power * 2);
    turn(p, 0.52, 0.42, (Math.sin(t * 0.8) * 0.045 + this.wind * 0.1 - this.lunge * 0.1) * head);
    p[1] += (Math.sin(t * 1.6) * 0.006 - this.wind * 0.07 + this.lunge * 0.03) * plate;
    p[1] += Math.sin(t * 22) * 0.0018 * (1 + this.power * 3) * body;
    turn(p, 0.7, 0.84, (this.wind * 0.12 - this.lunge * 0.05 + this.hurt * 0.12) * body);
    p[0] += (this.hurt * 0.04 - this.lunge * 0.05) * body;
  }
}

/** Beats its wings over the flames. Throws them back, then cries out fire. */
export class Phoenix extends Puppet {
  protected readonly mouth = [0.62, 0.355] as const;
  protected override readonly chest = [0.53, 0.5] as const;

  constructor(texture: Texture) { super(texture, 0.86); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, up = ease(0.78, 0.5, y);
    const left = ease(0.44, 0.22, x) * ease(0.68, 0.6, y), right = ease(0.63, 0.76, x) * ease(0.58, 0.48, y);
    const tail = ease(0.42, 0.12, x) * ease(0.56, 0.64, y) * ease(0.86, 0.76, y);
    const neck = ease(0.46, 0.34, y) * ease(0.36, 0.42, x) * ease(0.7, 0.64, x), crest = ease(0.26, 0.14, y) * neck;
    const flames = ease(0.62, 0.72, y) * ease(0.84, 0.74, y);
    const beat = Math.sin(t * (2.2 + this.power * 5)) * (0.06 + this.power * 0.06) + this.wind * 0.2 - this.lunge * 0.3;
    turn(p, 0.44, 0.5, beat * left);
    turn(p, 0.6, 0.48, -beat * right);
    p[1] += Math.sin(t * 2 + x * 10) * 0.016 * tail;
    p[0] += Math.sin(t * 9 + x * 40 + y * 18) * 0.006 * flames;
    p[1] += Math.sin(t * 7 + x * 30) * (0.008 + this.power * 0.012) * flames;
    p[0] += Math.sin(t * 4 + y * 20) * 0.012 * crest;
    turn(p, 0.53, 0.46, (Math.sin(t * 1.4) * 0.04 - this.wind * 0.28 + this.lunge * 0.3 - this.hurt * 0.3) * neck);
    p[1] -= (Math.sin(t * (2.2 + this.power * 5) + 1) * 0.008 + this.wind * 0.03) * up;
    p[0] += (this.lunge * 0.05 - this.wind * 0.03 - this.hurt * 0.07) * up;
  }
}

/** Stands with his cloak stirring and a flame in his palm. Tips his staff back, then brings it down. */
export class Sorcerer extends Puppet {
  protected readonly mouth = [0.768, 0.207] as const;
  protected override readonly chest = [0.47, 0.5] as const;

  constructor(texture: Texture) { super(texture, 0.88); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, up = ease(0.84, 0.35, y);
    const cloak = ease(0.32, 0.12, x) * ease(0.56, 0.7, y) * ease(0.88, 0.82, y);
    const staff = ease(0.62, 0.7, x) * ease(0.86, 0.7, y), hat = ease(0.34, 0.12, y) * ease(0.64, 0.56, x);
    const flame = ease(0.44, 0.4, x) * ease(0.36, 0.4, y) * ease(0.5, 0.46, y);
    const beard = ease(0.42, 0.56, y) * ease(0.62, 0.58, y) * ease(0.4, 0.44, x) * ease(0.6, 0.55, x);
    p[0] += Math.sin(t * 1.8 + y * 9) * 0.02 * cloak - this.wind * 0.03 * cloak;
    p[0] += Math.sin(t * 1.6) * 0.012 * beard;
    p[1] += (Math.sin(t * 3) * 0.008 - this.power * 0.02) * flame;
    p[0] += Math.sin(t * 9 + y * 40) * 0.005 * flame;
    turn(p, 0.76, 0.52, (Math.sin(t * 1.3) * 0.015 - this.wind * 0.18 + this.lunge * 0.3) * staff);
    p[1] -= this.wind * 0.035 * staff;
    turn(p, 0.46, 0.32, (Math.sin(t * 1.1) * 0.05 + this.lunge * 0.1) * hat);
    turn(p, 0.46, 0.84, (Math.sin(t) * 0.012 - this.wind * 0.06 + this.lunge * 0.1 - this.hurt * 0.2) * up);
  }
}

/** Stirs the bubbles in her pot. Draws back her wand and flicks it. */
export class Witch extends Puppet {
  protected readonly mouth = [0.769, 0.165] as const;
  protected override readonly chest = [0.46, 0.47] as const;

  constructor(texture: Texture) { super(texture, 0.87); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, up = ease(0.84, 0.4, y), pot = ease(0.36, 0.4, x) * ease(0.64, 0.68, y);
    const arm = ease(0.6, 0.68, x) * ease(0.46, 0.38, y), hat = ease(0.3, 0.1, y) * ease(0.64, 0.58, x);
    const hand = ease(0.34, 0.4, x) * ease(0.54, 0.5, x) * ease(0.5, 0.54, y) * ease(0.6, 0.57, y);
    const steam = ease(0.4, 0.44, x) * ease(0.6, 0.56, x) * ease(0.58, 0.61, y) * ease(0.73, 0.69, y);
    const dress = ease(0.56, 0.74, y) * ease(0.86, 0.8, y) * (1 - pot);
    p[0] += Math.sin(t * 1.7 + y * 8) * 0.014 * dress;
    p[0] += Math.sin(t * 2.6) * 0.018 * hand;
    p[1] += Math.sin(t * 5 + y * 60) * (0.005 + this.power * 0.008) * steam;
    turn(p, 0.62, 0.42, (Math.sin(t * 2) * 0.05 - this.wind * 0.4 + this.lunge * 0.5) * arm);
    turn(p, 0.45, 0.31, (Math.sin(t * 1.2) * 0.05 - this.lunge * 0.1) * hat);
    turn(p, 0.45, 0.82, (Math.sin(t * 1.3) * 0.016 - this.wind * 0.07 + this.lunge * 0.1 - this.hurt * 0.22) * up * (1 - pot * 0.7));
  }
}

/** Stands his ground, breathing through his beard. Heaves the hammer up and throws one. */
export class Dwarf extends Puppet {
  protected readonly mouth = [0.68, 0.62] as const;
  protected override readonly chest = [0.5, 0.46] as const;

  constructor(texture: Texture) { super(texture, 0.86); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, up = ease(0.8, 0.45, y);
    const hammer = ease(0.48, 0.54, x) * ease(0.5, 0.6, y), head = ease(0.36, 0.26, y);
    const beard = ease(0.32, 0.46, y) * ease(0.54, 0.5, y) * ease(0.38, 0.46, x) * ease(0.76, 0.68, x);
    p[0] += Math.sin(t * 1.9 + y * 10) * 0.01 * beard;
    p[1] += (this.lunge * 0.03 - this.wind * 0.14) * hammer;
    p[0] += (this.lunge * 0.06 - this.wind * 0.03) * hammer;
    turn(p, 0.5, 0.36, (Math.sin(t * 0.9) * 0.03 - this.wind * 0.1 + this.lunge * 0.12) * head);
    const breath = Math.sin(t * 1.8) * 0.008 + this.wind * 0.03 - this.lunge * 0.03;
    p[1] -= breath * up;
    p[0] += (x - 0.5) * breath * 2 * up;
    turn(p, 0.48, 0.82, (Math.sin(t * 1.1) * 0.01 - this.wind * 0.08 + this.lunge * 0.12 - this.hurt * 0.14) * up * (1 - hammer * 0.6));
  }
}

/** Climbs on its smoke with its engines flickering. Drops back, then surges. */
export class Jet extends Puppet {
  protected readonly mouth = [0.6, 0.38] as const;
  protected override readonly chest = [0.52, 0.38] as const;

  constructor(texture: Texture) { super(texture, 0.89); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, plane = ease(0.7, 0.58, y), flame = ease(0.56, 0.61, y) * ease(0.76, 0.7, y) * ease(0.46, 0.4, x);
    const smoke = ease(0.66, 0.74, y) * ease(0.9, 0.84, y);
    turn(p, 0.42, 0.62, (Math.sin(t * 1.3) * 0.035 - this.wind * 0.14 + this.lunge * 0.14 - this.hurt * 0.35) * plane);
    p[0] += (Math.sin(t * 1.7) * 0.008 + Math.sin(t * 31) * 0.0015 * (1 + this.power * 2) - this.wind * 0.03 + this.lunge * 0.06) * plane;
    p[1] += (Math.sin(t * 2.3) * 0.012 + this.wind * 0.04 - this.lunge * 0.06) * plane;
    p[1] += Math.sin(t * 27 + x * 30) * (0.008 + this.power * 0.014) * flame;
    p[0] += Math.sin(t * 1.4 + y * 18) * 0.007 * smoke;
    p[1] += Math.sin(t * 1.9 + x * 14) * 0.006 * smoke;
  }
}

/** Rumbles on its tracks. Raises its gun, then rocks back as it fires. */
export class Tank extends Puppet {
  protected readonly mouth = [0.839, 0.315] as const;
  protected override readonly chest = [0.49, 0.45] as const;

  constructor(texture: Texture) { super(texture, 0.8); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, body = ease(0.78, 0.6, y);
    const gun = ease(0.55, 0.62, x) * ease(0.54, 0.48, y), aerial = ease(0.34, 0.1, y) * ease(0.62, 0.56, x);
    p[0] += Math.sin(t * 6 + y * 6) * (0.01 + this.power * 0.01) * aerial - this.lunge * 0.05 * aerial;
    turn(p, 0.55, 0.48, (Math.sin(t * 0.9) * 0.03 - this.wind * 0.12) * gun);
    p[0] -= this.lunge * 0.05 * gun;
    p[1] += Math.sin(t * 24) * 0.0018 * (1 + this.power * 3) * body;
    turn(p, 0.4, 0.76, (-this.wind * 0.03 - this.lunge * 0.08 - this.hurt * 0.12) * body);
    p[0] -= (this.lunge * 0.03 + this.hurt * 0.05) * body;
  }
}

/** Keeps a lookout with a boot on a rock. Steadies himself, and shakes with every shot. */
export class Ranger extends Puppet {
  protected readonly mouth = [0.844, 0.267] as const;
  protected override readonly chest = [0.48, 0.42] as const;

  constructor(texture: Texture) { super(texture, 0.87); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, up = ease(0.66, 0.4, y), head = ease(0.32, 0.24, y) * ease(0.72, 0.64, x);
    const gun = ease(0.68, 0.74, x) * ease(0.5, 0.42, y);
    turn(p, 0.46, 0.3, (Math.sin(t * 0.8) * 0.06 + this.lunge * 0.04) * head);
    turn(p, 0.68, 0.4, (Math.sin(t * 1.5) * 0.02 - this.wind * 0.08 + this.lunge * 0.05 * Math.sin(t * 45)) * gun);
    const breath = Math.sin(t * 2) * 0.006 + this.wind * 0.02;
    p[1] -= breath * up;
    p[0] += (x - 0.48) * breath * 2 * up;
    turn(p, 0.46, 0.64, (Math.sin(t * 1.1) * 0.014 - this.wind * 0.08 + this.lunge * (0.06 + 0.02 * Math.sin(t * 45)) - this.hurt * 0.2) * up);
  }
}

/** Looks from side to side over the sandbags, with a waving aerial. Ducks, then pops up. */
export class Soldier extends Puppet {
  protected readonly mouth = [0.65, 0.34] as const;
  protected override readonly chest = [0.49, 0.46] as const;

  constructor(texture: Texture) { super(texture, 0.87); }

  protected bend(p: [number, number]): void {
    const [x, y] = p, t = this.time, up = ease(0.7, 0.55, y), aerial = ease(0.4, 0.04, y) * ease(0.42, 0.36, x);
    const head = ease(0.4, 0.33, y) * ease(0.36, 0.42, x);
    p[0] += Math.sin(t * 3 + y * 5) * (0.025 + this.power * 0.02) * aerial - this.lunge * 0.04 * aerial;
    turn(p, 0.48, 0.4, (Math.sin(t * 0.9) * 0.05 - this.wind * 0.08) * head);
    p[0] += Math.sin(t * 0.9) * 0.012 * up;
    p[1] += (Math.sin(t * 1.9) * 0.006 + this.wind * 0.07 - this.lunge * 0.04) * up;
    turn(p, 0.48, 0.68, (Math.sin(t * 0.9 + 0.6) * 0.015 - this.wind * 0.04 + this.lunge * 0.1 - this.hurt * 0.22) * up);
  }
}
