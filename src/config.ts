/** Every tunable number. Sections refer to the build spec. */
import type {
  CalibrationConfig, FingerConfig, PairConfig, PieceSetConfig, SimulatorConfig, SolverConfig, TrackerConfig,
} from './piece';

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
  liftGapMs: 18, // first pad lost to last, tunable in the Touch Lab. 4.5 timed only LIFT, at 12
  dropoutMs: 200,
  departMaxMs: 1000,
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
  // Only used to explain a failed match, never to accept one.
  outerPadsMaxRmsMm: 1,
  centreReachMm: 5,
  contactScaleWeightMm: 2, // how far the contact view trusts the expected size
};

const simulator: SimulatorConfig = {
  frameMs: 1000 / 60,
  liftGapMs: 25, // 4.7
  noiseMm: 1, // 4.7
  wheelDegPerPx: 0.25,
  keyDegPerSec: 180,
};

const pair: PairConfig = {
  reachMm: 30, // past the nose, and short of any other piece
  clusterMm: 20, // neighbouring pads are 13 to 18 mm apart
};

/** Several different pieces, told apart by where their pads are. */
const pieceSet: PieceSetConfig = {
  clusterMm: pair.clusterMm,
  minFrames: tracker.acquireMinFrames,
  maxFrames: tracker.acquireMaxFrames,
  claimMs: 400, // give up on a match if it isn't tracking by then
};

/**
 * The board game bases are closer together than the Slidesticks are, about
 * 1.6 mm apart, so a 1 mm lead would turn most good readings away.
 */
const boardTracker: TrackerConfig = { ...tracker, acquireMarginMm: 0.5 };

/** Playing with a bare hand. */
const fingers: FingerConfig = {
  settleMs: 120,
  graceMs: 200,
  rejoinMm: 25,
  reachMm: 110,
  turnGain: 1.5,
  triggerDebounceMs: tracker.triggerDebounceMs,
  idleRefeedMs: tracker.idleRefeedMs,
  positionFilter: tracker.positionFilter,
  headingFilter: tracker.headingFilter,
};
/** Two hands: how far over the middle line a tracked hand can put a finger. */
const fingerCrossMm = 60;

/** The two player puck game. Units are mm and seconds. */
const duel = {
  stepHz: 120,
  match: {
    target: 3, targets: [1, 3, 5, 7],
    minutes: 2, minuteOptions: [1, 2, 3, 5],
  },
  player: {
    ringRadius: 27, // just outside the piece, so the goal can be seen
    openingRad: 80 * DEG, // the goal, centred on the nose
    edgeMargin: 18, // half the width of the piece
    neutralFraction: 0.08, // of the table's length, kept clear on each side of the middle
    maxPushSpeed: 400, // the most a piece can add to a puck
  },
  puck: { radius: 4, speed: 150, minSpeed: 100, maxSpeed: 330, lifeS: 5 },
  penaltyS: 3,
  exposedWithinRad: 45 * DEG,
  drawMarginS: 0.05,
  goalPauseS: 1.6,
  countdownS: 3,
  abandonedS: 4, // with nobody holding a piece, the match stops after this
  keyboard: { moveSpeed: 130, turnDegPerS: 200 },
  bot: { moveSpeed: 80, turnSpeed: 4.5, reactS: 0.7, lapse: 0.3, fireMinS: 0.6, fireMaxS: 1.8, aimError: 0.16 },
};

/** The board strategy game. Units are mm, for a board the width of an 11 inch tablet. */
const ember = {
  boardWidth: 227, // reaches grow and shrink with the real width
  minBoard: { width: 180, height: 130 },
  movesPerTurn: 2,
  firstTurnMoves: 1, // going first is an advantage
  reach: { dragon: 75, hero: 55, guard: 42, scout: 85 },
  carryReach: 36,
  body: 30, // the closest the middles of two pieces can be
  guardZone: 42, // enemies can't slide closer to a guard than this
  touch: 44, // end a move this close to an enemy and you attack it
  help: 60, // pieces this close to the one attacked join in
  fireWidth: 13, fireFromStart: 8, fireFromEnd: 14, fireTurns: 2,
  emberHeat: 26, // only a hero can get closer than this
  pickUp: 16,
  fuseTurns: 8, // the ember flares after lying this long, so nobody can wait for ever
  flareRadius: 48,
  home: 38, // depth of each castle
  edge: 16,
  outTurns: 2,
  minMove: 8, // less than this and the piece hasn't moved
  slideStep: 1.5,
  grip: {
    fingerMm: 22, // how close to a piece a finger has to be
    fingerDelayMs: 120, // so the first pad of a real piece isn't taken for a finger
    settleMs: 400, // a real piece must be let go for this long to end its move
    placeMm: 10, // how far out a real piece can be before we ask for it to be put back
  },
  bot: { speed: 130, pauseS: 0.45 },
};

