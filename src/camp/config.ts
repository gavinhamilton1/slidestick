/** Every number for Boot Camp. Distances on the piece are in mm, and on the course they are in metres. */

/** The rocker, models/camp/Rocker.scad. It rolls on a dome, so it is one touch that moves the way it is tilted. */
const piece = {
  rollMm: 17, // how far the touch moves when it is tilted all the way
  wideMm: 42, // across the base
  startMm: 7, endMm: 4, // from where it stands to a tilt, and back to level
  turn: 1.3, // how much further one way than the other, to go straight from one tilt to another
  leashMm: 18, // any further from where it stood towards or away from the player, and the whole piece has slid
  restMm: 2, restMs: 200, // when it stays this still for this long, that is where it stands
  offMm: 4, // how far from the middle of a lane it can stand
  nearMm: 10, // and how near the middle a slide has to end before left and right count again
  skewMm: 11, // a tilt forward or back while it is sliding, as nobody slides it quite straight
  screenMm: 104, // the narrowest screen that has room for all three lanes
  laneMm: 34, // between the middles of the lanes on the screen
  stickMm: 8, // past halfway before it changes lane. A full tilt from the edge of where it can stand has to be less
  stripMm: 88, // of screen at the bottom that is kept for it
  edgeMm: 44, // from the bottom of the screen to where it stands
  gapMs: 300, // off the screen for this long is a pause
};

/** Bare fingers and the mouse swipe instead. */
const swipe = { startMm: 7, againMm: 16 };

const runner = {
  lanes: 3, laneM: 2.2,
  start: 9, gain: 9, gainOver: 1100, // m/s, and the metres that most of the gain takes
  sideS: 0.055, // how quickly it gets to the next lane
  gravity: 27.5, jump: 9.1, bounce: 14.1, drop: -16, // m/s. The last is ducking in the air
  bufferS: 0.16, // a jump this early still counts when it lands
  duckS: 0.45, // the shortest duck
  width: 0.8, long: 0.25, // how near counts as touching, sideways and each way along
  chances: 3, safeS: 1.7, trip: 0.45, recoverS: 1.1, // after a knock
  tagsForChance: 25,
};

/** What gets you past it: a jump that is `h` high, a duck, or only another lane. */
const things = {
  sandbags: { by: 'jump', h: 0.8, long: 0.9 },
  log: { by: 'jump', h: 0.8, long: 0.7 },
  trench: { by: 'jump', h: 0.12, long: 2.8 },
  wire: { by: 'duck', h: 99, long: 4.5 },
  tank: { by: 'duck', h: 2.4, long: 0.6 }, // its foam gun reaches over every lane
  wall: { by: 'side', h: 99, long: 0.6 },
  lorry: { by: 'side', h: 2.3, long: 3 },
  drum: { by: 'jump', h: 0.8, long: 0.7 }, // rolls towards you
  bag: { by: 'side', h: 99, long: 0.5 }, // swings from side to side
  mat: { by: 'bounce', h: 0, long: 1.2 }, // throws you up in the air
} as const;

const course = {
  seeM: 130, firstM: 34,
  gapS: 1.75, gapFastS: 1.0, // between one row and the next
  hardAt: 1300, // metres before it is as hard as it gets
  drum: { speed: 4, from: 45 },
  bag: { period: 2.6, reach: 2.2 },
  tags: 4, tagM: 1.5, tagReach: 0.95,
  flagM: 250,
};

/** The rank you leave with, and the metres that it takes. */
const ranks = [[0, 'Recruit'], [250, 'Private'], [500, 'Corporal'], [900, 'Sergeant'], [1400, 'Captain'], [2000, 'Major'], [3000, 'General']] as const;

const camera = { back: 6.4, up: 3.9, ahead: 9, lookUp: 0.9, fov: 58, tall: 1.25, side: 0.55, far: 170, shake: 0.22 };
const screen = {
  maxPixelRatio: 2, leastPixelRatio: 1, slowMs: 21, // it draws fewer pixels if a frame takes longer than this
  shadow: 2048, puffs: 26, stepS: 1 / 120, mostSteps: 12,
};
/** Late afternoon, with the sun behind you and to the right. */
const light = { sun: [0.62, 0.6, 0.42], strength: 4.1, exposure: 1.08, fogFrom: 38, fogTo: 165 } as const;
/** How the recruit runs. */
const stride = { perM: 0.98, lift: 0.025, lean: 0.17, sway: 0.09 };

export const CAMP = { piece, swipe, runner, things, course, ranks, camera, screen, light, stride };
