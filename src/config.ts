/** Every tunable number. Sections refer to the build spec. */
import type { CalibrationConfig, SimulatorConfig, SolverConfig, TrackerConfig } from './piece';

const DEG = Math.PI / 180;

const solver: SolverConfig = {
  maxTouches: 8, // 4.3
  acquireMaxRmsMm: 2, // 4.3
  acquireMarginMm: 1, // 4.3, unique-heading pieces only
};

const tracker: TrackerConfig = {
  ...solver,
  acquireMinFrames: 3, // 4.3
  acquireMaxFrames: 5, // 4.3
  switchMarginMm: 1, // 4.3
  switchMs: 100, // 4.3
  padMatchMm: 4, // 4.3
  dropErrorMm: 3.5, // 4.3
  dropErrorMs: 150, // 4.3
  onePadHoldMs: 150, // 4.5
  liftGapMs: 12, // 4.5, tunable in the Touch Lab
  liftTimeoutMs: 120, // 4.5
  triggerDebounceMs: 60, // 4.6
  idleRefeedMs: 25, // longer than one 60 Hz frame
  // 4.4. Units are mm for position and radians for heading.
  positionFilter: {
    minCutoffHz: 1, beta: 0.15, derivativeCutoffHz: 1,
    speedFloor: 0, trailGain: 0, trailFloor: 0, trailCutoffHz: 1,
  },
  headingFilter: {
    minCutoffHz: 0.2, beta: 0.1 / DEG, derivativeCutoffHz: 1,
    speedFloor: 60 * DEG, trailGain: 2 / DEG, trailFloor: 1.7 * DEG, trailCutoffHz: 1,
  },
};

const calibration: CalibrationConfig = {
  ...solver,
  holdMs: 1000, // 4.2
  stillPx: 8,
  minPxPerMm: 2.5,
  maxPxPerMm: 12,
};

const simulator: SimulatorConfig = {
  frameMs: 1000 / 60,
  liftGapMs: 25, // 4.7
  noiseMm: 1, // 4.7
  wheelDegPerPx: 0.25,
  keyDegPerSec: 180,
};

const game = {
  stepHz: 120, // 7
  maxFrameMs: 100, // longer stalls are skipped, not simulated
  minArenaSideMm: 120, // 6.2
  simulatorArenaMm: { width: 227, height: 158 }, // an 11 inch tablet
  rocket: {
    hitRadius: 16, ringRadius: 27, muzzle: 29, aimLength: 40, // 6.2
    shields: 5, invulnerableS: 1.5, // 6.3
  },
  shot: { speed: 180, radius: 2, damage: 1, minGapS: 0.12 }, // 6.3
  enemyShot: { speed: 45, radius: 2.5 }, // 6.4
  combo: { killsPerStep: 5, max: 4 }, // 6.3
  enemies: { // 6.4
    large: { health: 3, radius: 10, speed: 15, score: 50 },
    small: { health: 1, radius: 5, speed: 28, score: 20 },
    drone: { health: 1, radius: 5, speed: 22, score: 30 },
    turret: { health: 4, radius: 7, speed: 0, score: 100 },
    boss: { health: 40, radius: 22, speed: 10, score: 1000 },
  },
  splitAngle: 35 * DEG,
  droneTurnRate: 2.5, // rad/s
  turret: { fireEveryS: 2.5, arriveSpeed: 20 },
  entry: { warningS: 0.8, clearanceMm: 50 }, // 6.4
  waveGapS: 2, // 6.5
  boss: { // 6.6
    openingRad: 70 * DEG,
    phase2Health: 20,
    ringSpeed: [25 * DEG, 40 * DEG],
    reverseEveryS: 6,
    burstShots: 8,
    burstEveryS: 3,
    dronesEveryS: 8,
    dronesPerLaunch: 2,
    maxDrones: 4,
    arriveSpeed: 25,
    orbitFraction: 0.12, // of the shorter side
  },
  flow: { slowScale: 0.25, slowMaxS: 1.5, countdownS: 1, endDelayS: 1.4 }, // 6.1
  hud: { fadeDistanceMm: 30, fadedAlpha: 0.3 }, // 6.2
  pools: { shots: 48, enemyShots: 160, particles: 500 },
};

export const CONFIG = {
  game,
  piece: { tracker, calibration, simulator },
  scale: {
    // Guesses used only until the device is calibrated.
    ipadPxPerMm: 132 / 25.4,
    androidPxPerMm: 160 / 25.4,
    simulatorPxPerMm: 5,
  },
  body: { widthMm: 36, lengthMm: 41.5, noseRadiusMm: 5.35, padDiameterMm: 8, firePadDiameterMm: 6.5 }, // 2.1
  lab: {
    timelineMs: 3000, // 5
    trialsPerKind: 10, // 5
    trialSettleMs: 700, // steady tracking needed before each prompt
    liftGapMinMs: 0,
    liftGapMaxMs: 60,
    lossLogLength: 8,
    recordingMaxMs: 180_000,
    gridMm: 10,
    replayTailMs: 500,
  },
};
