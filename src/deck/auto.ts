import { CONFIG } from '../config';
import { PADS } from './reader';
import type { Held } from './mixer';
import type { DeckWorld, Values } from './world';

const G = CONFIG.deck.game;

/** Plays by itself, for testing and for taking pictures. */
export class AutoPlayer {
  readonly values: Values = { platter: 0, gain: 0, filter: 0, cross: 0, volume: 1 };
  held: Held = { platter: false, gain: false, filter: false, cross: false, volume: false };

  update(dt: number, time: number, world: DeckWorld, hit: (pad: (typeof PADS)[number]) => void): void {
    this.held = { platter: false, gain: false, filter: false, cross: false, volume: false };
    for (const n of world.notes) {
      if (n.state === 'done') continue;
      if (world.startS(n) - G.earlyS > time) break;
      if (n.kind === 'tap') { if (time >= world.startS(n)) hit(n.control as (typeof PADS)[number]); continue; }
      if (n.state !== 'active' || time > world.endS(n)) continue;
      const k = n.control as keyof Values, share = dt / (n.length * world.beatS);
      this.held[k] = true;
      if (n.kind === 'scratch') this.values.platter += Math.sin((time / world.beatS) * Math.PI * 2) * 500 * dt;
      else if (n.kind === 'turn') this.values[k] += n.dir * share * G.turnDeg * 1.2;
      else this.values[k] = Math.min(1, Math.max(0, this.values[k] + n.dir * share * 1.2));
    }
  }
}
