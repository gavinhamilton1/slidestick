import { Slide, Turn, type Point } from '../deck/reader';
import type { TouchFrame } from '../piece';
import { DRIVE } from './config';

const P = DRIVE.piece, R = DRIVE.reading;

/** Reverse, neutral or forward. In forward and reverse the car goes by itself. */
export type Gear = -1 | 0 | 1;
export const GEARS = [-1, 0, 1] as const;

/** What the driver is doing, however they are doing it. */
export interface Driving {
  /** A hand is on the wheel. */
  holding: boolean;
  /** From -1, all the way left, to 1. */
  steer: number;
  gear: Gear;
  /** From 0, off, to 1. */
  handbrake: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** How far the front wheels go for a turn of the steering wheel, both from -1 to 1. */
export function steerFor(angle: number): number {
  const a = clamp((Math.abs(angle) - R.dead) / (P.lock - R.dead), 0, 1);
  return a === 0 ? 0 : Math.sign(angle) * a ** R.curve;
}

export function handbrakeFor(level: number): number {
  return clamp((1 - level - R.brakeDead) / (R.brakeFull - R.brakeDead), 0, 1);
}

/** Where a gear is on its slider, from 0 to 1. */
export const gearLevel = (gear: number): number => (gear + 1) / 2;

/** The middle of each control, in mm from the top left of the screen. */
export interface Places { wheel: Point; gear: Point; brake: Point }

/**
 * Reads the driving tapbit, which has a contact for each control, so it never needs more than 3 touches.
 *
 * The one under the wheel is at the top when it points straight ahead, so where it is says how far the wheel
 * has been turned, and nothing drifts. That only works because the wheel stops before it gets to the bottom.
 */
export class DriveReader {
  /** Radians, clockwise from straight ahead. */
  angle = 0;
  gear: Gear = 0;
  handbrake = 0;
  strays = 0;
  most = 0;
  readonly wheel: Turn;
  readonly gearSlide: Slide;
  readonly brakeSlide: Slide;
  private readonly all: readonly (Turn | Slide)[];
  private readonly stray = new Set<number>();
  private turnedBefore = 0;
  private lostAt = -Infinity;

  /** With `fingers`, the controls are only drawn on the screen. */
  constructor(private readonly places: Places, private readonly pxPerMm: number, private readonly fingers = false) {
    this.wheel = new Turn({ ...P.wheel, ...places.wheel }, fingers);
    // A finger goes straight to a gear or a handbrake position, the same as the contact under a printed slider.
    this.gearSlide = new Slide({ ...P.gear, ...places.gear }, false);
    this.brakeSlide = new Slide({ ...P.brake, ...places.brake }, false);
    this.gearSlide.level = gearLevel(this.gear);
    this.brakeSlide.level = 1;
    this.all = [this.wheel, this.gearSlide, this.brakeSlide];
  }

  handleFrame(f: TouchFrame): void {
    const now = new Set(f.touches.map((p) => p.id));
    this.most = Math.max(this.most, now.size);
    for (const c of this.all) {
      if (c.id === null || now.has(c.id)) continue;
      c.up(f.t);
      if (c === this.wheel) this.lostAt = f.t;
    }
    for (const id of this.stray) if (!now.has(id)) this.stray.delete(id);
    for (const p of f.touches) {
      if (this.stray.has(p.id)) continue;
      const at = { x: p.x / this.pxPerMm, y: p.y / this.pxPerMm };
      let c = this.all.find((k) => k.id === p.id);
      if (!c) {
        c = this.all.find((k) => k.covers(at));
        if (!c || c.held) { this.stray.add(p.id); this.strays++; continue; }
        c.down(p, at, f.t, true);
      }
      c.move(at);
    }
    this.read();
  }

  /** Lets go of everything, such as when the game is paused. The gear stays where it is. */
  letGo(t: number): void {
    this.handleFrame({ t, kind: 'cancel', touches: [], changed: [] });
    this.lostAt = -Infinity;
  }

  /** Puts it in a gear, for the keyboard. */
  setGear(gear: Gear): void {
    this.gear = gear;
    if (!this.gearSlide.held) this.gearSlide.level = gearLevel(this.gear);
  }

  /** A hand is on the wheel, or was a moment ago. */
  holding(t: number): boolean { return this.wheel.held || t - this.lostAt <= R.gapMs; }

  /** A wheel drawn on the screen goes back to the middle. A printed one stays where it was left. */
  settle(t: number, dt: number): void {
    if (this.fingers && !this.holding(t)) this.angle *= Math.exp(-dt / R.centreS);
  }

  private read(): void {
    const w = this.wheel;
    if (w.held && w.at) {
      if (this.fingers) this.angle += ((w.turned - this.turnedBefore) * Math.PI) / 180;
      else {
        const mid = w.measured ?? this.places.wheel;
        this.angle = Math.atan2(w.at.x - mid.x, mid.y - w.at.y);
      }
      this.angle = clamp(this.angle, -P.lock, P.lock);
    }
    this.turnedBefore = w.turned;
    // It has to be a bit more than halfway to the next place, and wherever it is let go it drops into the nearest.
    const g = this.gearSlide, wants = g.level * 2 - 1;
    if (g.held) { if (Math.abs(wants - this.gear) > 0.5 + R.gearSlack) this.gear = (Math.round(g.level * 2) - 1) as Gear; }
    else g.level = gearLevel(this.gear);
    // A spring takes the handbrake off, and the screen can't see it once it has been let go in any case.
    const b = this.brakeSlide;
    if (!b.held) b.level = 1;
    this.handbrake = handbrakeFor(b.level);
  }
}

/** Puts the keyboard together with the wheel and sliders. */
export class Driver {
  private steer = 0;
  readonly keys = new Set<string>();

  update(reader: DriveReader, t: number, dt: number): Driving {
    const K = DRIVE.keys, on = (...k: string[]) => k.some((n) => this.keys.has(n));
    const side = Number(on('arrowright', 'd')) - Number(on('arrowleft', 'a'));
    const wants = side * K.most, step = (side && Math.sign(side) !== -Math.sign(this.steer) ? K.steerPerS : K.centrePerS) * dt;
    this.steer += clamp(wants - this.steer, -step, step);
    reader.settle(t, dt);
    const hands = steerFor(reader.angle), holding = reader.holding(t);
    return {
      holding,
      steer: holding || Math.abs(hands) > Math.abs(this.steer) ? hands : this.steer,
      gear: reader.gear,
      handbrake: Math.max(reader.handbrake, on(' ') ? 1 : 0),
    };
  }
}
