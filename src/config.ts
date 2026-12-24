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

/** For measuring the screen during a game. The size is limited to real tablets, so that a hand can't pass for a piece. */
const measure: CalibrationConfig = { ...calibration, minPxPerMm: 4, maxPxPerMm: 9 };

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
 * The board game bases are closer together than the Slidebits are, about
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
  clockMm: 11.5, // from the left of the table to the middle of the clock
  pauseMm: 20, // and to the pause button, just past it
  tieLabelMm: 3.4, // the size of the letters beside the tie breaker bar
  exposedWithinRad: 45 * DEG,
  drawMarginS: 0.05,
  goalPauseS: 1.6,
  countdownS: 3,
  abandonedS: 4, // with nobody holding a piece, the match stops after this
  keyboard: { moveSpeed: 130, turnDegPerS: 200 },
  bot: { moveSpeed: 80, turnSpeed: 4.5, reactS: 0.7, lapse: 0.3, fireMinS: 0.6, fireMaxS: 1.8, aimError: 0.16 },
};

/** The 4 v 4 game for Squadbits, the printed figures. */
const clash = {
  boxes: 3, // on each side
  pieceMm: 38, // the box a printed piece needs
  fingerDelayMs: 120, // so the first pad of a printed piece isn't taken for a finger
  // Defence is the piece's life: a hit takes the attack off it.
  cards: {
    dragon: { attack: 4, defence: 8 },
    knight: { attack: 3, defence: 9 },
    scout: { attack: 2, defence: 5 },
    guard: { attack: 1, defence: 10 },
  },
  vault: 10, // hits to fill it, which wins the Time Crystal. Redraw its pictures if you change it: scripts/vault-gauges.mjs
  rest: { dragon: 2, knight: 1, scout: 1, guard: 1 }, // rounds a piece sits out after it plays
  battles: 2, // won to win a best of 3
  // Who can fire from the Time Crystal, once each in a battle. It hits every box at this much of their attack, rounded up.
  // While they're up there, a shot has this chance of hitting them, and does this much of its usual damage, rounded up.
  crystal: { kinds: ['dragon', 'knight'] as readonly string[], power: 0.5, hit: 1 / 3, taken: 0.5 },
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

/** Linking screens together. Units are mm and seconds. */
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
    boss: { health: 36, radius: 22, speed: 10, score: 1000 },
    weaver: { health: 3, radius: 6, speed: 30, score: 50 },
    mine: { health: 4, radius: 6, speed: 18, score: 40 },
    gunship: { health: 24, radius: 9, speed: 0, score: 150 },
    phantom: { health: 9, radius: 6, speed: 0, score: 120 },
    pod: { health: 6, radius: 6, speed: 0, score: 60 },
    hive: { health: 96, radius: 23, speed: 10, score: 2000 },
    dread: { health: 210, radius: 24, speed: 10, score: 3000 },
  },
  /** The health at which each boss changes, which is also when it drops a power up. */
  phases: { boss: [18], hive: [64, 32], dread: [140, 70] },
  weaver: { swing: 34, swingRate: 2.6, fireEveryS: 1.7 },
  mine: { shots: 6, shotSpeed: 0.75 }, // what it lets off when it's shot, and how fast next to other shots
  gunship: { arriveSpeed: 28, swing: 28, swingRate: 0.7, fireEveryS: 2.2, shots: 3, spread: 16 * DEG },
  phantom: { speed: 70, seenS: 2.4, fireAfterS: 0.7, shots: 3, spread: 14 * DEG, clearanceMm: 55 },
  hive: {
    pods: [3, 4, 5], podOrbit: 36, podTurn: [35 * DEG, 50 * DEG, 60 * DEG], podFireEveryS: 5,
    openS: 7, // how long it can be hurt for, once its pods have gone
    fireEveryS: 2.4, shots: [3, 4, 5], spread: 17 * DEG,
    launchEveryS: 10, perLaunch: 2, maxLaunched: 3,
  },
  dread: {
    openingRad: 62 * DEG, // two of these, on opposite sides
    ringSpeed: [28 * DEG, 42 * DEG, 0],
    burstEveryS: [2.8, 3.2, 1], burstShots: [10, 8, 3], spiral: 27 * DEG,
    // It follows the rocket, holds still so there is time to get out of the way, and then fires.
    beam: { everyS: [8, 6, 5], followS: 0.6, holdS: 0.9, fireS: 0.6, halfWidth: 3 },
    launchEveryS: 11, perLaunch: 2, maxLaunched: 3,
  },
  /** Each power up takes the rocket one step along `order`, and each hit takes it one back. */
  weapons: {
    order: ['blaster', 'plasma', 'missile', 'blaster', 'missile', 'blaster', 'plasma'],
    // How far to the side of the nose each shot starts, and which way it goes.
    barrels: [
      [[0, 0]],
      [[-3.2, 0], [3.2, 0]],
      [[0, 0], [-4, -7 * DEG], [4, 7 * DEG]],
      [[0, 0], [-4, -6 * DEG], [4, 6 * DEG], [-8, -14 * DEG], [8, 14 * DEG]],
    ],
    plasma: [{ damage: 1, radius: 2 }, { damage: 1.5, radius: 2.6 }, { damage: 2, radius: 3.2 }],
    missile: { damage: 2, radius: 2.5, speed: 120, turnRate: 3, lifeS: 3, launchRad: 40 * DEG },
  },
  /** Every press heats the guns up, and more power ups make that quicker. Too hot, and they stop until they've cooled down. */
  heat: { perPress: 0.1, perPower: 0.01, coolPerS: 0.3, lockedCoolPerS: 0.2, backAt: 0.3, warnAt: 0.7 }, // parts of what they can take
  /** A rocket that stays in one place gets aimed at. It can't be shot down, so the only way out is to move. */
  strike: {
    stayMm: 34, // moving this far counts as going somewhere else
    aimS: 1.7, // from the target showing to the strike landing on it
    radius: 32, // from the middle of the rocket, and just wider than the ring, so that the target can be seen round a hand
  },
  pickup: { fall: 20, pullMm: 38, pullSpeed: 95, spareScore: 250 },
  splitAngle: 35 * DEG,
  droneTurnRate: 2.5, // rad/s
  turret: { fireEveryS: 2.5, arriveSpeed: 20 },
  entry: {
    warningS: 0.8, clearanceMm: 50, // 6.4
    depth: 2 / 3, // how far down the arena enemies can come from, because a hand hides the rest
    aimX: [0.3, 0.7], aimY: [0.45, 0.85], // where they head for, as parts of the arena
    atRocket: 0.5, // how many of them head for the rocket instead
    lostMm: 40, // how far off the screen something has to be before it counts as gone, when it never got here
  },
  waveGapS: 2, // 6.5
  boss: { // 6.6
    openingRad: 70 * DEG,
    ringSpeed: [25 * DEG, 40 * DEG],
    reverseEveryS: 6,
    burstShots: 8,
    burstEveryS: 3.6,
    dronesEveryS: 8,
    dronesPerLaunch: 2,
    maxDrones: 4,
    arriveSpeed: 25,
    orbitFraction: 0.12, // of the shorter side
    height: 1 / 3, // the middle of its orbit, from the top
  },
  flow: { slowScale: 0.25, slowMaxS: 1.5, countdownS: 1, endDelayS: 1.4, wonDelayS: 3 }, // 6.1. The station takes a while to blow up
  hud: { fadeDistanceMm: 30, fadedAlpha: 0.3 }, // 6.2
  pools: { shots: 96, enemyShots: 160, particles: 500 },
  show: {
    maxParticles: 650, maxPixelRatio: 2,
    slowFrameMs: 24, // slower than this for a while, and the picture gets simpler
    wreckS: 1.9, // from the last hit to the station blowing up
  },
};

