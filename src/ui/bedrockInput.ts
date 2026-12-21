import { CONFIG } from '../config';
import { boardSet, PieceSetTracker, TouchSource, type TouchFrame } from '../piece';
import { loadLiftGap } from './settings';

const Z = CONFIG.bedrock.zoom;

export interface BedrockTouches {
  /** A finger landed, and it isn't part of a printed piece. In pixels. */
  press(x: number, y: number): void;
  release(x: number, y: number): void;
  cancel(): void;
  /** A printed piece has been put on the screen. */
  landed(id: number, x: number, y: number): void;
  /** It has been let go or lifted, having last been seen here. */
  placed(id: number, x: number, y: number): void;
}

/** Tells fingers from printed pieces on a touchscreen, and says what each one did. */
export class BedrockInput {
  private readonly source: TouchSource;
  private readonly tracker: PieceSetTracker;
  private last: TouchFrame | null = null;
  private readonly fresh = new Map<number, { t: number; x: number; y: number }>(); // not yet known to be a finger
  private finger: { id: number; x: number; y: number } | null = null;
  private readonly on = new Map<number, number | null>(); // pieces on the screen, and when they were let go

  constructor(surface: HTMLElement, private readonly pxPerMm: number, private readonly tell: BedrockTouches) {
    this.source = new TouchSource(surface);
    this.tracker = new PieceSetTracker(
      boardSet, { ...CONFIG.piece.boardTracker, liftGapMs: loadLiftGap() }, CONFIG.piece.pieceSet, pxPerMm);
    this.source.onFrame((f) => this.frame(f));
  }

  dispose(): void {
    this.source.dispose();
  }

  /** A printed piece is being held on the screen. */
  get holding(): boolean {
    return [...this.on.values()].some((letGo) => letGo === null);
  }

  private frame(f: TouchFrame): void {
    this.last = f;
    this.tracker.handleFrame(f);
    if (f.kind === 'start') {
      for (const p of f.touches) if (f.changed.includes(p.id)) this.fresh.set(p.id, { t: f.t, x: p.x, y: p.y });
    }
    // Touches close together are the pads of a piece.
    const near = CONFIG.piece.pieceSet.clusterMm * 1.5 * this.pxPerMm;
    for (const id of [...this.fresh.keys()]) {
      const me = f.touches.find((p) => p.id === id);
      if (me && f.touches.some((p) => p.id !== id && Math.hypot(p.x - me.x, p.y - me.y) < near)) this.fresh.delete(id);
      else if (!me) {
        // A tap that was over before we had decided.
        const { x, y } = this.fresh.get(id)!;
        this.fresh.delete(id);
        if (f.kind === 'cancel' || this.finger) continue;
        this.tell.press(x, y);
        this.tell.release(x, y);
      }
    }
    if (!this.finger) return;
    const now = f.touches.find((p) => p.id === this.finger!.id);
    if (now) this.finger = { id: now.id, x: now.x, y: now.y };
    else {
      const { x, y } = this.finger;
      this.finger = null;
      if (f.kind === 'cancel') this.tell.cancel(); else this.tell.release(x, y);
    }
  }

  update(now: number): void {
    this.tracker.tick(now);
    for (const [id, { t }] of this.fresh) {
      if (now - t < Z.fingerDelayMs) continue;
      this.fresh.delete(id);
      const me = this.last?.touches.find((p) => p.id === id);
      if (!me || this.finger) continue;
      this.finger = { id, x: me.x, y: me.y };
      this.tell.press(me.x, me.y);
    }
    this.tracker.trackers.forEach(({ state }, id) => {
      const x = state.x * this.pxPerMm, y = state.y * this.pxPerMm;
      if (state.status === 'TRACKING') {
        const isNew = !this.on.has(id);
        this.on.set(id, null);
        if (isNew) this.tell.landed(id, x, y);
      } else if (this.on.has(id)) {
        const letGo = this.on.get(id) ?? now;
        this.on.set(id, letGo);
        if (now - letGo < Z.settleMs) return;
        this.on.delete(id);
        this.tell.placed(id, x, y);
      }
    });
  }
}
