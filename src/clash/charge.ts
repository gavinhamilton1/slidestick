import { CONFIG } from '../config';
import type { Pick } from '../showdown/world';

const C = CONFIG.clash;

/** The two charge rings, which fill while a piece is held still in a box. */
export class Charge {
  /** From 0 to 1, and what each side is charging. */
  readonly level: [number, number] = [0, 0];
  readonly who: [Pick | null, Pick | null] = [null, null];
  private readonly gone: [number, number] = [0, 0]; // seconds since it was last held

  /** Say what each side is holding. True once both are full. */
  hold(dt: number, held: readonly [Pick | null, Pick | null]): boolean {
    for (const side of [0, 1] as const) {
      const now = held[side], was = this.who[side];
      if (now) {
        // Another piece or another box starts again.
        if (!was || was.id !== now.id || was.box !== now.box) this.level[side] = 0;
        this.who[side] = now;
        this.gone[side] = 0;
        this.level[side] = Math.min(1, this.level[side] + dt / C.chargeS);
        continue;
      }
      this.gone[side] += dt;
      if (this.gone[side] <= C.graceS) continue;
      this.level[side] = Math.max(0, this.level[side] - dt / C.leakS);
      if (this.level[side] === 0) this.who[side] = null;
    }
    return this.full(0) && this.full(1);
  }

  /** Adding up small steps can stop a hair short. */
  full(side: 0 | 1): boolean { return this.level[side] > 1 - 1e-9; }

  clear(): void {
    this.level.fill(0);
    this.who.fill(null);
    this.gone.fill(0);
  }
}
