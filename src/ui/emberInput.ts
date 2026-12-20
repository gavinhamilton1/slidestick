import { CONFIG } from '../config';
import type { EmberWorld } from '../ember/world';
import { boardSet, PieceSetTracker, TouchSource, type TouchFrame } from '../piece';
import type { InputKind } from './input';
import { loadLiftGap } from './settings';

const G = CONFIG.ember.grip;

/**
 * Picks pieces up and moves them, with a mouse, a finger or the real thing.
 * Fingers and real pieces both work at any time, so you can play with only
 * some of the set printed and drag the rest.
 */
export class EmberInput {
  /** Real pieces that aren't where the game has them. */
  readonly misplaced = new Set<number>();
  /** Real pieces that have been seen, so the game can ask for them to be moved. */
  readonly seen = new Set<number>();

  private held: { by: 'finger' | 'piece'; id: number; dx: number; dy: number; touch: number } | null = null;
  private lostAt: number | null = null;
  private source: TouchSource | null = null;
  private tracker: PieceSetTracker | null = null;
  private last: TouchFrame | null = null;
  private fresh = new Map<number, number>(); // touch id, and when it landed
  private readonly wasTracking = new Set<number>();
  private readonly abort = new AbortController();

  constructor(
    kind: InputKind, private readonly surface: HTMLElement, private readonly pxPerMm: number,
    private readonly world: EmberWorld,
    /** False while the menu is open or the computer is moving. */
    private readonly allowed: () => boolean,
  ) {
    if (kind === 'touch') this.listenToTouch();
    else this.listenToMouse();
  }

  dispose(): void {
    this.abort.abort();
    this.source?.dispose();
  }

  /** Start afresh after undoing a move or changing turn. */
  letGo(): void {
    this.held = null;
    this.lostAt = null;
  }

  get flying(): boolean {
    return this.held?.by === 'piece' && this.lostAt !== null
      && this.tracker?.trackers[this.held.id]!.state.status === 'LIFTED';
  }

  update(now: number): void {
    if (!this.tracker) return;
    this.tracker.tick(now);
    this.checkFingers(now);
    this.checkPieces(now);
  }

  /** The game moved a real piece, such as when it comes back, so it has to be put there. */
  expect(id: number): void {
    if (this.seen.has(id)) this.misplaced.add(id);
  }

  // ---- mouse and fingers ----

  private listenToMouse(): void {
    const { signal } = this.abort;
    const at = (e: MouseEvent) => {
      const box = this.surface.getBoundingClientRect();
      return { x: (e.clientX - box.left) / this.pxPerMm, y: (e.clientY - box.top) / this.pxPerMm };
    };
    this.surface.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const { x, y } = at(e);
      this.grab(x, y, 0);
    }, { signal });
    window.addEventListener('mousemove', (e) => {
      const { x, y } = at(e);
      this.dragHeld(x, y);
    }, { signal });
    window.addEventListener('mouseup', () => this.drop(), { signal });
    window.addEventListener('blur', () => { this.world.cancel(); this.letGo(); }, { signal });
  }

  private grab(x: number, y: number, touch: number): void {
    if (!this.allowed() || this.held) return;
    let best = -1, bestDist: number = G.fingerMm;
    this.world.state.pieces.forEach((p, id) => {
      const d = Math.hypot(p.x - x, p.y - y);
      if (this.world.canMove(id) && d < bestDist) { best = id; bestDist = d; }
    });
    if (best < 0 || !this.world.begin(best)) return;
    const p = this.world.state.pieces[best]!;
    this.held = { by: 'finger', id: best, dx: p.x - x, dy: p.y - y, touch };
  }

  private dragHeld(x: number, y: number): void {
    if (this.held?.by === 'finger') this.world.drag(x + this.held.dx, y + this.held.dy);
  }

  private drop(): void {
    if (!this.held) return;
    const { id, by } = this.held;
    this.letGo();
    this.world.finish();
    if (by === 'finger') this.expect(id);
  }

  private listenToTouch(): void {
    this.source = new TouchSource(this.surface);
    this.tracker = new PieceSetTracker(
      boardSet, { ...CONFIG.piece.boardTracker, liftGapMs: loadLiftGap() }, CONFIG.piece.pieceSet, this.pxPerMm,
    );
    this.source.onFrame((f) => {
      this.last = f;
      this.tracker!.handleFrame(f);
      const down = new Set(f.touches.map((p) => p.id));
      if (f.kind === 'start') for (const id of f.changed) this.fresh.set(id, f.t);
      for (const id of this.fresh.keys()) if (!down.has(id)) this.fresh.delete(id);
      if (this.held?.by !== 'finger') return;
      const finger = f.touches.find((p) => p.id === this.held!.touch);
      if (finger) this.dragHeld(finger.x / this.pxPerMm, finger.y / this.pxPerMm);
      else if (f.kind === 'cancel') { this.world.cancel(); this.letGo(); } else this.drop();
    });
  }

  /** A touch with no others close by, which is a finger and not a pad. */
  private checkFingers(now: number): void {
    if (!this.last) return;
    for (const [id, t] of this.fresh) {
      if (now - t < G.fingerDelayMs) continue;
      this.fresh.delete(id);
      const me = this.last.touches.find((p) => p.id === id);
      const near = CONFIG.piece.pieceSet.clusterMm * 1.5 * this.pxPerMm;
      if (!me || this.last.touches.some((p) => p.id !== id && Math.hypot(p.x - me.x, p.y - me.y) < near)) continue;
      this.grab(me.x / this.pxPerMm, me.y / this.pxPerMm, id);
    }
  }

  // ---- real pieces ----

  private checkPieces(now: number): void {
    const { world } = this;
    this.tracker!.trackers.forEach(({ state }, id) => {
      const tracking = state.status === 'TRACKING';
      const landed = tracking && !this.wasTracking.has(id);
      if (tracking) this.wasTracking.add(id); else this.wasTracking.delete(id);
      if (!tracking) {
        if (world.state.pieces[id]!.out > 0) this.misplaced.delete(id); // it has been taken off
        return;
      }
      this.seen.add(id);
      const p = world.state.pieces[id]!;
      const isHeld = this.held?.by === 'piece' && this.held.id === id;
      if (isHeld) {
        this.lostAt = null;
        world.drag(state.x, state.y);
        this.misplaced.delete(id);
        return;
      }
      const close = Math.hypot(state.x - p.x, state.y - p.y) <= G.placeMm;
      if (p.out === 0 && close) this.misplaced.delete(id);
      else this.misplaced.add(id);
      if (!landed || !close || !this.allowed() || !world.canMove(id)) return;
      // Picking up another piece ends the move before it.
      if (this.held) this.drop();
      if (world.begin(id)) this.held = { by: 'piece', id, dx: 0, dy: 0, touch: -1 };
    });

    if (this.held?.by !== 'piece') return;
    const { id } = this.held;
    const { state } = this.tracker!.trackers[id]!;
    if (state.status === 'TRACKING') return;
    this.lostAt ??= now;
    if (now - this.lostAt < G.settleMs) return;
    // A dragon that has been lifted is flying, so wait for it to land.
    if (state.status === 'LIFTED' && world.state.pieces[id]!.kind === 'dragon' && !world.hasMoved) return;
    this.drop();
    // It may have been pushed further than it was allowed to go.
    const p = world.state.pieces[id]!;
    if (p.out === 0 && Math.hypot(state.x - p.x, state.y - p.y) > G.placeMm) this.misplaced.add(id);
  }
}
