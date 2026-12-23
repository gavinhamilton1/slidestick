import { CONFIG } from '../config';
import type { SlideName, TurnName } from './reader';
import type { Playing, Values } from './world';

const G = CONFIG.deck.game;
export type Held = Record<TurnName | SlideName, boolean>;

/**
 * One control's effect on the sound. It moves with the control while it is held, from wherever the
 * sound was, and drifts back once it is let go. So a slider that was left at the wrong end never spoils the music.
 */
class Follower {
  private anchor: { v: number; at: number } | null = null;
  constructor(public now: number) {}

  update(dt: number, held: boolean, v: number, rest: number, turn: boolean): void {
    if (!held) {
      this.anchor = null;
      this.now += (rest - this.now) * (1 - Math.exp(-dt / G.easeS));
      return;
    }
    this.anchor ??= { v, at: this.now };
    const { v: from, at } = this.anchor, by = v - from;
    if (turn) this.now = Math.min(1, Math.max(-1, at + by / G.fullTurnDeg));
    // All of the slider that is left covers all of the sound that is left.
    else if (by >= 0) this.now = from > 0.99 ? at : at + ((1 - at) * by) / (1 - from);
    else this.now = from < 0.01 ? at : at + (at * by) / from;
  }
}

/** Turns what the player is doing into what should be heard. */
export class Mixer {
  /** 0 is all of the first track and 1 is all of the second. */
  private readonly crossed = new Follower(0);
  private readonly loud = new Follower(1);
  private readonly filtered = new Follower(0);
  private readonly gained = new Follower(0);
  private restMix = 0;
  private handed = false;
  private restVolume = 1;
  private lastPlatter: number | null = null;
  /** Speed of the platter, where 1 is a record playing normally and less than 0 is backwards. */
  scratch = 0;

  get mix(): number { return this.crossed.now; }
  get volume(): number { return this.loud.now; }
  get filter(): number { return this.filtered.now; }
  get gain(): number { return this.gained.now; }

  /** A slide has finished, well or badly, so the music goes where it was meant to. */
  finished(n: Playing): void {
    if (n.control === 'cross') this.restMix = n.dir > 0 ? 1 : 0;
    if (n.control === 'volume') this.restVolume = n.dir > 0 ? 1 : G.quietVolume;
  }

  /** On easy nobody has to move the crossfader, so it moves by itself, once. */
  handOver(): void {
    if (!this.handed) this.restMix = 1;
    this.handed = true;
  }

  update(dt: number, v: Values, held: Held): void {
    this.crossed.update(dt, held.cross, v.cross, this.restMix, false);
    this.loud.update(dt, held.volume, v.volume, this.restVolume, false);
    this.filtered.update(dt, held.filter, v.filter, 0, true);
    this.gained.update(dt, held.gain, v.gain, 0, true);
    const by = held.platter && this.lastPlatter !== null ? v.platter - this.lastPlatter : 0;
    this.lastPlatter = held.platter ? v.platter : null;
    const speed = dt > 0 ? by / dt / G.scratchDegPerS : 0;
    this.scratch += (speed - this.scratch) * (1 - Math.exp(-dt / 0.03));
  }
}
