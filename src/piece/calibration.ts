import { matchTouches } from './solver';
import type { CalibrationConfig, PieceProfile, TouchPoint } from './types';

export type CalibrationStatus =
  | { phase: 'waiting'; message: 'place' | 'poor-fit' | 'ambiguous' }
  | { phase: 'holding'; progress: number }
  | { phase: 'done'; pxPerMm: number; errorMm: number };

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
      };
    }
    return this.status;
  }
}
