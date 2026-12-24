import { describe, expect, it } from 'vitest';
import { CAMP } from '../../src/camp/config';
import { laneX, type Thing } from '../../src/camp/course';
import { readRocker, RockerReader, SwipeReader, type Orders, type Point, type Tilt } from '../../src/camp/reader';
import { CampWorld } from '../../src/camp/world';

const P = CAMP.piece, T = CAMP.things, STEP = CAMP.screen.stepS;

const TILTS = { forward: 0, right: 1, back: 2, left: 3 } as const, WAYS = ['level', 'forward', 'back', 'left', 'right'] as const;
/** The rocker's touches, in mm, with its middle at x, y. */
function rocker(tilt: Tilt, x: number, y: number, turn = 0): Point[] {
  const w = P.pairMm / 2, t = P.tiltPairMm / 2;
  const at: [number, number][] = tilt === 'level' ? [[-w, -w], [w, -w], [-w, w], [w, w]] : [[-t, -P.pivotMm], [t, -P.pivotMm], [0, -P.pivotMm - P.tiltMm]];
  const all = turn + (tilt === 'level' ? 0 : (TILTS[tilt] * Math.PI) / 2), c = Math.cos(all), s = Math.sin(all);
  return at.map(([a, b]) => ({ x: x + a * c - b * s, y: y + a * s + b * c }));
}
const orders = () => {
  const said: string[] = [];
  const o: Orders = { lane: (n) => said.push(`lane ${n}`), side: (b) => said.push(`side ${b}`), jump: () => said.push('jump'), duck: (on) => said.push(on ? 'duck' : 'up') };
  return { said, o };
};

describe('the rocker', () => {
  it('is read level and tilted each way, wherever it is, crooked or on a screen whose size is a bad guess', () => {
    let n = 7;
    const noise = () => { n = (n * 48271) % 2147483647; return (n / 2147483647 - 0.5) * 2; };
    for (const tilt of WAYS) for (const scale of [0.9, 1, 1.12]) for (const turn of [-0.26, 0, 0.26]) for (let i = 0; i < 40; i++) {
      const points = rocker(tilt, 80, 40, turn).map((p) => ({ x: p.x * scale + noise() * 0.8, y: p.y * scale + noise() * 0.8 }));
      const r = readRocker(points.sort(() => noise()));
      expect(r?.tilt, `${tilt} ${scale} ${turn}`).toBe(tilt);
      expect(Math.abs(r!.x / scale - 80)).toBeLessThan(4);
    }
  });

  it('still reads level with any one pad missing, and never guesses from two', () => {
    const all = rocker('level', 80, 40);
    all.forEach((_, i) => expect(readRocker(all.filter((_, j) => j !== i))?.tilt).toBe('level'));
    for (const tilt of WAYS) {
      const p = rocker(tilt, 80, 40);
      for (const a of p) for (const b of p) if (a !== b) expect(readRocker([a, b])).toBeNull();
    }
  });

  it('gives one order for each move, and none on the way', () => {
    const { said, o } = orders(), r = new RockerReader(o, 80, 5);
    let t = 0;
    const show = (points: Point[]) => r.handleFrame({ t: (t += 16), kind: 'move', changed: [], touches: points.map((p, id) => ({ id, x: p.x * 5, y: p.y * 5 })) });
    show(rocker('level', 80, 40));
    expect([said, r.away]).toEqual([[], false]);
    const pair = rocker('forward', 80, 40).slice(0, 2);
    show(pair); show(rocker('forward', 80, 40)); show(rocker('forward', 81, 41)); show(pair); show(rocker('level', 80, 40));
    expect(said.splice(0)).toEqual(['jump']);
    show(rocker('back', 80, 40)); show(rocker('back', 82, 40));
    expect(said.splice(0)).toEqual(['duck']);
    show(rocker('level', 80 + P.laneMm / 2 + 2, 40)); // only just over the line
    expect(said.splice(0)).toEqual(['up']);
    show(rocker('level', 80 + P.laneMm, 40)); show(rocker('level', 80 - P.laneMm, 40));
    expect(said.splice(0)).toEqual(['lane 2', 'lane 0']);
    // Tilting is one lane at a time, however long it is held, and the rocker doesn't have to move.
    show(rocker('level', 80, 40)); said.length = 0;
    show(rocker('left', 80, 40)); show(rocker('left', 79, 41)); show(rocker('left', 80, 40).slice(0, 2)); show(rocker('level', 80, 40)); show(rocker('right', 80, 40)); show(rocker('level', 80, 40));
    expect(said.splice(0)).toEqual(['side -1', 'side 1']);
    // Tilting by accident on the way to the next lane still ends up in that lane.
    show(rocker('right', 88, 40)); show(rocker('level', 80 + P.laneMm, 40));
    expect(said.splice(0)).toEqual(['side 1', 'lane 2']);
    show([]);
    r.update(t + P.gapMs - 1);
    expect(r.away).toBe(false);
    r.update(t + P.gapMs + 1);
    expect(r.away).toBe(true);
  });
});

