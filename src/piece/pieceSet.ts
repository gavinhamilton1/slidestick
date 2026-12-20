import { clusterTouches, SplitTracker } from './pair';
import { matchTouches, padPosition } from './solver';
import { PieceTracker } from './tracker';
import type {
  PieceProfile, SolverConfig, TouchFrame, TouchPoint, TrackerConfig,
} from './types';

export interface PieceSetConfig {
  /** Loose touches this close together are treated as one group. */
  clusterMm: number;
  /** Frames averaged before deciding which piece it is. */
  minFrames: number;
  maxFrames: number;
  /** Let go of the touches if the piece isn't being tracked after this long. */
  claimMs: number;
}

/**
 * Which piece do these touches (in mm) belong to? It has to fit one layout
 * clearly better than every other, so if in doubt it says nothing.
 */
export function identifyPiece(
  touches: readonly TouchPoint[], profiles: readonly PieceProfile[], cfg: SolverConfig,
): { index: number; touchIds: number[]; rms: number } | null {
  const matches = profiles.map((p) => matchTouches(touches, p, cfg));
  const order = matches.map((_, i) => i).filter((i) => matches[i]!.accepted)
    .sort((a, b) => matches[a]!.best!.fit.rms - matches[b]!.best!.fit.rms);
  for (const index of order) {
    const best = matches[index]!.best!;
    const touchIds = [...best.touchIds.values()];
    const ours = touches.filter((t) => touchIds.includes(t.id));
    const limit = best.fit.rms + cfg.acquireMarginMm;
    const clear = profiles.every((p, i) => {
      if (i === index) return true;
      // The same touches read as another piece, then any that overlap with them.
      if ((matchTouches(ours, p, cfg).best?.fit.rms ?? Infinity) < limit) return false;
      const other = matches[i]!.best;
      return !other || other.fit.rms >= limit
        || ![...other.touchIds.values()].some((id) => touchIds.includes(id));
    });
    if (clear) return { index, touchIds, rms: best.fit.rms };
  }
  return null;
}

/**
 * Tracks several different pieces on one screen, one of each, and works out
 * which is which from where their pads are. Each piece has its own ordinary
 * tracker, in the same order as the profiles.
 *
 * The screen only sees a piece while someone is holding it. After it is let go,
 * its tracker says RELEASED and keeps its last position, so a game can leave it
 * where it was until it is picked up again.
 */
export class PieceSetTracker extends SplitTracker<PieceTracker, readonly PieceTracker[]> {
  private touches: TouchPoint[] = [];
  private claims = new Map<number, { index: number; t: number }>(); // by touch id
  private samples = new Map<string, TouchPoint[][]>(); // mm, by the ids in the group
  private lastFrameT = -Infinity;
  private closest: { index: number; rms: number }[] = [];

  constructor(
    readonly profiles: readonly PieceProfile[], private readonly cfg: TrackerConfig,
    private readonly set: PieceSetConfig, private pxPerMm: number,
  ) {
    super(profiles.map((p) => new PieceTracker(p, cfg, pxPerMm)));
  }

  /** The best fits for touches that can't be told apart, closest first. */
  get unsure(): readonly { index: number; rms: number }[] {
    return this.closest;
  }

  override handleFrame(frame: TouchFrame): void {
    this.touches = frame.touches;
    this.lastFrameT = frame.t;
    super.handleFrame(frame);
  }

  override tick(t: number): void {
    super.tick(t);
    // A piece that is put down and held still sends one event, so count quiet
    // time as more frames of the same touches.
    if (this.samples.size > 0 && t - this.lastFrameT > this.cfg.idleRefeedMs) {
      this.handleFrame({ t, kind: 'move', touches: this.touches, changed: [] });
    }
  }

  protected sort(touches: readonly TouchPoint[], t: number): TouchPoint[][] {
    this.dropClaims(touches, t);
    const groups: TouchPoint[][] = this.trackers.map(() => []);
    const loose: TouchPoint[] = [];
    for (const p of touches) {
      const index = this.claims.get(p.id)?.index ?? this.missingPadOf(p);
      if (index === null) loose.push(p);
      else groups[index]!.push(p);
    }

    const samples = new Map<string, TouchPoint[][]>();
    this.closest = [];
    for (const cluster of clusterTouches(loose, this.set.clusterMm * this.pxPerMm)) {
      for (const { index, ids } of this.identify(cluster, samples)) {
        for (const p of cluster) {
          if (!ids.includes(p.id)) continue;
          this.claims.set(p.id, { index, t });
          groups[index]!.push(p);
        }
      }
    }
    this.samples = samples;
    return groups;
  }

  private dropClaims(touches: readonly TouchPoint[], t: number): void {
    const down = new Set(touches.map((p) => p.id));
    for (const [id, claim] of [...this.claims]) {
      const waiting = this.trackers[claim.index]!.state.status !== 'TRACKING';
      if (!down.has(id) || (waiting && t - claim.t > this.set.claimMs)) this.claims.delete(id);
    }
  }

  /** A new touch where a tracked piece is missing a pad, such as its trigger. */
  private missingPadOf(p: TouchPoint): number | null {
    const x = p.x / this.pxPerMm, y = p.y / this.pxPerMm;
    let best: number | null = null;
    let bestDist = this.cfg.padMatchMm;
    this.trackers.forEach((tracker, index) => {
      if (tracker.state.status !== 'TRACKING') return;
      const { touchIds, rawPose } = tracker.debug;
      for (const pad of this.profiles[index]!.pads) {
        const held = touchIds.get(pad.id);
        if (held !== undefined && held !== p.id) continue;
        const at = padPosition(pad, rawPose);
        const d = held === p.id ? 0 : Math.hypot(x - at.x, y - at.y);
        if (d <= bestDist) { bestDist = d; best = index; }
      }
    });
    return best;
  }

  /** Average a few frames of a group, then look for pieces in it. */
  private identify(
    cluster: TouchPoint[], samples: Map<string, TouchPoint[][]>,
  ): { index: number; ids: number[] }[] {
    if (cluster.length < 4) return [];
    const key = cluster.map((p) => p.id).join();
    const frames = [...(this.samples.get(key) ?? []), cluster.map((p) => ({
      id: p.id, x: p.x / this.pxPerMm, y: p.y / this.pxPerMm,
    }))].slice(-this.set.maxFrames);
    if (frames.length < this.set.minFrames) {
      samples.set(key, frames);
      return [];
    }
    let left = cluster.map(({ id }, i) => ({
      id,
      x: frames.reduce((sum, f) => sum + f[i]!.x, 0) / frames.length,
      y: frames.reduce((sum, f) => sum + f[i]!.y, 0) / frames.length,
    }));
    const found: { index: number; ids: number[] }[] = [];
    for (;;) {
      const match = identifyPiece(left, this.profiles, this.cfg);
      // There is only one of each, so a second copy can't be right.
      if (!match || this.trackers[match.index]!.state.status === 'TRACKING'
        || found.some((f) => f.index === match.index)) break;
      found.push({ index: match.index, ids: match.touchIds });
      left = left.filter((p) => !match.touchIds.includes(p.id));
    }
    if (found.length === 0) {
      samples.set(key, frames);
      this.closest = this.profiles
        .map((p, index) => ({ index, rms: matchTouches(left, p, this.cfg).best?.fit.rms ?? Infinity }))
        .sort((a, b) => a.rms - b.rms);
    }
    return found;
  }
}
