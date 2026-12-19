import type { OneEuroConfig } from './types';

function alpha(cutoffHz: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dt);
}

/**
 * One Euro filter over one or more channels. The channels share a cutoff set
 * by their combined speed, so a diagonal move is not bent towards one axis.
 *
 * Extension: with 1 mm of noise per pad, no setting of the plain filter keeps a
 * still heading within 1 degree and also lags by less than 30 ms. Two terms fix
 * that. Speeds under a noise floor do not open the filter, and if the output
 * trails the input by more than noise can explain, it opens until it catches up.
 * That bounds the error in slow turns, where the speed term alone is too weak.
 */
export class OneEuroFilter {
  readonly value: number[];
  private readonly raw: number[];
  private readonly velocity: number[];
  private readonly trail: number[];

  constructor(private readonly cfg: OneEuroConfig, channels: number) {
    this.value = new Array<number>(channels).fill(0);
    this.raw = new Array<number>(channels).fill(0);
    this.velocity = new Array<number>(channels).fill(0);
    this.trail = new Array<number>(channels).fill(0);
  }

  reset(...input: number[]): void {
    for (let i = 0; i < this.value.length; i++) {
      this.value[i] = this.raw[i] = input[i]!;
      this.velocity[i] = 0;
      this.trail[i] = 0;
    }
  }

  /** `dt` is in seconds and must be positive. */
  step(dt: number, ...input: number[]): void {
    const { cfg } = this;
    const ad = alpha(cfg.derivativeCutoffHz, dt);
    const at = cfg.trailGain > 0 ? alpha(cfg.trailCutoffHz, dt) : 0;
    let speedSq = 0, trailSq = 0;
    for (let i = 0; i < this.value.length; i++) {
      const v = (input[i]! - this.raw[i]!) / dt;
      this.velocity[i]! += ad * (v - this.velocity[i]!);
      this.trail[i]! += at * (input[i]! - this.value[i]! - this.trail[i]!);
      this.raw[i] = input[i]!;
      speedSq += this.velocity[i]! ** 2;
      trailSq += this.trail[i]! ** 2;
    }
    const a = alpha(
      cfg.minCutoffHz
        + cfg.beta * Math.max(0, Math.sqrt(speedSq) - cfg.speedFloor)
        + cfg.trailGain * Math.max(0, Math.sqrt(trailSq) - cfg.trailFloor),
      dt,
    );
    for (let i = 0; i < this.value.length; i++) {
      this.value[i]! += a * (input[i]! - this.value[i]!);
    }
  }
}
