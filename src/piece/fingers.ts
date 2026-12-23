import { OneEuroFilter } from './filter';
import { SplitTracker } from './pair';
import { fitTransform, padPosition, wrapAngle } from './solver';
import type {
  ControllerTracker, OneEuroConfig, PieceEvent, PieceState, Point, Pose, TouchFrame, TouchPoint,
} from './types';

export interface FingerConfig {
  /** The same fingers must stay down this long, so a hand can land unevenly. */
  settleMs: number;
  /** With fewer than two steering fingers down for this long, the hand has lifted. */
  graceMs: number;
  /** A steering finger that lifts can come back this close to where it was. */
  rejoinMm: number;
  /** The trigger finger lands no further than this from the middle of the hand. */
  reachMm: number;
  /** A wrist turns less far than a Slidestick, so each turn counts for more. */
  turnGain: number;
  triggerDebounceMs: number;
  idleRefeedMs: number;
  positionFilter: OneEuroConfig;
  headingFilter: OneEuroConfig;
}

export interface FingerOptions {
  startHeading: number;
  /** Carry on from the last heading when the hand comes back down. */
  keepHeading: boolean;
}

const STEERING = ['thumb', 'middle', 'ring'] as const;
export type SteeringFinger = (typeof STEERING)[number];

interface Finger { id: number | null; x: number; y: number } // id is null while it is up

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Steering with a bare hand, as if holding an invisible piece. The thumb,
 * middle and ring fingers move and turn it, and the index finger fires.
 *
 * Every hand is a different size, so there is no layout to match. The pose
 * follows how the steering fingers move from one frame to the next, which also
 * lets a finger lift and come back to turn further without a jump.
 */
export class FingerTracker implements ControllerTracker {
  private readonly out: PieceState = {
    status: 'ABSENT', x: 0, y: 0, heading: 0, triggerDown: false, confidence: 0,
  };
  private readonly listeners = new Set<(e: PieceEvent) => void>();
  private touches = new Map<number, TouchPoint>(); // mm
  private readonly hand = new Map<SteeringFinger, Finger>();
  private index: { id: number; pressed: boolean } | null = null;
  private raw: Pose; // heading is unwrapped

  private settling = '';
  private settlingSince = 0;
  private looseSince: number | null = null;
  private lastTriggerUp = -Infinity;
  private lastFilterT = 0;
  private readonly posFilter: OneEuroFilter;
  private readonly headingFilter: OneEuroFilter;

  constructor(
    private readonly cfg: FingerConfig, private readonly pxPerMm: number,
    private readonly options: FingerOptions,
  ) {
    this.posFilter = new OneEuroFilter(cfg.positionFilter, 2);
    this.headingFilter = new OneEuroFilter(cfg.headingFilter, 1);
    this.raw = { x: 0, y: 0, heading: options.startHeading };
    this.out.heading = options.startHeading;
  }

  get state(): Readonly<PieceState> {
    return this.out;
  }

  /** Every finger in use, in mm, for drawing. */
  get fingers(): { x: number; y: number; trigger: boolean }[] {
    if (this.out.status !== 'TRACKING') return [];
    const list = this.down().map(({ x, y }) => ({ x, y, trigger: false }));
    const index = this.index && this.touches.get(this.index.id);
    if (index) list.push({ x: index.x, y: index.y, trigger: true });
    return list;
  }

  owns(id: number): boolean {
    return this.index?.id === id || this.down().some((f) => f.id === id);
  }

