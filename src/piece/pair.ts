import { FrameEmitter } from './emitter';
import type { PieceSimulator } from './simulator';
import { PieceTracker } from './tracker';
import type {
  ControllerTracker, FrameSource, PieceProfile, TouchFrame, TouchPoint, TrackerConfig,
} from './types';

export interface PairConfig {
  /** A new touch this close to a tracked piece belongs to it. */
  reachMm: number;
  /** Loose touches this close together are treated as one piece. */
  clusterMm: number;
}

/**
 * Shares the touches on one screen between several trackers, such as one for
 * each player. How a touch finds its tracker is up to the subclass.
 */
export abstract class SplitTracker<
  T extends ControllerTracker, All extends readonly T[] = readonly [T, T],
> {
  private sent: TouchPoint[][];

  constructor(readonly trackers: All) {
    this.sent = trackers.map(() => []);
  }

  /** One group of touches for each tracker, in the same order. */
  protected abstract sort(touches: readonly TouchPoint[], t: number): TouchPoint[][];

  handleFrame(frame: TouchFrame): void {
    // Timeouts first, so a piece that has just been lost gives up its touches.
    this.tick(frame.t);
    const groups = this.sort(frame.touches, frame.t);
    this.trackers.forEach((tracker, side) => {
      const before = this.sent[side]!, now = groups[side]!;
      const lost = before.filter((p) => !now.some((q) => q.id === p.id)).map((p) => p.id);
      const added = now.filter((p) => !before.some((q) => q.id === p.id)).map((p) => p.id);
      const moved = now.some((p) => before.some((q) => q.id === p.id && (q.x !== p.x || q.y !== p.y)));
      this.sent[side] = now;
      // Stay quiet when only the other piece changed, or its events would
      // count as extra frames here.
      if (lost.length === 0 && added.length === 0 && !moved) return;
      const cancelled = frame.kind === 'cancel' && lost.length > 0;
      tracker.handleFrame({
        t: frame.t,
        kind: cancelled ? 'cancel' : lost.length > 0 ? 'end' : added.length > 0 ? 'start' : 'move',
        touches: now,
        changed: lost.length > 0 ? lost : added.length > 0 ? added : now.map((p) => p.id),
      });
    });
  }

  /** Forget every touch, so that the next frame counts as new. */
  protected forget(): void { this.sent = this.trackers.map(() => []); }

  tick(t: number): void {
    for (const tracker of this.trackers) tracker.tick(t);
  }
}

/** Group touches that are within `limit` px of another in the group. */
export function clusterTouches(points: readonly TouchPoint[], limit: number): TouchPoint[][] {
  const rest = [...points];
  const out: TouchPoint[][] = [];
  while (rest.length > 0) {
    const cluster = [rest.pop()!];
    for (let i = 0; i < cluster.length; i++) {
      const c = cluster[i]!;
      for (let j = rest.length - 1; j >= 0; j--) {
        if (Math.hypot(rest[j]!.x - c.x, rest[j]!.y - c.y) <= limit) cluster.push(...rest.splice(j, 1));
      }
    }
    // Keep a steady order, so nothing depends on how the search ran.
    out.push(cluster.sort((a, b) => a.id - b.id));
  }
  return out;
}

/**
 * Tracks two identical pieces, one at each end of an upright screen. The first is at the bottom.
 *
 * They look the same to the screen, so touches are sorted before they reach two
 * ordinary trackers. A piece keeps its touches while it is tracked, wherever it
 * goes. Loose touches are grouped, and each group goes to the side it is on.
 */
export class PairTracker extends SplitTracker<PieceTracker> {
  constructor(
    profile: PieceProfile, cfg: TrackerConfig, private readonly pair: PairConfig,
    private pxPerMm: number, private readonly heightPx: () => number,
  ) {
    super([new PieceTracker(profile, cfg, pxPerMm), new PieceTracker(profile, cfg, pxPerMm)]);
  }

  setPxPerMm(pxPerMm: number): void {
    this.pxPerMm = pxPerMm;
    for (const t of this.trackers) t.setPxPerMm(pxPerMm);
    this.forget();
  }

  protected sort(touches: readonly TouchPoint[]): [TouchPoint[], TouchPoint[]] {
    const groups: [TouchPoint[], TouchPoint[]] = [[], []];
    const loose: TouchPoint[] = [];
    for (const p of touches) {
      const side = this.ownerOf(p);
      if (side === null) loose.push(p);
      else groups[side].push(p);
    }
    for (const cluster of clusterTouches(loose, this.pair.clusterMm * this.pxPerMm)) {
      const y = cluster.reduce((sum, p) => sum + p.y, 0) / cluster.length;
      groups[y > this.heightPx() / 2 ? 0 : 1].push(...cluster);
    }
    return groups;
  }

  private ownerOf(p: TouchPoint): 0 | 1 | null {
    let best: 0 | 1 | null = null;
    let bestDist = this.pair.reachMm;
    for (const side of [0, 1] as const) {
      const tracker = this.trackers[side];
      if (tracker.state.status !== 'TRACKING') continue;
      if ([...tracker.debug.touchIds.values()].includes(p.id)) return side;
      const { x, y } = tracker.debug.rawPose;
      const d = Math.hypot(p.x / this.pxPerMm - x, p.y / this.pxPerMm - y);
      if (d < bestDist) { bestDist = d; best = side; }
    }
    return best;
  }
}

const NEXT_IDS = 100_000;

/** Several simulated pieces on one screen, reported together as a browser would. */
export class PairSimulator<
  All extends readonly PieceSimulator[] = readonly [PieceSimulator, PieceSimulator],
> extends FrameEmitter implements FrameSource {
  private latest: TouchPoint[][];

  constructor(readonly sims: All) {
    super();
    this.latest = sims.map(() => []);
    sims.forEach((sim, side) => {
      const id = (n: number) => n + side * NEXT_IDS;
      sim.onFrame((f) => {
        this.latest[side] = f.touches.map((p) => ({ ...p, id: id(p.id) }));
        this.emit({ t: f.t, kind: f.kind, touches: this.latest.flat(), changed: f.changed.map(id) });
      });
    });
  }

  update(now: number): void {
    for (const sim of this.sims) sim.update(now);
  }

  dispose(): void {
    for (const sim of this.sims) sim.dispose();
    this.clearListeners();
  }
}
