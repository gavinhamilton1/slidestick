/** Every number for the driving game. Distances on the piece are in mm, and in the city they are in metres. */
const DEG = Math.PI / 180;

/** The driving tapbit, models/drive/Drive.scad. From the middle of its frame, with y towards the player. */
const piece = {
  frame: { w: 150, h: 96, corner: 7, front: 13 /* holds the clamps, and is only on the printed one */ },
  needsMm: 132, // of screen from side to side, so that all of the contacts are on it
  wheel: { x: -28, y: 0, r: 43, contactR: 32 }, // the contact is at the top when it points straight ahead
  gear: { x: 31, y: -9.5, travel: 48, across: false }, // reverse is nearest the player, and then first
  brake: { x: 56, y: -22, travel: 22, across: false }, // off is furthest from the player
  cap: { w: 18, l: 18 }, // of a slider
  edgeMm: 15, // from the frame to the bottom of the screen, which leaves room for the front of it
  lock: 135 * DEG, // how far the wheel turns each way, where the printed one has its stops
};

const reading = {
  dead: 2 * DEG, // this near to straight is straight
  curve: 1.35, // above 1 makes the middle of the wheel gentler
  gearSlack: 0.12, // of a gear, past halfway, before it changes. Stops it flickering between two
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
  // What each gear pulls with, and the fastest it goes, in m/s
  gears: [{ pull: 7.5, top: 9.5 }, { pull: 5.2, top: 17.5 }, { pull: 3.7, top: 26.5 }, { pull: 2.8, top: 37 }],
  reverse: { pull: 5.5, top: 6.5 },
  bogBelow: 0.4, bogLeast: 0.16, // a high gear at a low speed hardly pulls. Parts of its top speed, and of its pull
  engineBrake: 5.5, // changing down when you are going too fast for it
  coast: 1.7, drag: 0.0006, // letting go of the wheel, and the air
  throttleS: 0.15,
  grip: 11, // the most the tyres hold sideways, in m/s²
  hold: 9, // how quickly they stop a slide, per second
  yaw: 9, // how quickly it answers the wheel
  handbrake: { slow: 7.5, grip: 3.6, hold: 1.3, turn: 1.9 /* times the usual */, above: 4 /* m/s */ },
  skid: 1.6, // m/s sideways that marks the road
  bounce: 0.22, scrape: 0.25, spin: 0.35,
  stuckS: 0.6, // with its nose against something, before it says to use reverse
};

const city = {
  // T is towers, O offices, S shops, P a park and C an open car park for practising in
  plan: ['TSOPS', 'OCTSO', 'STPOT', 'SOSTC'],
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
  maxPixelRatio: 2, stepS: 1 / 120, mostSteps: 12, skids: 500, puffs: 36,
};

export const DRIVE = { piece, reading, keys, car, city, mission, camera, screen };