  onEvent(listener: (e: PieceEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  handleFrame(frame: TouchFrame): void {
    this.tick(frame.t);
    const previous = this.touches;
    this.touches = new Map(frame.touches.map((p) => [
      p.id, { id: p.id, x: p.x / this.pxPerMm, y: p.y / this.pxPerMm },
    ]));
    if (this.out.status !== 'TRACKING') {
      this.settle(frame.t);
      return;
    }
    if (frame.kind === 'cancel' && frame.changed.some((id) => this.owns(id))) {
      this.lose(frame.t, true);
      return;
    }
    if (this.index && !this.touches.has(this.index.id)) {
      this.index = null;
      this.triggerUp(frame.t);
    }
    this.follow();
    for (const p of this.touches.values()) if (!previous.has(p.id)) this.adopt(p, frame.t);
    if (this.down().length >= 2) this.looseSince = null;
    else this.looseSince ??= frame.t;
    this.filter(frame.t);
  }

  tick(t: number): void {
    if (this.out.status !== 'TRACKING') this.settle(t);
    else if (this.looseSince !== null && t - this.looseSince >= this.cfg.graceMs) this.lose(t, false);
    // Still fingers send no events, so let the filter finish catching up.
    else if (t - this.lastFilterT > this.cfg.idleRefeedMs) this.filter(t);
  }

  private down(): Finger[] {
    return [...this.hand.values()].filter((f) => f.id !== null);
  }

  // ---- placing the hand ----

  private settle(t: number): void {
    const key = this.touches.size >= 3 ? [...this.touches.keys()].join() : '';
    if (key !== this.settling) {
      this.settling = key;
      this.settlingSince = t;
    }
    if (key === '' || t - this.settlingSince < this.cfg.settleMs) return;

    // The thumb stands apart from the rest, which then fan out from it in order.
    const all = [...this.touches.values()];
    const apart = (p: Point) => all.reduce((sum, q) => sum + distance(p, q), 0);
    const thumb = all.reduce((a, b) => (apart(b) > apart(a) ? b : a));
    const fan = all.filter((p) => p !== thumb)
      .sort((a, b) => distance(a, thumb) - distance(b, thumb));
    // An index finger that is already down has to lift before it can fire.
    const index = fan.length > 2 ? fan.shift()! : null;
    const middle = fan[0]!, ring = fan[1]!;

    this.hand.clear();
    for (const [name, p] of [['thumb', thumb], ['middle', middle], ['ring', ring]] as const) {
      this.hand.set(name, { id: p.id, x: p.x, y: p.y });
    }
    this.index = index && { id: index.id, pressed: false };
    this.settling = '';
    this.looseSince = null;
    // The middle of what the hand would be holding.
    this.raw = {
      x: thumb.x / 2 + (middle.x + ring.x) / 4,
      y: thumb.y / 2 + (middle.y + ring.y) / 4,
      heading: this.options.keepHeading ? this.raw.heading : this.options.startHeading,
    };
    this.posFilter.reset(this.raw.x, this.raw.y);
    this.headingFilter.reset(this.raw.heading);
    this.lastFilterT = t;
    this.publish();
    this.out.status = 'TRACKING';
    this.out.confidence = 1;
    this.emit({ type: 'acquired', t });
  }

  // ---- steering ----

  /** Move the pose the way the steering fingers moved. */
  private follow(): void {
    const from: Point[] = [], to: Point[] = [];
    for (const f of this.hand.values()) {
      const now = f.id === null ? undefined : this.touches.get(f.id);
      if (!now) { f.id = null; continue; }
      from.push({ x: f.x, y: f.y });
      to.push(now);
    }
    if (to.length === 0) return;
    const fit = fitTransform(from, to);
    const at = (p: Point) => padPosition(p, fit);
    const centre = at(this.raw);
    this.raw.x = centre.x;
    this.raw.y = centre.y;
    if (to.length >= 2) this.raw.heading += wrapAngle(fit.heading) * this.cfg.turnGain;
    for (const f of this.hand.values()) {
      // A finger that is up is carried along, so it can be recognised later.
      const p = f.id === null ? at(f) : this.touches.get(f.id)!;
      f.x = p.x;
      f.y = p.y;
    }
  }

  private adopt(p: TouchPoint, t: number): void {
    let back: Finger | null = null;
    let near = this.cfg.rejoinMm;
    for (const f of this.hand.values()) {
      if (f.id === null && distance(f, p) < near) { near = distance(f, p); back = f; }
    }
    if (back) {
      Object.assign(back, { id: p.id, x: p.x, y: p.y });
      return;
    }
    if (this.index?.pressed || this.down().length < 2) return;
    if (distance(p, this.raw) > this.cfg.reachMm || this.isLittle(p)) return;
    this.index = { id: p.id, pressed: true };
    if (t - this.lastTriggerUp < this.cfg.triggerDebounceMs) return;
    this.out.triggerDown = true;
    this.emit({ type: 'triggerDown', t });
  }

  /**
   * The little finger may rest on the glass. It is on the ring finger's side and
   * the furthest from the thumb. Both must hold, because middle and ring are
   * easily mixed up in some hands, and a shot that fails is worse than a stray one.
   */
  private isLittle(p: Point): boolean {
    const thumb = this.hand.get('thumb')!;
    const middle = this.hand.get('middle')!, ring = this.hand.get('ring')!;
    return distance(p, ring) < distance(p, middle)
      && distance(p, thumb) > Math.max(distance(middle, thumb), distance(ring, thumb));
  }

  private filter(t: number): void {
    const dt = (t - this.lastFilterT) / 1000;
    if (dt <= 0) return;
    this.posFilter.step(dt, this.raw.x, this.raw.y);
    this.headingFilter.step(dt, this.raw.heading);
    this.lastFilterT = t;
    this.publish();
  }

  private publish(): void {
    this.out.x = this.posFilter.value[0]!;
    this.out.y = this.posFilter.value[1]!;
    this.out.heading = wrapAngle(this.headingFilter.value[0]!);
  }

  // ---- lifting ----

  private lose(t: number, cancelled: boolean): void {
    this.triggerUp(t);
    this.hand.clear();
    this.index = null;
    this.looseSince = null;
    this.out.status = 'LIFTED';
    this.out.confidence = 0;
    if (cancelled) this.emit({ type: 'cancelled', t });
    this.emit({ type: 'lifted', t });
  }

  private triggerUp(t: number): void {
    if (!this.out.triggerDown) return;
    this.out.triggerDown = false;
    this.lastTriggerUp = t;
    this.emit({ type: 'triggerUp', t });
  }

  private emit(e: PieceEvent): void {
    for (const l of this.listeners) l(e);
  }
}

/** Two hands, one at each end of an upright screen. The first is at the bottom. */
export class FingerPairTracker extends SplitTracker<FingerTracker> {
  constructor(
    cfg: FingerConfig, private readonly crossMm: number, private readonly pxPerMm: number,
    private readonly heightPx: () => number, headings: readonly [number, number],
  ) {
    const make = (startHeading: number) =>
      new FingerTracker(cfg, pxPerMm, { startHeading, keepHeading: false });
    super([make(headings[0]), make(headings[1])]);
  }

  protected sort(touches: readonly TouchPoint[]): [TouchPoint[], TouchPoint[]] {
    const groups: [TouchPoint[], TouchPoint[]] = [[], []];
    for (const p of touches) groups[this.sideOf(p)].push(p);
    return groups;
  }

  private sideOf(p: TouchPoint): 0 | 1 {
    for (const side of [0, 1] as const) if (this.trackers[side].owns(p.id)) return side;
    const home = p.y > this.heightPx() / 2 ? 0 : 1;
    const away = home === 0 ? 1 : 0;
    const reach = (side: 0 | 1) => {
      const { state } = this.trackers[side];
      if (state.status !== 'TRACKING') return Infinity;
      return Math.hypot(p.x / this.pxPerMm - state.x, p.y / this.pxPerMm - state.y);
    };
    // A hand near the middle can put a finger over the line.
    return reach(away) < Math.min(this.crossMm, reach(home)) ? away : home;
  }
}
