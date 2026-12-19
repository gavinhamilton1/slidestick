import { CONFIG } from '../../src/config';
import {
  padPosition, PieceTracker, type LossReport, type PadId, type PieceEvent, type PieceProfile,
  type Pose, type TouchFrame, type TouchPoint,
} from '../../src/piece';

export const SCALE = 5; // px per mm
export const DEG = Math.PI / 180;

/** A made-up piece with no front, to test that side of the tracker. */
export const roundPiece: PieceProfile = {
  id: 'round',
  symmetryDeg: 120,
  pads: [
    ...(['TAIL', 'RIGHT', 'LEFT'] as const).map((id, i) => ({
      id, x: 13 * Math.cos(i * 120 * DEG), y: 13 * Math.sin(i * 120 * DEG), kind: 'rigid' as const,
    })),
    { id: 'LIFT', x: 0, y: 0, kind: 'lift' },
  ],
};

/** Repeatable random numbers (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Drives a tracker by naming the pads that are down at each moment. */
export class Rig {
  readonly events: PieceEvent[] = [];
  readonly losses: LossReport[] = [];
  readonly tracker: PieceTracker;
  pose: Pose = { x: 100, y: 80, heading: 0.4 };
  t = 1000;
  private ids = new Map<PadId, number>();
  private nextId = 1;

  constructor(readonly profile: PieceProfile, public jitter: () => number = () => 0) {
    this.tracker = new PieceTracker(profile, CONFIG.piece.tracker, SCALE);
    this.tracker.onEvent((e) => this.events.push(e));
    this.tracker.onLoss((r) => this.losses.push(r));
  }

  get types(): string[] {
    return this.events.map((e) => e.type);
  }

  touches(extra: TouchPoint[] = []): TouchPoint[] {
    const ours = [...this.ids].map(([padId, id]) => {
      const p = padPosition(this.profile.pads.find((d) => d.id === padId)!, this.pose);
      return { id, x: (p.x + this.jitter()) * SCALE, y: (p.y + this.jitter()) * SCALE };
    });
    return [...ours, ...extra];
  }

  /** Change which pads are down, as one browser event per direction. */
  down(...pads: PadId[]): this {
    const lost = [...this.ids].filter(([p]) => !pads.includes(p));
    for (const [p] of lost) this.ids.delete(p);
    if (lost.length > 0) this.send('end', lost.map(([, id]) => id));
    const added = pads.filter((p) => !this.ids.has(p));
    for (const p of added) this.ids.set(p, this.nextId++);
    if (added.length > 0) this.send('start', added.map((p) => this.ids.get(p)!));
    return this;
  }

  cancel(): this {
    const changed = [...this.ids.values()];
    this.ids.clear();
    this.send('cancel', changed);
    return this;
  }

  send(kind: TouchFrame['kind'], changed: number[] = [], extra: TouchPoint[] = []): this {
    this.tracker.handleFrame({ t: this.t, kind, touches: this.touches(extra), changed });
    return this;
  }

  /** Let time pass with no touch events, as when the piece is still. */
  wait(ms: number): this {
    const end = this.t + ms;
    while (this.t + 8 < end) {
      this.t += 8;
      this.tracker.tick(this.t);
    }
    this.t = end;
    this.tracker.tick(this.t);
    return this;
  }
}

export const REST: PadId[] = ['TAIL', 'LEFT', 'RIGHT', 'LIFT'];