/** The button that stops a game. In CSS pixels. */
const pause = {
  tapPx: 16, // a finger that moves further than this wasn't tapping
  sizePx: 44,
  minPx: 28, // with a mouse, in a small window
  ofTable: 0.065, // of the width of the Puck Duel table, when the window is small
  edgePx: 10, // from the side of the screen, and to whatever is next to it
};

// The DJ deck, models/deck/Deck.scad. In mm from the middle of its frame, y towards the player.
const deck = {
  frame: { w: 150, h: 114, corner: 7, front: 13 /* the part that holds the clamps, which is only on the printed one */ },
  needsMm: 140, // of screen from side to side, so that all of the contacts are on it
  // Each turns a contact round its middle
  platter: { x: -34, y: -15, r: 38, contactR: 28 },
  treble: { x: 19, y: -41.5, r: 11, contactR: 4.25 },
  bass: { x: 19, y: -14.5, r: 11, contactR: 4.25 },
  filter: { x: 19, y: 12.5, r: 11, contactR: 4.25 },
  // Each slides a contact along a line
  tempo: { x: 42.5, y: -5.5, travel: 35, across: false },
  volume: { x: 63.5, y: -5.5, travel: 35, across: false },
  cross: { x: 37.5, y: 40, travel: 50, across: true },
  play: { x: -59.5, y: 40, w: 22.5, h: 26 },
  cue: { x: -35, y: 40, w: 22.5, h: 26 },
  ab: { x: -10.5, y: 40, w: 22.5, h: 26 }, // chooses which record the deck works
  // The effects, and what each one does is chosen on the screen
  fx1: { x: 41.8, y: -44.5, w: 18.5, h: 18.5 },
  fx2: { x: 62.4, y: -44.5, w: 18.5, h: 18.5 },
  cap: { w: 18, l: 18 }, // of a slider
  edgeMm: 15, // from the controls to the bottom of the screen, which leaves room for the front of the frame
  // How far from where it should be a contact can land, so the frame can be a little out of place
  reach: { turn: 6, slide: 7, pad: 10 },
  gapMs: 250, // a contact that comes back within this cut out, rather than being let go
  // Finding the middle of something that turns. A step is a part of the contact's distance from the middle
  fit: { step: 0.08, points: 90, minTurnDeg: 200, maxShiftMm: 5, maxErrorMm: 1 },
  // A finger on the deck that is drawn on the screen can land anywhere on a control
  finger: { slide: 10, pad: 3, middleMm: 5 /* too near the middle of the jog wheel to tell which way it goes */ },
  mix: {
    tempoRange: 0.16, // faster or slower, at the ends of the slider
    knobDeg: 135, // from the middle to all of a knob's effect
    snap: { tempo: 0.02, knob: 0.06 }, // this near the middle is the middle
    degPerS: 200, // the speed of a record
    maxSpeed: 8,
    speedS: 0.02, // smooths the jog wheel between touches
  },
  sound: {
    master: 0.8,
    openHz: 20000, shutHz: 20, // filters that do nothing
    lowHz: 250, highHz: 3500, // the filter knob turned all the way each way
    bassHz: 180, bassCutDb: -30, bassBoostDb: 7,
    trebleHz: 3500, trebleCutDb: -30, trebleBoostDb: 7,
    jumpS: 0.08, lean: 0.05, // how the screen's clock follows the sound's
  },
  effects: {
    first: ['echo', 'stutter'], // until somebody chooses
    beatS: 0.5, // when the track has no steady beat
    drums: 0.85, soft: 0.5, // how loud they are, and a soft hit next to a hard one
    tryS: 1.6, // how long you hear one for when you choose it
    // How many beats each one lasts, or takes to go round
    record: {
      echo: { beats: 0.75, again: 0.6 /* how much of each repeat is left in the next */, level: 0.8 },
      hall: { beats: 0, seconds: 2.8, level: 1.1 },
      stutter: { beats: 0.5 },
      roll: { beats: 0.125 },
      reverse: { beats: 0 },
      brake: { beats: 1.2 },
      chop: { beats: 0.25 },
      wobble: { beats: 0.5, lowHz: 180, highHz: 3800, ring: 0.3 },
      jet: { beats: 8, lowS: 0.0004, highS: 0.007 },
      phone: { beats: 0, midHz: 1500, ring: 0.9, push: 2.6 },
      crush: { beats: 0, hz: 5500, steps: 14 },
    },
  },
  beats: {
    perS: 200, lowHz: 150,
    slowest: 70, fastest: 180, usual: 122, spread: 0.7, // in octaves
    pieceS: 10, pieces: 24, shortestS: 8,
    half: 0.85, // how strong a kick has to be at half the speed
    fine: 0.06, steps: 12, // how finely to look for the exact speed, and how far each way
    nearly: 0.95, // a whole number has to fit about as well
    loud: 0.2, minGain: 0.4, maxGain: 2.5,
  },
  music: {
    longestS: 12 * 60, shortestS: 45, biggestMb: 150, results: 30,
    slowest: 70, fastest: 180, // from Kevin MacLeod, because some of his have no beat to mix
    keepMb: 600, // of downloaded music on the device, before the oldest makes room
  },
  screen: {
    roomMm: 3, // round the deck when it is drawn on the screen
    deckShare: 0.52, // the most of the screen's height it can take
    maxPixelRatio: 2,
    waveS: 6, // how much of a track is across the screen
    waveSmallS: 3.5, // on a narrow one
    narrowPx: 600,
    barPx: 4, // of the waves
    crowdPx: 64, // people need this much room to dance
  },
  key: { crossPerS: 0.8, volumePerS: 0.8, nudgeDegPerS: 240 },
};

export const CONFIG = {
  deck,
  pause,
  portrait,
  game,
  duel,
  clash,
  link,
  piece: { tracker, boardTracker, pair, pieceSet, fingers, fingerCrossMm, calibration, measure, measureChange: 0.02 /* a smaller difference than this isn't why a piece was missed */, simulator },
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
    replayTailMs: 500,
  },
};
