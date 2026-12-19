import { CONFIG } from '../config';
import type { Departure, DepartureTrial, LossReport, TrialKind } from '../piece';

const KINDS: TrialKind[] = ['release', 'lift'];

/** Walks the user through 10 releases, then 10 lifts. */
export class LabelledTest {
  readonly trials: DepartureTrial[] = [];
  private steadySince: number | null = null;
  private ready = false;

  /** `onPrompt` is called each time a new action is asked for. */
  constructor(private readonly onPrompt: (t: number, label: TrialKind) => void) {}

  get finished(): boolean {
    return this.trials.length >= CONFIG.lab.trialsPerKind * KINDS.length;
  }

  private get label(): TrialKind {
    return KINDS[Math.floor(this.trials.length / CONFIG.lab.trialsPerKind)]!;
  }

  get prompt(): string {
    if (this.finished) return 'Test finished';
    const n = (this.trials.length % CONFIG.lab.trialsPerKind) + 1;
    const count = `${n} of ${CONFIG.lab.trialsPerKind}`;
    if (!this.ready) {
      const next = this.label === 'release' ? 'release' : 'lift';
      return `Hold the Slidestick on the screen. Next: ${next} ${count}`;
    }
    return this.label === 'release'
      ? `RELEASE ${count}: let go, leave it on the glass`
      : `LIFT ${count}: pick it up off the glass`;
  }

  /** `steady` means enough pads are down to time them leaving. */
  update(t: number, steady: boolean): void {
    if (this.finished || this.ready) return;
    if (!steady) {
      this.steadySince = null;
      return;
    }
    this.steadySince ??= t;
    if (t - this.steadySince < CONFIG.lab.trialSettleMs) return;
    this.ready = true;
    this.onPrompt(t, this.label);
  }

  /** Anything before the prompt is ignored, because nothing was asked for yet. */
  add(departure: Departure, report: LossReport | null): void {
    if (!this.ready || this.finished) return;
    this.trials.push({ label: this.label, departure, report });
    this.ready = false;
    this.steadySince = null;
  }
}
