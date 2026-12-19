import { PROFILES } from './profiles';
import { matchTouches, padPosition } from './solver';
import type { CalibrationConfig, PieceProfile, TouchPoint } from './types';

export type CalibrationStatus =
  | { phase: 'waiting'; message: 'place' | 'poor-fit' | 'ambiguous'; mismatch?: Mismatch }
  | { phase: 'holding'; progress: number }
  | { phase: 'done'; pxPerMm: number; errorMm: number };

/** What a rejected set of touches looked like, so the player can be told. */
export interface Mismatch {
  touches: number;
  /** Error against the chosen piece, or null if nothing came close. */
  errorMm: number | null;
  /** Another piece that fits clearly better. */
  looksLike: PieceProfile | null;
  /** The outer pads fit, with nothing touching at the centre. */
  centreMissing: boolean;
}

/** Explain a failed match. It never changes what is accepted. */
export function explainMismatch(
  touches: readonly TouchPoint[], profile: PieceProfile, cfg: CalibrationConfig,
): Mismatch {
  const options = { scaleRange: { min: cfg.minPxPerMm, max: cfg.maxPxPerMm } };
  const errorMm = matchTouches(touches, profile, cfg, options).best?.fit.rms ?? null;

  let looksLike: PieceProfile | null = null;
  for (const other of Object.values(PROFILES)) {
    if (other.id === profile.id) continue;
    const m = matchTouches(touches, other, cfg, options);
    if (m.accepted && m.best!.fit.rms + cfg.otherPieceMarginMm < (errorMm ?? Infinity)) looksLike = other;
  }

  const outer = { ...profile, symmetryDeg: 120, pads: profile.pads.filter((p) => p.kind === 'rigid') };
  const ring = matchTouches(touches, outer, cfg, options);
  let centreMissing = false;
  if (!looksLike && ring.best && ring.best.fit.rms < cfg.outerPadsMaxRmsMm) {
    const { fit } = ring.best;
    const centre = padPosition({ x: 0, y: 0 }, fit);
    centreMissing = touches.every(
      (t) => Math.hypot(t.x - centre.x, t.y - centre.y) > cfg.centreReachMm * fit.scale,
    );
  }
  return { touches: touches.length, errorMm, looksLike, centreMissing };
}

/**
 * Finds the screen's px per mm from a piece held still. Positions are averaged
 * over the hold, then the layout is fitted with its size left free.
 */
export class Calibrator {
  status: CalibrationStatus = { phase: 'waiting', message: 'place' };
  private since = 0;
  private samples = 0;
  private ids = '';
  private first: TouchPoint[] = [];
  private sums: TouchPoint[] = [];

  constructor(private readonly profile: PieceProfile, private readonly cfg: CalibrationConfig) {}

  /** Call once per animation frame with the latest touches, in px. */
  update(now: number, touches: readonly TouchPoint[]): CalibrationStatus {
    if (this.status.phase === 'done') return this.status;
    const needed = this.profile.pads.filter((p) => p.kind !== 'trigger').length;
    if (touches.length < needed) {
      this.ids = '';
      // Keep an error on screen until the next attempt starts.
      if (this.status.phase === 'holding') this.status = { phase: 'waiting', message: 'place' };
      return this.status;
    }

    const ids = touches.map((p) => p.id).join();
    const moved = ids !== this.ids || touches.some((p, i) => {
      const f = this.first[i]!;
      return Math.hypot(p.x - f.x, p.y - f.y) > this.cfg.stillPx;
    });
    if (moved) {
      this.ids = ids;
      this.since = now;
      this.samples = 0;
      this.first = touches.map((p) => ({ ...p }));
      this.sums = touches.map((p) => ({ id: p.id, x: 0, y: 0 }));
    }
    touches.forEach((p, i) => {
      this.sums[i]!.x += p.x;
      this.sums[i]!.y += p.y;
    });
    this.samples++;

    const held = now - this.since;
    if (held < this.cfg.holdMs) {
      this.status = { phase: 'holding', progress: held / this.cfg.holdMs };
      return this.status;
    }

    const mean = this.sums.map((p) => ({
      id: p.id, x: p.x / this.samples, y: p.y / this.samples,
    }));
    const match = matchTouches(mean, this.profile, this.cfg, {
      scaleRange: { min: this.cfg.minPxPerMm, max: this.cfg.maxPxPerMm },
    });
    if (match.accepted && match.best) {
      const { scale, rms } = match.best.fit;
      this.status = { phase: 'done', pxPerMm: scale, errorMm: rms };
    } else {
      this.ids = ''; // start again
      this.status = {
        phase: 'waiting', message: match.reason === 'ambiguous' ? 'ambiguous' : 'poor-fit',
        mismatch: explainMismatch(mean, this.profile, this.cfg),
      };
    }
    return this.status;
  }
}
