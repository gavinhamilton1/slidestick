import type { TrialKind } from './recorder';
import type { LossReport } from './tracker';

/** One labelled release or lift. */
export interface Trial {
  label: TrialKind;
  report: LossReport;
}

/** Would this trial be classified correctly with the given threshold? */
export function isCorrect(trial: Trial, liftGapMs: number): boolean {
  const { reason, gapMs, decision } = trial.report;
  // Only the gap rule depends on the threshold. Other outcomes are fixed.
  const lifted = reason === 'gap' && gapMs !== null
    ? gapMs > 0 && gapMs >= liftGapMs
    : decision === 'LIFTED';
  return lifted === (trial.label === 'lift');
}

export function accuracy(trials: readonly Trial[], liftGapMs: number): number {
  if (trials.length === 0) return 0;
  return trials.filter((t) => isCorrect(t, liftGapMs)).length / trials.length;
}

/**
 * The threshold with the best accuracy. Where a range of values ties, take the
 * middle of the widest one, so it is as far as possible from both kinds.
 */
export function bestThreshold(
  values: readonly number[], accuracyAt: (ms: number) => number, range: { min: number; max: number },
): { thresholdMs: number; accuracy: number } {
  const inside = values.filter((v) => v > range.min && v < range.max);
  const edges = [...new Set([range.min, ...inside, range.max])].sort((a, b) => a - b);

  const spans: { from: number; to: number; acc: number }[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const from = edges[i]!, to = edges[i + 1]!;
    const acc = accuracyAt((from + to) / 2);
    const last = spans.at(-1);
    if (last && last.acc === acc) last.to = to;
    else spans.push({ from, to, acc });
  }
  let best = spans[0]!;
  for (const s of spans) {
    if (s.acc > best.acc || (s.acc === best.acc && s.to - s.from > best.to - best.from)) best = s;
  }
  return { thresholdMs: Math.round((best.from + best.to) / 2), accuracy: best.acc };
}

export function suggestLiftGap(
  trials: readonly Trial[], range: { min: number; max: number },
): { liftGapMs: number; accuracy: number } {
  const gaps = trials.map((t) => t.report.gapMs).filter((g): g is number => g !== null);
  const best = bestThreshold(gaps, (ms) => accuracy(trials, ms), range);
  return { liftGapMs: best.thresholdMs, accuracy: best.accuracy };
}
