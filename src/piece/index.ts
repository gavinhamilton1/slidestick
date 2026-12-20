/** Public API of the piece tracker. Import from here, not from the files. */
export type {
  CalibrationConfig, ControllerTracker, FrameSource, PadDef, PadId, PieceEvent, PieceProfile, PieceState, PieceStatus,
  Pose, SimulatorConfig, SolverConfig, TouchFrame, TouchPoint, TrackerConfig,
} from './types';
export { boardSet, piece2, piece3, pieceSet, slidestick } from './profiles';
export { identifyPiece, PieceSetTracker, type PieceSetConfig } from './pieceSet';
export { padPosition } from './solver';
export { hasTouchSupport, TouchSource } from './touchSource';
export { bindSimulatorInput, PieceSimulator, type SimulatorMode } from './simulator';
export { PieceTracker, type LossReport, type TrackerDebug } from './tracker';
export { PairSimulator, PairTracker, type PairConfig } from './pair';
export {
  FingerPairTracker, FingerTracker, type FingerConfig, type FingerOptions,
} from './fingers';
export { findContacts, type Contacts } from './contacts';
export { Calibrator, explainMismatch, type CalibrationStatus, type Mismatch } from './calibration';
export {
  parseTrace, replayTrace, TracePlayer, TraceRecorder, type Trace, type TrialKind,
} from './recorder';
export {
  DepartureWatcher, isLift, spreadAccuracy, suggestSpread, type Departure, type DepartureTrial,
} from './departure';
