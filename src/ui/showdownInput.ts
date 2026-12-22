import { CONFIG } from '../config';
import { boardSet, PieceSetTracker, TouchSource, type TouchFrame } from '../piece';
import { loadLiftGap } from './settings';

/** Something held on the screen: a printed piece, which says who it is, or a finger. In pixels. */
export interface Hold { id: number | null; x: number; y: number }

/**
 * Tells printed pieces from fingers on a touchscreen, and says what is being
 * held down right now. A printed piece only shows up while a hand is on it.
 */
export class ShowdownInput {
  private readonly source: TouchSource;
  private readonly tracker: PieceSetTracker;
  private touches: TouchFrame['touches'] = [];
  private readonly since = new Map<number, number>(); // when each touch landed

  constructor(surface: HTMLElement, private readonly pxPerMm: number) {
    this.source = new TouchSource(surface);
    this.tracker = new PieceSetTracker(
      boardSet, { ...CONFIG.piece.boardTracker, liftGapMs: loadLiftGap() }, CONFIG.piece.pieceSet, pxPerMm);
    this.source.onFrame((f) => {
      this.touches = f.kind === 'cancel' ? [] : f.touches;
      for (const p of f.touches) if (!this.since.has(p.id)) this.since.set(p.id, f.t);
      for (const id of [...this.since.keys()]) if (!this.touches.some((p) => p.id === id)) this.since.delete(id);
      this.tracker.handleFrame(f);
    });
  }

  dispose(): void {
    this.source.dispose();
  }

  holds(now: number): Hold[] {
    this.tracker.tick(now);
    const out: Hold[] = [];
    this.tracker.trackers.forEach(({ state }, id) => {
      if (state.status === 'TRACKING') out.push({ id, x: state.x * this.pxPerMm, y: state.y * this.pxPerMm });
    });
    // A finger is a touch on its own, away from any piece, that has been down a moment.
    const near = CONFIG.piece.pieceSet.clusterMm * 1.5 * this.pxPerMm;
    const delay = CONFIG.bedrock.zoom.fingerDelayMs;
    for (const p of this.touches) {
      if (this.touches.some((q) => q.id !== p.id && Math.hypot(q.x - p.x, q.y - p.y) < near)) continue;
      if (out.some((h) => Math.hypot(h.x - p.x, h.y - p.y) < near)) continue;
      const t = this.since.get(p.id);
      if (t === undefined || performance.now() - t < delay) continue;
      out.push({ id: null, x: p.x, y: p.y });
    }
    return out;
  }
}
