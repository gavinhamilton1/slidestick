import { isLift } from './departure';
import { OneEuroFilter } from './filter';
import { positionPads } from './profiles';
import { fitTransform, matchTouches, padPosition, wrapAngle, type MatchResult } from './solver';
import type {
  PadDef, PadId, PieceEvent, PieceProfile, PieceState, PieceStatus, Point, Pose, TouchFrame,
  TouchPoint, TrackerConfig,
} from './types';

export type LossReason =
  | 'spread' // every pad has gone, so how far apart they left decided
  | 'lift-held' // LIFT stayed down until the timeout
  | 'cancelled' // the system cancelled the touches
  | 'one-pad' // one outer pad stayed down for too long after the rest
  | 'poor-fit'; // the pads stopped matching the layout

/** What happened at the end of one period of tracking. */
export interface LossReport {
  t: number;
  decision: 'RELEASED' | 'LIFTED';
  reason: LossReason;
  /** From the first pad to leave to the last, in ms. Null if they didn't all leave. */
  spreadMs: number | null;
  /** Pads in the order they were lost. */
  order: { pad: PadId; t: number }[];
}

/** Read-only view of the tracker's internals for the Touch Lab. */
export interface TrackerDebug {
  touchIds: ReadonlyMap<PadId, number>;
  rawPose: Readonly<Pose>;
  fitErrorMm: number;
  deciding: boolean;
  /** Last acquisition attempt, so a rejected match can be explained. */
  lastMatch: MatchResult | null;
}

export class PieceTracker {
  private profile: PieceProfile;
  private posPads: PadDef[] = [];
  private rigidPads: PadDef[] = [];
  private firePad: PadDef | undefined;
  private readonly cfg: TrackerConfig;
  private pxPerMm: number;

  private readonly out: PieceState = {
    status: 'ABSENT', x: 0, y: 0, heading: 0, triggerDown: false, confidence: 0,
  };
  private readonly eventListeners = new Set<(e: PieceEvent) => void>();
  private readonly lossListeners = new Set<(r: LossReport) => void>();

  private touches = new Map<number, TouchPoint>(); // mm
  private readonly assigned = new Map<PadId, number>();
  private readonly lostAt = new Map<PadId, number>();
  private raw: Pose = { x: 0, y: 0, heading: 0 }; // heading is unwrapped
  private hasHeading = false;
  private fitError = 0;
  private lastMatch: MatchResult | null = null;

  private samples: Map<number, TouchPoint>[] = []; // recent frames, for acquiring
  private lastSampleT = 0;
  private rival: { key: string; since: number } | null = null;

  private decidingSince: number | null = null; // last rigid pad lost
  private onePadSince: number | null = null;
  private poorFitSince: number | null = null;
  private lastTriggerUp = -Infinity;
  private lastFilterT = 0;

  private readonly posFilter: OneEuroFilter;
  private readonly headingFilter: OneEuroFilter;

  constructor(profile: PieceProfile, cfg: TrackerConfig, pxPerMm: number) {
    this.cfg = { ...cfg };
    this.pxPerMm = pxPerMm;
    this.posFilter = new OneEuroFilter(cfg.positionFilter, 2);
    this.headingFilter = new OneEuroFilter(cfg.headingFilter, 1);
    this.profile = profile;
    this.setProfile(profile);
  }

  get state(): Readonly<PieceState> {
    return this.out;
  }

  get debug(): TrackerDebug {
    return {
      touchIds: this.assigned,
      rawPose: this.raw,
      fitErrorMm: this.fitError,
      deciding: this.decidingSince !== null,
      lastMatch: this.lastMatch,
    };
  }