/** The block building game. Life and damage are in half hearts, and heights in blocks. */
const bedrock = {
  columns: 6, rows: 8, // each player's back row is at one end
  maxHeight: 4,
  crystalsToWin: 3,
  crystalsEach: 3, // buried in each half
  days: 20, // turns each, and then night falls
  life: 8,
  maxHit: 4, // the most one turn can take, so nothing goes from full life to out
  hit: { dragon: 4, hero: 3, guard: 2, scout: 1 },
  highGround: 1, // extra when attacking from above
  fallFree: 1, // levels that can be fallen without getting hurt
  climb: { dragon: 2, hero: 1, guard: 1, scout: 2 },
  flight: 3,
  fireRange: 2,
  fireRest: 2, // counts down at the start of each of your turns
  scoutDigs: 2,
  outTurns: 3,
  backLife: 4,
  heroLives: 2,
  startEarth: 3,
  stealReach: 1, // levels above its own that a piece can steal from
  // On a screen too small for the printed pieces, the squares a piece can reach grow.
  zoom: {
    pieceMm: 38, // the bases are up to 36 mm across
    smallMm: 5.5, // the squares out of reach get no smaller than this, if there is room
    reachMm: 16, // nor the ones in reach than this
    movedMm: 9, // a printed piece that has gone less than this has stayed where it was
    settleMs: 400, // it has to be let go for this long to count as put down
    fingerDelayMs: 120, // so the first pad of a printed piece isn't taken for a finger
  },
  // The turn passes by itself this long after there is nothing left to do, so there is
  // time to undo. It waits longer when one of your pieces is in danger.
  passAfterS: 1.5,
  passInDangerS: 3.5,
  hints: 3,
  bot: {
    easy: { look: 0, pick: 6 }, normal: { look: 4, pick: 2 }, hard: { look: 14, pick: 1 },
    pauseS: 0.55,
    value: {
      stacked: 110, carried: 50, carriedStep: 5, nearCrystal: 1.6, buried: 2, life: 4.5, out: 12,
      heroDown: 70, stealable: 14, beaconBase: 5, escort: 1, chase: 1.5, raid: 4, lastHero: 2,
    },
  },
};

/**
 * The 4 v 4 crystal game. Each player holds one piece in one of their three
 * boxes, and random lines across the board decide who hits.
 */
const showdown = {
  boxes: 3, // on each side
  steps: 5, // from the start to the other side's crystal
  pieceMm: 38, // the box a printed piece needs
  // Defence is the piece's life: a hit takes the attack off it.
  cards: {
    dragon: { attack: 4, defence: 8 },
    hero: { attack: 3, defence: 9 },
    scout: { attack: 2, defence: 5 },
    guard: { attack: 1, defence: 10 },
  },
  scoutTwice: false, // whether the scout can play two rounds running
  holdS: 0.8, // both pieces held still this long before the lines are drawn
  drawS: 2.2, // the lines being drawn
  showS: 2.4, // the result, before the next round
  bot: {
    easy: { wander: 1 }, normal: { wander: 0.3 }, hard: { wander: 0 }, // how often it picks at random
    value: { defence: 1, out: 8, step: 2.2, stepPower: 1.6, sure: 2.5, guard: 0.6 },
  },
};

