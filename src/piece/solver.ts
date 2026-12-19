import { positionPads } from './profiles';
import type { PadDef, PadId, PieceProfile, Point, Pose, SolverConfig, TouchPoint } from './types';

const TAU = Math.PI * 2;

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(a: number): number {
  const r = a - TAU * Math.ceil((a - Math.PI) / TAU);
  return r;
}

export interface Fit extends Pose {
  rms: number;
  /** Best fit size of b relative to a. 1 when both are in the same units. */
  scale: number;
}

/**
 * Best rigid transform taking points `a` onto points `b`, without reflection.
 * With `fitScale` false the error is in the units of `b`. With it true, the
 * size is fitted too and the error is reported in the units of `a`.
 */
export function fitTransform(a: readonly Point[], b: readonly Point[], fitScale = false): Fit {
  const n = a.length;
  let ax = 0, ay = 0, bx = 0, by = 0;
  for (let i = 0; i < n; i++) {
    ax += a[i]!.x; ay += a[i]!.y;
    bx += b[i]!.x; by += b[i]!.y;
  }
  ax /= n; ay /= n; bx /= n; by /= n;

  let cross = 0, dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) {
    const px = a[i]!.x - ax, py = a[i]!.y - ay;
    const qx = b[i]!.x - bx, qy = b[i]!.y - by;
    cross += px * qy - py * qx;
    dot += px * qx + py * qy;
    aa += px * px + py * py;
    bb += qx * qx + qy * qy;
  }
  const heading = Math.atan2(cross, dot);
  const corr = Math.hypot(cross, dot);
  const scale = aa > 0 ? corr / aa : 1;
  const s = fitScale ? scale : 1;
  // Sum of |b - s R a|^2 expands to bb - 2 s corr + s^2 aa.
  let rms = Math.sqrt(Math.max(0, bb - 2 * s * corr + s * s * aa) / n);
  if (fitScale) rms = s > 0 ? rms / s : Infinity;

  const c = Math.cos(heading), sn = Math.sin(heading);
  return {
    x: bx - s * (c * ax - sn * ay),
    y: by - s * (sn * ax + c * ay),
    heading,
    rms,
    scale,
  };
}

/** Where a pad should be on screen for a given pose. */
export function padPosition(pad: Point, pose: Pose): Point {
  const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
  return { x: pose.x + c * pad.x - s * pad.y, y: pose.y + s * pad.x + c * pad.y };
}

export interface Assignment {
  fit: Fit;
  touchIds: Map<PadId, number>;
}

export interface MatchResult {
  accepted: boolean;
  reason: 'ok' | 'too-few-touches' | 'poor-fit' | 'ambiguous';
  best: Assignment | null;
  /** Error of the next best distinct assignment, or Infinity if none. */
  runnerUpRms: number;
}

export interface MatchOptions {
  /** For symmetric pieces, prefer the equivalent heading closest to this. */
  referenceHeading?: number;
  /** Fit the size as well. Used for calibration, with touches in px. */
  scaleRange?: { min: number; max: number };
}

const SYMMETRY_TIE = 1e-6;

/** Try every assignment of touches to the position pads and judge the best. */
export function matchTouches(
  touches: readonly TouchPoint[],
  profile: PieceProfile,
  cfg: SolverConfig,
  options: MatchOptions = {},
): MatchResult {
  const pads = positionPads(profile);
  const pool = touches.slice(0, cfg.maxTouches);
  if (pool.length < pads.length) {
    return { accepted: false, reason: 'too-few-touches', best: null, runnerUpRms: Infinity };
  }

  const { scaleRange } = options;
  const picked: TouchPoint[] = [];
  const used = new Array<boolean>(pool.length).fill(false);
  const found: { fit: Fit; picked: TouchPoint[] }[] = [];

  const visit = (): void => {
    if (picked.length === pads.length) {
      const fit = fitTransform(pads, picked, scaleRange !== undefined);
      if (scaleRange && (fit.scale < scaleRange.min || fit.scale > scaleRange.max)) return;
      found.push({ fit, picked: picked.slice() });
      return;
    }
    for (let i = 0; i < pool.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      picked.push(pool[i]!);
      visit();
      picked.pop();
      used[i] = false;
    }
  };
  visit();
  if (found.length === 0) {
    return { accepted: false, reason: 'poor-fit', best: null, runnerUpRms: Infinity };
  }

  found.sort((p, q) => p.fit.rms - q.fit.rms);
  let best = found[0]!;
  const unique = profile.symmetryDeg >= 360;
  if (!unique) {
    // Rotated copies fit equally well. Take the one nearest the reference.
    const ref = options.referenceHeading ?? 0;
    const offset = (f: Fit) => Math.abs(wrapAngle(f.heading - ref));
    const limit = best.fit.rms + SYMMETRY_TIE;
    for (const f of found) {
      if (f.fit.rms > limit) break;
      if (offset(f.fit) < offset(best.fit)) best = f;
    }
  }
  const runnerUpRms = found[1]?.fit.rms ?? Infinity;

  let reason: MatchResult['reason'] = 'ok';
  if (best.fit.rms >= cfg.acquireMaxRmsMm) reason = 'poor-fit';
  else if (unique && runnerUpRms - best.fit.rms < cfg.acquireMarginMm) reason = 'ambiguous';

  const touchIds = new Map<PadId, number>();
  pads.forEach((pad: PadDef, i) => touchIds.set(pad.id, best.picked[i]!.id));
  return { accepted: reason === 'ok', reason, best: { fit: best.fit, touchIds }, runnerUpRms };
}