it('a swipe is one order, and swiping down ducks until the finger lifts', () => {
  const { said, o } = orders(), r = new SwipeReader(o, 5);
  const swipe = (dx: number, dy: number) => {
    r.handleFrame({ t: 0, kind: 'start', touches: [{ id: 1, x: 300, y: 300 }], changed: [1] });
    for (let i = 1; i <= 12; i++) r.handleFrame({ t: i * 10, kind: 'move', touches: [{ id: 1, x: 300 + (dx * 5 * i) / 12, y: 300 + (dy * 5 * i) / 12 }], changed: [1] });
  };
  const lift = () => r.handleFrame({ t: 200, kind: 'end', touches: [], changed: [1] });
  swipe(15, 2); lift();
  expect(said.splice(0)).toEqual(['side 1', 'up']);
  swipe(-15, 0); lift();
  expect(said.splice(0)).toEqual(['side -1', 'up']);
  swipe(1, -40); lift();
  expect(said.splice(0).filter((s) => s === 'jump')).toEqual(['jump']);
  swipe(0, 14);
  expect(said.splice(0)).toEqual(['duck']);
  lift();
  expect(said).toEqual(['up']);
});

/** Clears the course, and puts one thing in front of the runner. */
function facing(kind: Thing['kind'], lane = 1): CampWorld {
  const w = new CampWorld(1);
  Object.assign(w.course, { things: [{ id: 1, kind, z: 20, x: laneX(lane), wide: false, swing: 0, rolling: false, done: false }], tags: [], nextZ: 1e9 });
  return w;
}
const run = (w: CampWorld, to: number, each: () => void = () => {}) => { while (w.z < to && !w.out) { each(); w.step(STEP); } };