  onEvent(listener: (e: PieceEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  onLoss(listener: (r: LossReport) => void): () => void {
    this.lossListeners.add(listener);
    return () => this.lossListeners.delete(listener);
  }

  setProfile(profile: PieceProfile): void {
    this.profile = profile;
    this.posPads = positionPads(profile);
    this.rigidPads = profile.pads.filter((p) => p.kind === 'rigid');
    this.firePad = profile.pads.find((p) => p.kind === 'trigger');
    this.reset();
  }

  setPxPerMm(pxPerMm: number): void {
    this.pxPerMm = pxPerMm;
    this.reset();
  }

  setLiftGapMs(ms: number): void {
    this.cfg.liftGapMs = ms;
  }

  /** Forget everything, without sending events. */
  reset(): void {
    this.touches.clear();
    this.clearTracking();
    this.samples = [];
    this.lostAt.clear();
    this.hasHeading = false;
    this.fitError = 0;
    this.lastMatch = null;
    this.lastTriggerUp = -Infinity;
    Object.assign(this.out, { status: 'ABSENT', triggerDown: false, confidence: 0 });
  }

  handleFrame(frame: TouchFrame): void {
    // Timeouts that expired before this event must be settled first.
    this.checkTimeouts(frame.t);

    const previous = this.touches;
    const current = new Map<number, TouchPoint>();
    for (const p of frame.touches) {
      current.set(p.id, { id: p.id, x: p.x / this.pxPerMm, y: p.y / this.pxPerMm });
    }
    this.touches = current;

    if (this.isActive) {
      const ours = [...this.assigned.values()];
      if (frame.kind === 'cancel' && frame.changed.some((id) => ours.includes(id))) {
        this.noteLostPads(frame.t);
        this.lose('RELEASED', 'cancelled', null, frame.t);
      } else {
        this.track(frame.t, (id) => !previous.has(id));
      }
    }
    if (!this.isActive) this.sample(frame.t);
  }

  /** A pad that dropped out while the piece stayed put isn't part of it leaving. */
  private forgetDropouts(t: number): void {
    const down = this.presentPads().length;
    if (down < 2) return;
    const limit = down >= this.posPads.length - 1 ? this.cfg.dropoutMs : this.cfg.departMaxMs;
    for (const pad of this.posPads) {
      const at = this.lostAt.get(pad.id);
      if (at !== undefined && t - at >= limit) this.lostAt.delete(pad.id);
    }
  }

  /** How long the pads have taken to leave, from the first one lost until `t`. */
  private spreadAt(t: number): number {
    return t - Math.min(t, ...this.posPads.map((p) => this.lostAt.get(p.id) ?? t));
  }

  /** Call once per animation frame so timeouts fire without new touch events. */
  tick(t: number): void {
    this.checkTimeouts(t);
    if (!this.isActive) {
      // A piece put down and held still sends one event, so count quiet time
      // as more frames of the same touches.
      if (t - this.lastSampleT > this.cfg.idleRefeedMs) this.sample(t);
      return;
    }
    // Browsers send nothing while touches are still, which would leave the
    // filtered pose stuck short of the real one after a quick stop.
    const holding = this.decidingSince !== null || this.onePadSince !== null;
    if (!holding && t - this.lastFilterT > this.cfg.idleRefeedMs) this.filter(t);
  }

  private get isActive(): boolean {
    return this.out.status === 'TRACKING';
  }

  private clearTracking(): void {
    this.assigned.clear();
    this.decidingSince = null;
    this.onePadSince = null;
    this.poorFitSince = null;
    this.rival = null;
  }

  private emit(e: PieceEvent): void {
    for (const l of this.eventListeners) l(e);
  }

  private setStatus(status: PieceStatus): void {
    this.out.status = status;
    if (status !== 'TRACKING') this.out.confidence = 0;
  }

  // ---- acquiring ----

  /** Collect one frame, and try to match once there are enough to average. */
  private sample(t: number): void {
    this.lastSampleT = t;
    if (this.touches.size < this.posPads.length) {
      this.samples = [];
      this.lastMatch = null;
      return;
    }
    const last = this.samples.at(-1);
    const same = last?.size === this.touches.size
      && [...this.touches.keys()].every((id) => last.has(id));
    // Averages are only comparable if every touch covers the same frames.
    if (!same) this.samples = [];
    this.samples.push(this.touches);
    if (this.samples.length > this.cfg.acquireMaxFrames) this.samples.shift();
    if (this.samples.length >= this.cfg.acquireMinFrames) this.acquire(t);
  }

  private averagedTouches(): TouchPoint[] {
    const n = this.samples.length;
    return [...this.touches.keys()].map((id) => {
      let x = 0, y = 0;
      for (const s of this.samples) { x += s.get(id)!.x; y += s.get(id)!.y; }
      return { id, x: x / n, y: y / n };
    });
  }

  private acquire(t: number): void {
    const match = matchTouches(this.averagedTouches(), this.profile, this.cfg, {
      referenceHeading: this.hasHeading ? this.raw.heading : 0,
    });
    this.lastMatch = match;
    if (!match.accepted || !match.best) return;

    this.samples = [];
    this.lostAt.clear();
    this.adoptMatch(t, match.best.touchIds, match.best.fit.heading);
    this.hasHeading = true;
    this.setStatus('TRACKING');
    this.emit({ type: 'acquired', t });

    // The button may already be down, so any spare touch can be FIRE.
    this.adoptTouches(t, () => true);
  }

  /** Take over an assignment and jump straight to its pose. */
  private adoptMatch(t: number, touchIds: ReadonlyMap<PadId, number>, heading: number): void {
    this.clearTracking();
    for (const [pad, id] of touchIds) {
      this.assigned.set(pad, id);
      this.lostAt.delete(pad);
    }
    // The average chose the pads. The pose comes from where they are now.
    this.raw.heading = heading;
    this.solve();
    this.posFilter.reset(this.raw.x, this.raw.y);
    this.headingFilter.reset(this.raw.heading);
    this.lastFilterT = t;
    this.publishPose();
  }

  // ---- tracking ----

  private track(t: number, isNew: (id: number) => boolean): void {
    this.noteLostPads(t);
    // Update the pose before looking at new touches. A fast piece can move
    // further than the matching radius between two events.
    if (this.presentPads().length >= 2) this.solve();
    this.adoptTouches(t, isNew);

    const present = this.presentPads();
    if (!present.some((p) => p.kind === 'rigid')) {
      this.decide(t);
      return;
    }
    this.decidingSince = null;

    if (present.length === 1) {
      this.onePadSince ??= t;
      return; // hold the pose
    }
    this.onePadSince = null;
    this.solve();
    if (this.fitError > this.cfg.dropErrorMm) this.poorFitSince ??= t;
    else this.poorFitSince = null;
    this.watchRival(t);
    this.filter(t);
  }

  /** Is there a clearly better way to read these touches than the current one? */
  private findRival(): MatchResult['best'] {
    // Nothing can beat a fit that is already better than the margin, so the
    // full search is skipped for almost every frame.
    if (this.fitError < this.cfg.switchMarginMm) return null;
    const { best } = matchTouches([...this.touches.values()], this.profile, this.cfg, {
      referenceHeading: this.raw.heading,
    });
    if (!best || best.fit.rms >= this.cfg.acquireMaxRmsMm) return null;
    return this.fitError - best.fit.rms >= this.cfg.switchMarginMm ? best : null;
  }

  private watchRival(t: number): void {
    const best = this.findRival();
    const key = best ? [...best.touchIds].join() : '';
    if (!best) this.rival = null;
    else if (this.rival?.key !== key) this.rival = { key, since: t };
  }

  private switchMatch(t: number): void {
    const best = this.findRival();
    this.rival = null;
    if (!best) return;
    this.triggerUp(t);
    this.adoptMatch(t, best.touchIds, best.fit.heading);
    this.adoptTouches(t, () => true);
  }

  private presentPads(): PadDef[] {
    return this.posPads.filter((p) => this.assigned.has(p.id));
  }

  private noteLostPads(t: number): void {
    for (const [pad, id] of [...this.assigned]) {
      if (this.touches.has(id)) continue;
      this.assigned.delete(pad);
      this.lostAt.set(pad, t);
      if (pad === this.firePad?.id) this.triggerUp(t);
    }
  }

  private adoptTouches(t: number, isNew: (id: number) => boolean): void {
    const taken = new Set(this.assigned.values());
    // Without two pads there is no live pose to place the trigger from.
    const canFire = this.presentPads().length >= 2;
    for (const touch of this.touches.values()) {
      if (taken.has(touch.id) || !isNew(touch.id)) continue;
      let bestPad: PadDef | null = null;
      let bestDist = this.cfg.padMatchMm;
      for (const pad of this.profile.pads) {
        if (this.assigned.has(pad.id) || (pad.kind === 'trigger' && !canFire)) continue;
        const at = padPosition(pad, this.raw);
        const d = Math.hypot(touch.x - at.x, touch.y - at.y);
        if (d <= bestDist) {
          bestDist = d;
          bestPad = pad;
        }
      }
      if (!bestPad) continue;
      this.assigned.set(bestPad.id, touch.id);
      this.lostAt.delete(bestPad.id);
      if (bestPad.kind === 'trigger') this.triggerDown(t);
    }
  }

  private solve(): void {
    const pads = this.presentPads();
    const points: Point[] = pads.map((p) => this.touches.get(this.assigned.get(p.id)!)!);
    const fit = fitTransform(pads, points);
    this.raw.x = fit.x;
    this.raw.y = fit.y;
    this.raw.heading += wrapAngle(fit.heading - this.raw.heading);
    this.fitError = fit.rms;
  }

  private filter(t: number): void {
    const dt = (t - this.lastFilterT) / 1000;
    if (dt <= 0) return; // a second event in the same frame; the next one catches up
    this.posFilter.step(dt, this.raw.x, this.raw.y);
    this.headingFilter.step(dt, this.raw.heading);
    this.lastFilterT = t;
    this.publishPose();
  }

  private publishPose(): void {
    this.out.x = this.posFilter.value[0]!;
    this.out.y = this.posFilter.value[1]!;
    this.out.heading = wrapAngle(this.headingFilter.value[0]!);
    this.out.confidence = Math.max(0, Math.min(1, 1 - this.fitError / this.cfg.dropErrorMm));
  }

  // ---- losing the piece ----

  /** No rigid pads are left. Work out whether the piece was lifted. */
  private decide(t: number): void {
    this.decidingSince ??= Math.max(...this.rigidPads.map((p) => this.lostAt.get(p.id) ?? -Infinity));
    if (this.assigned.has('LIFT')) return; // wait for LIFT or the timeout
    this.loseBySpread('spread', t);
  }

  /** Let go and the pads leave together. Lift it and they leave one after another. */
  private loseBySpread(reason: LossReason, t: number): void {
    const spreadMs = this.spreadAt(t);
    this.lose(isLift({ spreadMs }, this.cfg.liftGapMs) ? 'LIFTED' : 'RELEASED', reason, spreadMs, t);
  }

  private checkTimeouts(t: number): void {
    if (!this.isActive) return;
    this.forgetDropouts(t);
    if (this.rival && t - this.rival.since >= this.cfg.switchMs) this.switchMatch(t);
    if (this.decidingSince !== null && t - this.decidingSince >= this.cfg.liftTimeoutMs) {
      this.lose('LIFTED', 'lift-held', null, t);
    } else if (this.onePadSince !== null && t - this.onePadSince >= this.cfg.onePadHoldMs) {
      this.loseBySpread('one-pad', t);
    } else if (this.poorFitSince !== null && t - this.poorFitSince >= this.cfg.dropErrorMs) {
      this.lose('RELEASED', 'poor-fit', null, t);
      this.sample(t);
    }
  }

  private lose(
    decision: 'RELEASED' | 'LIFTED', reason: LossReason, spreadMs: number | null, t: number,
  ): void {
    this.triggerUp(t);
    const order = [...this.lostAt].map(([pad, at]) => ({ pad, t: at })).sort((a, b) => a.t - b.t);
    // FIRE is lost on every button press. Only list it if it went with the rest.
    const firstPosition = order.find((o) => o.pad !== this.firePad?.id)?.t ?? t;
    const report: LossReport = {
      t, decision, reason, spreadMs,
      order: order.filter((o) => o.pad !== this.firePad?.id || o.t >= firstPosition),
    };
    this.clearTracking();
    this.setStatus(decision);
    if (reason === 'cancelled') this.emit({ type: 'cancelled', t });
    this.emit({ type: decision === 'LIFTED' ? 'lifted' : 'released', t });
    for (const l of this.lossListeners) l(report);
  }

  // ---- trigger ----

  private triggerDown(t: number): void {
    if (t - this.lastTriggerUp < this.cfg.triggerDebounceMs) return; // contact bounce
    this.out.triggerDown = true;
    this.emit({ type: 'triggerDown', t });
  }

  private triggerUp(t: number): void {
    if (!this.out.triggerDown) return;
    this.out.triggerDown = false;
    this.lastTriggerUp = t;
    this.emit({ type: 'triggerUp', t });
  }
}
