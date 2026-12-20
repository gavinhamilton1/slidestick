/** Shared types for piece tracking. Nothing in piece/ knows about any game. */

export type PadId = 'TAIL' | 'LEFT' | 'RIGHT' | 'LIFT' | 'FIRE';

export interface PadDef {
  id: PadId;
  x: number; // mm
  y: number; // mm
  kind: 'rigid' | 'lift' | 'trigger';
}

export interface PieceProfile {
  id: string;
  pads: PadDef[];
  symmetryDeg: number; // 360 when only one way round fits, as with the Slidestick
}

export type PieceStatus = 'ABSENT' | 'TRACKING' | 'RELEASED' | 'LIFTED';

export interface PieceState {
  status: PieceStatus;
  x: number; // mm from the left of the play area
  y: number; // mm from the top of the play area
  heading: number; // radians, 0 = right, clockwise positive
  triggerDown: boolean;
  confidence: number; // 0 to 1, from the fit error
}

export type PieceEvent =
  | { type: 'acquired' | 'released' | 'lifted' | 'cancelled'; t: number }
  | { type: 'triggerDown' | 'triggerUp'; t: number };

export interface TouchPoint {
  id: number;
  x: number; // CSS px from the left of the play area
  y: number; // CSS px from the top of the play area
  // As the browser reports them, for recordings only. Many screens send 0 or a constant.
  radiusX?: number; // CSS px
  radiusY?: number; // CSS px
  force?: number; // 0 to 1
}

export type FrameKind = 'start' | 'move' | 'end' | 'cancel';

/** Every touch still active after one browser event, plus the ids it changed. */
export interface TouchFrame {
  t: number; // ms, the event's own timeStamp
  kind: FrameKind;
  touches: TouchPoint[];
  changed: number[];
}

export type FrameListener = (frame: TouchFrame) => void;

/** Anything that produces touch frames: the DOM, the simulator or a replay. */
export interface FrameSource {
  onFrame(listener: FrameListener): () => void;
  /** Called once per animation frame. Sources that are event driven ignore it. */
  update(now: number): void;
  dispose(): void;
}

/** What a game needs from whatever is steering it: a piece or a hand. */
export interface ControllerTracker {
  readonly state: Readonly<PieceState>;
  onEvent(listener: (e: PieceEvent) => void): () => void;
  handleFrame(frame: TouchFrame): void;
  /** Call once per animation frame. */
  tick(t: number): void;
}

export interface Pose {
  x: number;
  y: number;
  heading: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface OneEuroConfig {
  minCutoffHz: number;
  /** Extra cutoff in Hz per unit of speed (mm/s, or rad/s for heading). */
  beta: number;
  derivativeCutoffHz: number;
  /**
   * Catch-up terms added to the standard filter. With all of them at 0 this is
   * a plain One Euro filter. See the note in filter.ts.
   */
  speedFloor: number; // speed below this is treated as noise
  trailGain: number; // extra cutoff in Hz per unit the output trails by
  trailFloor: number; // trailing by less than this is treated as noise
  trailCutoffHz: number; // smoothing used to measure the trailing distance
}

export interface SolverConfig {
  maxTouches: number;
  acquireMaxRmsMm: number;
  acquireMarginMm: number;
}

export interface TrackerConfig extends SolverConfig {
  /** Frames averaged before a match is accepted. It may take more if unclear. */
  acquireMinFrames: number;
  acquireMaxFrames: number;
  /** While tracking, move to another match that is this much better for this long. */
  switchMarginMm: number;
  switchMs: number;
  padMatchMm: number;
  dropErrorMm: number;
  dropErrorMs: number;
  onePadHoldMs: number;
  /** Pads leaving at least this far apart, from first to last, count as a lift. */
  liftGapMs: number;
  /** One pad missing this long, with the rest still down, has only dropped out. */
  dropoutMs: number;
  /** Any pad missing this long can't be part of the piece leaving. */
  departMaxMs: number;
  liftTimeoutMs: number;
  triggerDebounceMs: number;
  /** When events stop arriving, keep feeding the filter after this long. */
  idleRefeedMs: number;
  positionFilter: OneEuroConfig;
  headingFilter: OneEuroConfig;
}

export interface CalibrationConfig extends SolverConfig {
  holdMs: number;
  stillPx: number;
  minPxPerMm: number;
  maxPxPerMm: number;
  outerPadsMaxRmsMm: number;
  centreReachMm: number;
  contactScaleWeightMm: number;
}

export interface SimulatorConfig {
  frameMs: number;
  liftGapMs: number;
  noiseMm: number;
  wheelDegPerPx: number;
  keyDegPerSec: number;
}
