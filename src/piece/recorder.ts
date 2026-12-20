import { FrameEmitter } from './emitter';
import { PieceTracker, type LossReport } from './tracker';
import type {
  FrameSource, PieceEvent, PieceProfile, TouchFrame, TouchPoint, TrackerConfig,
} from './types';

export type TrialKind = 'release' | 'lift';

/** Says what the user was asked to do from time `t` until the next mark. */
export interface TraceMark {
  t: number;
  label: TrialKind;
}

export interface Trace {
  version: 1;
  profile: string;
  pxPerMm: number;
  liftGapMs: number;
  device: string;
  frames: TouchFrame[]; // px, with t counted from the start of the recording
  marks: TraceMark[];
}

export type TraceInfo = Pick<Trace, 'profile' | 'pxPerMm' | 'liftGapMs' | 'device'>;

const round = (v: number) => Math.round(v * 100) / 100;

function copyTouch(p: TouchPoint): TouchPoint {
  const copy: TouchPoint = { id: p.id, x: round(p.x), y: round(p.y) };
  if (p.radiusX !== undefined) copy.radiusX = round(p.radiusX);
  if (p.radiusY !== undefined) copy.radiusY = round(p.radiusY);
  if (p.force !== undefined) copy.force = Math.round(p.force * 10_000) / 10_000;
  return copy;
}

export class TraceRecorder {
  private start: number | null = null;
  private frames: TouchFrame[] = [];
  private marks: TraceMark[] = [];

  constructor(private readonly maxMs: number) {}

  get recording(): boolean {
    return this.start !== null;
  }

  get frameCount(): number {
    return this.frames.length;
  }

  /** Pass any touches already down, or a replay would never see them start. */
  begin(t: number, touches: readonly TouchPoint[] = []): void {
    this.start = t;
    this.frames = [];
    this.marks = [];
    if (touches.length > 0) {
      this.add({ t, kind: 'start', touches: [...touches], changed: touches.map((p) => p.id) });
    }
  }

  add(frame: TouchFrame): void {
    if (this.start === null || frame.t - this.start > this.maxMs) return;
    this.frames.push({
      t: round(frame.t - this.start),
      kind: frame.kind,
      touches: frame.touches.map(copyTouch),
      changed: [...frame.changed],
    });
  }

  mark(t: number, label: TrialKind): void {
    if (this.start !== null) this.marks.push({ t: round(t - this.start), label });
  }

  finish(info: TraceInfo): Trace {
    this.start = null;
    return { version: 1, ...info, frames: this.frames, marks: this.marks };
  }
}

/** Read a trace from JSON, rejecting anything that is not one. */
export function parseTrace(json: string): Trace {
  const data = JSON.parse(json) as Partial<Trace> | null;
  const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const ok = data !== null && data.version === 1 && typeof data.profile === 'string'
    && finite(data.pxPerMm) && data.pxPerMm! > 0 && finite(data.liftGapMs)
    && Array.isArray(data.marks) && Array.isArray(data.frames)
    && data.frames.every((f) => finite(f?.t)
      && ['start', 'move', 'end', 'cancel'].includes(f.kind)
      && Array.isArray(f.changed) && Array.isArray(f.touches)
      && f.touches.every((p) => finite(p?.id) && finite(p.x) && finite(p.y)));
  if (!ok) throw new Error('Not a version 1 touch trace');
  return data as Trace;
}

/** Plays a trace back in real time through the normal source interface. */
export class TracePlayer extends FrameEmitter implements FrameSource {
  private index = 0;
  private start: number | null = null;

  constructor(private readonly trace: Trace) {
    super();
  }

  get finished(): boolean {
    return this.index >= this.trace.frames.length;
  }

  update(now: number): void {
    this.start ??= now - (this.trace.frames[0]?.t ?? 0);
    for (;;) {
      const frame = this.trace.frames[this.index];
      if (!frame || this.start + frame.t > now) return;
      this.index++;
      this.emit({ ...frame, t: this.start + frame.t });
    }
  }

  dispose(): void {
    this.clearListeners();
  }
}

export interface ReplayResult {
  events: PieceEvent[];
  losses: (LossReport & { label: TrialKind | null })[];
}

/** Run a whole trace through a fresh tracker at once, ticking at 60 Hz. */
export function replayTrace(
  trace: Trace, profile: PieceProfile, cfg: TrackerConfig, tailMs = 500,
): ReplayResult {
  const tracker = new PieceTracker(
    profile, { ...cfg, liftGapMs: trace.liftGapMs }, trace.pxPerMm,
  );
  const result: ReplayResult = { events: [], losses: [] };
  tracker.onEvent((e) => result.events.push(e));
  tracker.onLoss((r) => {
    const label = trace.marks.filter((m) => m.t <= r.t).at(-1)?.label ?? null;
    result.losses.push({ ...r, label });
  });
  const step = 1000 / 60;
  let next = trace.frames[0]?.t ?? 0;
  for (const frame of trace.frames) {
    for (; next < frame.t; next += step) tracker.tick(next);
    tracker.handleFrame(frame);
  }
  const end = next + tailMs;
  for (; next < end; next += step) tracker.tick(next);
  return result;
}