describe('the course', () => {
  it('each thing knocks you unless you do what gets you past it', () => {
    for (const kind of Object.keys(T) as Thing['kind'][]) {
      if (kind === 'mat' || kind === 'bag') continue;
      const knocked = (each: (w: CampWorld) => void) => { const w = facing(kind); run(w, 32, () => each(w)); return w.chances < CAMP.runner.chances; };
      expect(knocked(() => {}), kind).toBe(true);
      const start = 20 - (kind === 'trench' ? 0.6 : 1.9);
      expect(knocked((w) => { const thing = w.course.things[0]; if (thing && w.y === 0 && w.vy === 0 && thing.z - w.z < 20 - start && thing.z > w.z) w.jump(); }), `jumping ${kind}`).toBe(T[kind].by !== 'jump');
      expect(knocked((w) => w.duck(w.z > 17)), `ducking ${kind}`).toBe(T[kind].by !== 'duck');
      expect(knocked((w) => w.goTo(0)), `going round ${kind}`).toBe(false);
    }
  });

  it('three knocks and you are out, and tags give one back', () => {
    const w = facing('wall');
    run(w, 20);
    expect([w.chances, w.speed < 8]).toEqual([2, true]);
    w.course.tags = Array.from({ length: 25 }, (_, i) => ({ id: i, x: 0, y: 0.9, z: w.z + 2 + i * 0.5, got: false }));
    run(w, w.z + 20);
    expect([w.tags, w.chances]).toEqual([25, 3]);
    for (let i = 0; i < 3; i++) { w.safe = 0; w.course.things = [{ id: 9, kind: 'wall', z: w.z + 3, x: 0, wide: false, swing: 0, rolling: false, done: false }]; run(w, w.z + 6); }
    expect([w.chances, w.out]).toEqual([0, true]);
  });

  /** Plays by looking `see` seconds ahead, a bit late or early each time. */
  function player(w: CampWorld, see: number, slip: number): () => void {
    let n = 99, ducking = false;
    const late = () => { n = (n * 48271) % 2147483647; return (n / 2147483647 - 0.5) * 2 * slip; };
    let off = late(), last = -1, dodged = -1, side = 0;
    return () => {
      const v = w.speed, next = w.course.things.filter((t) => !t.done && t.kind !== 'mat' && t.z + T[t.kind].long + 0.3 > w.z).sort((a, b) => a.z - b.z);
      const row = w.course.rows.find((r) => r.end > w.z);
      if (row && row.z - w.z < see * v) w.goTo(row.open);
      const mine = next.find((t) => t.kind !== 'bag' && (t.wide || Math.abs(t.x - laneX(w.lane)) < 1));
      const bag = next.find((t) => t.kind === 'bag');
      if (bag && bag.z - w.z < see * v) {
        // Goes where the bag won't be when they meet.
        const s = Math.max(0, bag.z - w.z) / v, x = Math.sin(((w.time + s) / CAMP.course.bag.period + bag.swing) * Math.PI * 2) * CAMP.course.bag.reach;
        if (s < 0.6 && dodged !== bag.id) { dodged = bag.id; side = x > 0 ? 0 : 2; }
        if (dodged === bag.id) w.goTo(side);
      }
      if (mine && mine.id !== last) { last = mine.id; off = late(); }
      const s = mine ? (mine.z - w.z) / (v + (mine.rolling ? CAMP.course.drum.speed : 0)) : 9;
      const duck = mine !== undefined && T[mine.kind].by === 'duck' && s < 0.25 + off;
      if (duck !== ducking) w.duck((ducking = duck));
      if (mine && T[mine.kind].by === 'jump' && w.y === 0 && w.vy === 0 && s > -0.02 && s < (mine.kind === 'trench' ? 0.08 : 0.16) + off * 0.6) w.jump();
    };
  }

  it('can always be got through, on any course', () => {
    let knocks = 0;
    const where: string[] = [];
    for (let seed = 1; seed <= 60; seed++) {
      const w = new CampWorld(seed * 7919);
      w.on = (e) => { if (e === 'knock') { knocks++; w.chances = 3; where.push(`${seed}@${Math.round(w.z)} ${w.course.things.filter((t) => t.done && t.kind !== 'mat').map((t) => t.kind).join()}`); } };
      run(w, 3000, player(w, 1, 0));
      expect(w.out).toBe(false);
    }
    expect(where, `${knocks} knocks`).toEqual([]);
  }, 30000);

  it('gets harder as it goes, and careful players get further', () => {
    const typical = (see: number, slip: number) => {
      const far = Array.from({ length: 60 }, (_, i) => { const w = new CampWorld(i * 104729 + 3); run(w, 6000, player(w, see, slip)); return w.z; }).sort((a, b) => a - b);
      return far[30]!;
    };
    const hasty = typical(0.45, 0.3), steady = typical(0.7, 0.18);
    if (process.env.TUNE) console.log({ hasty, steady });
    expect(hasty).toBeGreaterThan(150);
    expect(hasty).toBeLessThan(steady);
  }, 30000);
});
