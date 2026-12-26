import { describe, expect, it } from 'vitest';
import { CAMP } from '../../src/camp/config';
import { laneX, type Thing } from '../../src/camp/course';
import { RockerReader, SwipeReader, type Orders } from '../../src/camp/reader';
import { CampWorld } from '../../src/camp/world';

const P = CAMP.piece, T = CAMP.things, STEP = CAMP.screen.stepS;

const orders = () => {
  const said: string[] = [];
  const o: Orders = { lane: (n) => said.push(`lane ${n}`), side: (b) => said.push(`side ${b}`), jump: () => said.push('jump'), duck: (on) => said.push(on ? 'duck' : 'up') };
  return { said, o };
};

/** Moves the rocker's one touch about, in mm from the middle lane, with a frame every 16 ms and a shaky hand. */
function rocker(at: [number, number] = [0, 0], pxPerMm = 5) {
  const { said, o } = orders(), r = new RockerReader(o, 80, 5);
  let t = 0, n = 7, [x, y] = at, id = 1;
  const shake = () => { n = (n * 48271) % 2147483647; return (n / 2147483647 - 0.5) * 0.8; };
  const show = () => r.handleFrame({ t: (t += 16), kind: 'move', changed: [id], touches: [{ id, x: 400 + (x + shake()) * pxPerMm, y: (40 + y + shake()) * pxPerMm }] });
  const to = (nx: number, ny: number, ms = 100) => {
    const steps = Math.ceil(ms / 16), [ox, oy] = [x, y];
    for (let i = 1; i <= steps; i++) { x = ox + ((nx - ox) * i) / steps; y = oy + ((ny - oy) * i) / steps; show(); }
  };
  const wait = (ms = 300) => { for (let i = 0; i < ms / 16; i++) show(); };
  const lift = (ms: number) => { r.handleFrame({ t, kind: 'end', changed: [id], touches: [] }); t += ms; r.update(t); id++; };
  show();
  wait();
  return { r, to, wait, lift, heard: () => said.splice(0) };
}

describe('the rocker', () => {
  const R = P.rollMm;

  it('gives one order for each tilt and none for coming back, fast or slow, on a screen whose size is a bad guess', () => {
    for (const pxPerMm of [4.5, 5, 5.6]) for (const ms of [50, 100, 250, 500]) for (const [x, y, said] of [[-R, 0, ['side -1']], [R, 0, ['side 1']], [0, -R, ['jump']], [0, R, ['duck', 'up']]] as const) {
      const k = rocker([2, 0], pxPerMm);
      for (let i = 0; i < 3; i++) {
        k.to(2 + x, y, ms); k.wait(i * 300); k.to(2, 0, ms); k.wait(i * 150);
        expect(k.heard(), `${pxPerMm} ${ms} ${x} ${y} ${i}`).toEqual(said);
        expect([k.r.tilt, k.r.lane]).toEqual(['level', 1]);
      }
    }
  });

  it('stays down for as long as it is tilted back', () => {
    const k = rocker();
    k.to(0, R); k.wait(3000);
    expect(k.heard()).toEqual(['duck']);
    k.to(0, 0);
    expect(k.heard()).toEqual(['up']);
  });

  it('can roll round from one tilt to the next', () => {
    const k = rocker();
    k.to(-R, 0); k.to(-12, -12); k.to(0, -R); k.to(12, -12); k.to(R, 0); k.to(-R, 0); k.to(0, 0);
    expect(k.heard()).toEqual(['side -1', 'jump', 'side 1', 'side -1']);
  });

  it('slides to a lane, level or leaning, and can be tilted again from there', () => {
    for (const lean of [0, R]) for (const ms of [120, 250, 600]) {
      const k = rocker();
      k.to(P.laneMm + lean, 5, ms); k.to(P.laneMm, 5);
      expect(k.heard(), `${lean} ${ms}`).toEqual(['side 1', 'lane 2']);
      k.wait();
      k.to(P.laneMm, 5 - R); k.to(P.laneMm, 5); k.to(P.laneMm - R, 5); k.to(P.laneMm, 5);
      expect(k.heard(), `${lean} ${ms}`).toEqual(['jump', 'side -1']);
      k.wait();
      k.to(-P.laneMm, 5, ms);
      expect(k.heard().at(-1)).toBe('lane 0');
    }
  });

  it('jumps straight after a slide', () => {
    const k = rocker();
    k.to(P.laneMm, 0); k.to(P.laneMm, -R); k.to(P.laneMm, 0);
    expect(k.heard()).toEqual(['side 1', 'lane 2', 'jump']);
  });

  it('still works after it has been pushed up or down the screen', () => {
    const k = rocker();
    k.to(0, -30, 200); k.to(0, -30 + R); k.wait();
    k.heard();
    k.to(0, -30); k.to(0, -30 + R); k.to(0, -30 + 2 * R); k.to(0, -30 + R);
    expect(k.heard()).toEqual(['jump', 'duck', 'up']);
  });

  it('waits when it is lifted, and not when its touch drops out for a moment', () => {
    const k = rocker();
    k.to(0, R); k.lift(P.gapMs - 50); k.wait();
    expect([k.heard(), k.r.away]).toEqual([['duck'], false]);
    k.lift(P.gapMs + 1);
    expect([k.heard(), k.r.away]).toEqual([['up'], true]);
    k.to(-P.laneMm - 3, 10, 16); k.wait();
    expect([k.heard(), k.r.away]).toEqual([['lane 0'], false]);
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
