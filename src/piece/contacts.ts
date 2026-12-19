import { positionPads } from './profiles';
import { fitTransform, padPosition, type Fit } from './solver';
import type { CalibrationConfig, PadId, PieceProfile, TouchPoint } from './types';

export interface PadContact {
  id: PadId;
  /** In px. Where it is touching, or where it should be. */
  x: number;
  y: number;
  touching: boolean;
}

export interface Contacts {
  /** Null until there are two touches to place the piece by. */
  pads: PadContact[] | null;
  touching: number;
  needed: number;
  /** Touches that are not pads, such as a palm. */
  others: TouchPoint[];
}

/**
 * Work out which pads are on the glass, even when some are missing. This is to
 * show the player only: it guesses, so nothing is tracked or measured with it.
 */
export function findContacts(
  touches: readonly TouchPoint[], profile: PieceProfile, cfg: CalibrationConfig, guessPxPerMm: number,
): Contacts {
  const pads = positionPads(profile);
  const pool = touches.slice(0, cfg.maxTouches);
  const needed = pads.length;

  for (let size = Math.min(pool.length, needed); size >= 2; size--) {
    let best: { score: number; fit: Fit; picked: (TouchPoint | null)[] } | null = null;
    const picked: (TouchPoint | null)[] = [];
    const visit = (left: number): void => {
      const at = picked.length;
      if (left > needed - at) return;
      if (at === needed) {
        const on = pads.filter((_, i) => picked[i]);
        const fit = fitTransform(on, picked.filter((t) => t !== null), true);
        if (fit.rms >= cfg.acquireMaxRmsMm || fit.scale < cfg.minPxPerMm || fit.scale > cfg.maxPxPerMm) return;
        // Two touches fit any pair of pads, so the likely size has to decide.
        const score = fit.rms + cfg.contactScaleWeightMm * Math.abs(Math.log(fit.scale / guessPxPerMm));
        if (!best || score < best.score) best = { score, fit, picked: picked.slice() };
        return;
      }
      if (left > 0) {
        for (const t of pool) {
          if (picked.includes(t)) continue;
          picked.push(t);
          visit(left - 1);
          picked.pop();
        }
      }
      picked.push(null);
      visit(left);
      picked.pop();
    };
    visit(size);
    const found = best as { fit: Fit; picked: (TouchPoint | null)[] } | null;
    if (!found) continue;
    const { fit } = found;
    return {
      pads: pads.map((pad, i) => {
        const t = found.picked[i];
        const p = t ?? padPosition({ x: pad.x * fit.scale, y: pad.y * fit.scale }, fit);
        return { id: pad.id, x: p.x, y: p.y, touching: !!t };
      }),
      touching: size,
      needed,
      others: pool.filter((t) => !found.picked.includes(t)),
    };
  }
  return { pads: null, touching: Math.min(pool.length, 1), needed, others: pool.slice(1) };
}
