/** Every number for the driving game. Distances on the piece are in mm, and in the city they are in metres. */
const DEG = Math.PI / 180;

/** The driving tapbit, models/drive/Drive.scad. From the middle of its frame, with y towards the player. */
const piece = {
  frame: { w: 150, h: 96, corner: 7, front: 13 /* holds the clamps, and is only on the printed one */ },
  needsMm: 132, // of screen from side to side, so that all of the contacts are on it
  wheel: { x: -28, y: 0, r: 43, contactR: 32 }, // the contact is at the top when it points straight ahead
  gear: { x: 31, y: -17.5, travel: 32, across: false }, // reverse is nearest the player, then neutral, then forward
  brake: { x: 56, y: -22, travel: 22, across: false }, // off is furthest from the player
  cap: { w: 18, l: 18 }, // of a slider
  edgeMm: 15, // from the frame to the bottom of the screen, which leaves room for the front of it
  lock: 135 * DEG, // how far the wheel turns each way, where the printed one has its stops
};

const reading = {
  dead: 2 * DEG, // this near to straight is straight
  curve: 1.35, // above 1 makes the middle of the wheel gentler
  gearSlack: 0.12, // of the way between two places, past halfway, before it changes. Stops it flickering
  brakeDead: 0.08, // the first part of the handbrake does nothing, so resting a finger on it is safe
  brakeFull: 0.85,
  gapMs: 250, // a hand that comes back within this never let go
  centreS: 0.12, // how quickly a wheel drawn on the screen goes back to the middle
};

const keys = { steerPerS: 2.6, centrePerS: 4.5, most: 0.85 };

const car = {
  length: 4.5, width: 2,
  hit: { r: 1.02, out: 1.23 }, // it collides as two circles, this far in front and behind
  wheelbase: 2.7,
  steer: 34 * DEG, steerFast: 9 * DEG, fastAt: 32, // the front wheels turn less at speed
  // What the engine pulls with, and the fastest it goes, in m/s
  forward: { pull: 7, top: 16 }, reverse: { pull: 5.5, top: 6.5 },
  cornerTop: 0.5, // of its top speed with the wheel all the way round, so that it eases off by itself
  easeOff: 9, // slowing down to that. A full turn at top speed has to fit in a road
  coast: 2.6, drag: 0.0006, // in neutral, and the air
  throttleS: 0.15,
  grip: 11, // the most the tyres hold sideways, in m/s²
  hold: 9, // how quickly they stop a slide, per second
  yaw: 9, // how quickly it answers the wheel
  handbrake: { slow: 7.5, grip: 3.6, hold: 1.3, turn: 1.9 /* times the usual */, above: 4 /* m/s */ },
  skid: 1.6, // m/s sideways that marks the road
  bounce: 0.22, scrape: 0.25, spin: 0.35,
  // Every knock harder than `from`, in m/s, adds up. At 1 the car breaks down, which is three flat-out crashes
  damage: { from: 2.5, each: 0.028, power: 0.4 /* lost by then */, smoke: 0.4, bad: 0.7, stopS: 2.8 },
  stuckS: 0.6, // with its nose against something, before it says to use reverse
};

const city = {
  // T is towers, O offices, S shops, P a park and C an open car park for practising in
  plan: ['TSOPS', 'OCTSO', 'STPOT', 'SOSTC'],
  // Along each side of a block, in metres from its corner. Everything is this far in from the road
  posts: [6, 44], streetTrees: [14.5, 35.5], parked: [21.9, 28.1], postIn: 1.5,
  block: 50, road: 14, pavement: 3.5, seed: 7,
};

const mission = { ringM: 5, stopped: 0.6, holdS: 0.6 };

const camera = {
  back: 8.4, up: 3.7, ahead: 8, lookUp: 1, followS: 0.22, fov: 58, fovFast: 72, far: 420,
  tall: 1.25, // it goes further back when the view is taller than it is wide
  nearest: 2.6, clear: 0.5, shake: 0.35,
};

const screen = {
  roomMm: 3, share: 0.44, // how much of an upright screen the controls take
  wideShare: 0.5, wideSide: 0.3, // and of a wide one, up and down and on each side
  maxPixelRatio: 1.6, stepS: 1 / 120, mostSteps: 12, skids: 500, puffs: 60,
  slowMs: 21, leastPixelRatio: 0.8, // when frames take longer than this, it draws fewer pixels
};

export const DRIVE = { piece, reading, keys, car, city, mission, camera, screen };
