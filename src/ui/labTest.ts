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

/** Guesses what the user did, then asks whether it was right. */
export class GuessTest {
  readonly trials: DepartureTrial[] = [];
  private readonly guesses: TrialKind[] = [];
  private waiting: { guess: TrialKind; departure: Departure; report: LossReport | null } | null = null;

  /** There is a guess on screen that the user hasn't marked yet. */
  get pending(): boolean {
    return this.waiting !== null;
  }

  get prompt(): string {
    if (!this.waiting) return 'Hold the Slidestick on the screen, then lift it or let go';
    const did = this.waiting.guess === 'lift' ? 'LIFTED it' : 'LET GO';
    return `I think you ${did}. Tap Right or Wrong`;
  }

  get score(): string {
    if (this.trials.length === 0) return 'No guesses marked yet';
    const of = (label: TrialKind) => {
      const all = this.trials.map((t, i) => ({ label: t.label, guess: this.guesses[i] }))
        .filter((t) => t.label === label);
      return { all: all.length, right: all.filter((t) => t.guess === label).length };
    };
    const lift = of('lift'), release = of('release');
    return `${lift.right + release.right} of ${this.trials.length} right: `
      + `lifts ${lift.right} of ${lift.all}, releases ${release.right} of ${release.all}`;
  }

  add(guess: TrialKind, departure: Departure, report: LossReport | null): void {
    this.waiting ??= { guess, departure, report };
  }

  /** Returns what the user really did, or null if there was nothing to mark. */
  mark(right: boolean): DepartureTrial | null {
    if (!this.waiting) return null;
    const { guess, departure, report } = this.waiting;
    const other = guess === 'lift' ? 'release' : 'lift';
    const trial: DepartureTrial = { label: right ? guess : other, departure, report };
    this.trials.push(trial);
    this.guesses.push(guess);
    this.waiting = null;
    return trial;
  }
}