/** Linking screens together. Units are mm and seconds. */
// ---- portal clash ----
const clash = {
  // The numbers on the cards and the boxes are Showdown's.
  vault: 10, // hits to fill it, which wins the Time Crystal. Redraw its pictures if you change it: scripts/vault-gauges.mjs
  rest: { dragon: 2, hero: 1, scout: 1, guard: 1 }, // rounds a piece sits out after it plays
  battles: 2, // won to win a best of 3
  // Who can fire from the Time Crystal, once each in a battle. It hits every box at this much of their attack, rounded up.
  crystal: { kinds: ['dragon', 'hero'] as readonly string[], power: 0.5 },
  chargeS: 0.8, // holding a piece still for this long charges it
  leakS: 0.5, // a full charge drains away in this long once it's let go
  graceS: 0.12, // a piece can flicker out for this long without losing any charge
  botWaitS: [0.1, 0.5] as const, // how long the computer takes to start charging after you
  bot: {
    easy: { wander: 1 }, normal: { wander: 0.4 }, hard: { wander: 0 }, // how often it picks at random
    value: { defence: 1, attack: 1.5, energy: 4, scouted: 1.3, crystal: 2.5 },
    crystal: 0.2, // how often it uses the crystal when it's picking at random and could
  },
  // The show, in seconds from both being charged.
  meetS: 0.35, // to see who the other side has played
  aimS: 0.6, // to show where a shot will go, before it is fired
  nextS: 0.55, // between one side's shot landing and the other's turn
  fireS: 0.75, // from firing to landing
  beamS: 0.22, // how long a laser takes to cross
  freezeS: 0.09, // everything stops for a moment on a hit
  energyS: 0.9, // from the hit to the vault
  restS: 0.9, // to look at the result
  newsS: 1.5, // big news, like both vaults filling together
  growS: 1.5, // the winners' celebration: the crystal comes forward
  shineS: 0.5, // stays there for a moment
  floatS: 1.3, // goes over to them
  cheerS: 3.6, // and they jump about round it
  saysSize: 0.36, // the biggest instructions on the board, next to a box
  saysMinPx: 20,
  maxParticles: 700,
  maxPixelRatio: 2,
  slowFrameMs: 24, // slower than this for a while, and the picture gets simpler
};

const link = {
  code: { letters: 'BCDFGHJKLMNPQRSTVWXZ', length: 5 }, // no vowels, so it never spells anything
  maxScreens: 4,
  maxMessage: 4000, // characters
  maxMessagesPerS: 120,
  layout: { snapRad: 25 * DEG },
  minSwipe: 20,
  gap: { start: 20, min: 0, max: 60 }, // between the two pictures, so it includes both borders
  resized: 2, // a bigger change than this means the tablet was turned round
  grid: 20,
  ball: { radius: 8, stepHz: 120, friction: 110, minGapSpeed: 80, maxGapMm: 90 },
  grab: 18, // how close to the ball a finger has to be
  maxThrow: 500,
  throwMs: 80, // how far back to look for the speed of a drag
  sendMs: 25,
  // A finger landing like this came from the other screen, even a little before we hear so.
  crossed: { withinMs: 2000, withinMm: 60, earlyMs: 400 },
  pingMs: 2000,
};

/** For the games that are only played upright. */
const portrait = {
  aspect: 158 / 227, // the play area on a computer, like an 11 inch tablet
  squareRatio: 1.2, // wider than this is sideways, and anything less is nearly square
};

const game = {
  stepHz: 120, // 7
  maxFrameMs: 100, // longer stalls are skipped, not simulated
  minArenaSideMm: 120, // 6.2
  simulatorArenaMm: { width: 158, height: 227 }, // an 11 inch tablet, held upright
  start: { x: 0.5, y: 0.78 }, // where the rocket waits, as parts of the arena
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
  entry: {
    warningS: 0.8, clearanceMm: 50, // 6.4
    depth: 2 / 3, // how far down the arena enemies can come from, because a hand hides the rest
    aimX: [0.3, 0.7], aimY: [0.45, 0.85], // where they head for, as parts of the arena
  },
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
    height: 1 / 3, // the middle of its orbit, from the top
  },
  flow: { slowScale: 0.25, slowMaxS: 1.5, countdownS: 1, endDelayS: 1.4 }, // 6.1
  hud: { fadeDistanceMm: 30, fadedAlpha: 0.3 }, // 6.2
  pools: { shots: 48, enemyShots: 160, particles: 500 },
};

export const CONFIG = {
  portrait,
  game,
  duel,
  ember,
  bedrock,
  showdown,
  clash,
  link,
  piece: { tracker, boardTracker, pair, pieceSet, fingers, fingerCrossMm, calibration, simulator },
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
    trialSettleMs: 600, // and then this much longer before each prompt
    // The same rules as the tracker, but these work before the piece is tracked.
    departure: {
      minPads: 3, // so it still works if the centre pad isn't registering
      settleMs: 100, // pads must be down this long before we time them leaving
      dropoutMs: tracker.dropoutMs,
      maxMs: tracker.departMaxMs, // stop waiting for the last pad after this
    },
    spreadMinMs: 1,
    spreadMaxMs: 150,
    spreadChartMs: 60, // the charts show at least this much
    lossLogLength: 8,
    recordingMaxMs: 180_000,
    gridMm: 10,
    contactPxPerMm: 6, // the enlarged pads shown while calibrating
    replayTailMs: 500,
  },
};
