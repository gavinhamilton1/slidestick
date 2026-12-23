import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { DuelBot } from '../../src/duel/bot';
import { DuelWorld, type DuelEventType, type Pose, type Side } from '../../src/duel/world';
import { PairSimulator, PairTracker, PieceSimulator, slidestick } from '../../src/piece';
import { DEG, seeded } from './helpers';

const D = CONFIG.duel;
const W = 158, H = 227, UP = -Math.PI / 2, DOWN = Math.PI / 2, FRAME = 1 / 60;

function match(rules = { target: 3, seconds: 120 }) {
  const log: { type: DuelEventType; side: Side }[] = [];
  const world = new DuelWorld(rules, W, H, (type, _x, _y, side) => log.push({ type, side }));
  const pose: [Pose | null, Pose | null] = [
    { x: W / 2, y: 182, heading: UP }, { x: W / 2, y: 45, heading: DOWN },
  ];
  const sync = () => { world.setInput(0, pose[0]); world.setInput(1, pose[1]); };
  sync();
  world.placeAll();
  return {
    world, pose, log,
    count: (type: DuelEventType, side?: Side) =>
      log.filter((e) => e.type === type && (side === undefined || e.side === side)).length,
    run(seconds: number) {
      for (let t = 0; t < seconds - 1e-9; t += FRAME) { sync(); world.advance(FRAME); }
    },
    put(side: Side, x: number, y: number, vx: number, vy: number, rebounded = true) {
      Object.assign(world.players[side].puck, {
        active: true, x, y, px: x, py: y, vx, vy, life: 5, rebounded,
      });
    },
  };
}

describe('goals', () => {
  it('a straight shot into a facing goal scores', () => {
    const m = match();
    m.world.fire(0);
    m.run(1);
    expect(m.world.players.map((p) => p.score)).toEqual([1, 0]);
    expect(m.world.phase).toBe('goal');
    m.run(1.5);
    expect(m.world.phase).toBe('play');
  });

  it('a goal turned away deflects the puck', () => {
    const m = match();
    m.pose[1]!.heading = 0;
    m.run(0.1);
    m.world.fire(0);
    m.run(1);
    expect(m.count('deflect', 1)).toBe(1);
    expect(m.world.players[0].score).toBe(0);
    expect(m.world.players[0].puck.vy).toBeGreaterThan(0);
  });

  it('only counts through the opening, from any angle', () => {
    for (let deg = 0; deg < 360; deg += 5) {
      const m = match();
      const a = UP + deg * DEG;
      m.put(1, W / 2 + Math.cos(a) * 40, 182 + Math.sin(a) * 40, -Math.cos(a) * 150, -Math.sin(a) * 150);
      m.run(0.2);
      const off = Math.min(deg, 360 - deg);
      if (off <= 30) expect(m.world.players[1].score).toBe(1);
      if (off >= 35) expect(m.world.players[1].score).toBe(0);
    }
  });

  it('your own rebound counts against you', () => {
    const m = match();
    m.pose[1] = { x: 25, y: 45, heading: DOWN }; // out of the way
    m.run(0.1);
    m.world.fire(0);
    m.run(3);
    expect(m.world.players.map((p) => p.score)).toEqual([0, 1]);
  });

  it('a fresh shot cannot be swallowed by pushing forward', () => {
    const m = match();
    m.pose[0]!.y = 202;
    m.run(0.5);
    m.world.fire(0);
    m.pose[0]!.y = 167; // far faster than the puck
    m.run(FRAME);
    expect(m.world.players[1].score).toBe(0);
    expect(m.world.players[0].puck.active).toBe(true);
  });

  it('the first to the target wins', () => {
    const m = match({ target: 2, seconds: 120 });
    for (let i = 0; i < 2; i++) { m.world.fire(1); m.run(3); }
    expect(m.world.result).toEqual({ winner: 1, by: 'goals' });
  });
});

describe('pucks', () => {
  it('each player has one at a time, and it lasts 5 seconds', () => {
    const m = match();
    m.pose[0] = { x: W / 2, y: 182, heading: 0 };
    m.pose[1] = { x: W / 2, y: 45, heading: UP };
    m.run(0.2);
    m.world.fire(0);
    m.run(0.1);
    m.world.fire(0);
    expect(m.count('fire')).toBe(1);
    m.pose[0]!.heading = DOWN; // hide from the rebound
    m.run(4.8);
    expect(m.world.players[0].puck.active).toBe(true);
    m.run(0.2);
    expect(m.count('expire')).toBe(1);
    m.pose[0]!.heading = UP;
    m.run(0.2);
    m.world.fire(0);
    expect(m.count('fire')).toBe(2);
  });

  it('stays on the table off every side, and keeps its speed', () => {
    const m = match();
    m.pose[0]!.heading = DOWN; m.pose[1]!.heading = UP;
    m.run(0.1);
    for (let i = 0; i < 12; i++) {
      const a = i * 30 * DEG + 0.1;
      m.put(0, 20, H / 2, Math.cos(a) * 300, Math.sin(a) * 300);
      for (let t = 0; t < 4; t += FRAME) {
        m.run(FRAME);
        const k = m.world.players[0].puck;
        expect(k.x >= 3.9 && k.y >= 3.9 && k.x <= W - 3.9 && k.y <= H - 3.9).toBe(true);
        const v = Math.hypot(k.vx, k.vy);
        expect(v).toBeGreaterThanOrEqual(D.puck.minSpeed - 0.01);
        expect(v).toBeLessThanOrEqual(D.puck.maxSpeed + 0.01);
      }
    }
  });

  it('a fast swipe hits the puck rather than passing through it', () => {
    const m = match();
    m.pose[0] = { x: 20, y: 182, heading: DOWN };
    m.run(0.2);
    m.put(1, 79, 182, 0.001, 0);
    m.pose[0]!.x = 100; // right through the puck in one frame
    m.run(FRAME);
    expect(m.count('deflect', 0)).toBeGreaterThan(0);
    expect(m.world.players[1].puck.vx).toBeGreaterThan(200);
  });

  it('pucks bounce off each other', () => {
    const m = match();
    m.put(0, 20, 100, 0, 150);
    m.put(1, 20, 130, 0, -150);
    m.run(0.15);
    expect(m.count('clash')).toBe(1);
    expect(m.world.players[0].puck.vy).toBeCloseTo(-150);
  });
});

describe('penalty', () => {
  it('freezes the piece facing forward for 3 seconds', () => {
    const m = match();
    m.pose[0] = { x: 60, y: 177, heading: 0.5 };
    m.run(0.2);
    m.pose[0] = null;
    m.run(0.5);
    const p = m.world.players[0];
    expect(p).toMatchObject({ locked: true, heading: UP });
    m.pose[0] = { x: 100, y: 197, heading: 1 }; // back early, but still frozen
    m.world.fire(0);
    m.run(2.4);
    expect(m.count('fire')).toBe(0);
    expect(p.x).toBeCloseTo(60);
    expect(p.locked).toBe(true);
    m.run(0.2);
    expect(p.locked).toBe(false);
    expect(p.x).toBeCloseTo(100);
    expect(m.count('penalty')).toBe(1);
  });

  it('lasts until the piece comes back, can concede, and earns no exposure', () => {
    const m = match();
    m.pose[0] = null;
    m.run(6);
    expect(m.world.players[0].locked).toBe(true);
    expect(m.world.players[0].exposure).toBe(0);
    m.world.fire(1);
    m.run(1);
    expect(m.world.players[1].score).toBe(1);
  });

  it('cannot swallow a puck when the piece jumps back', () => {
    const m = match();
    m.pose[0] = null;
    m.run(3.1);
    m.put(1, 40, 197, 100, 0);
    m.pose[0] = { x: 44, y: 197, heading: Math.PI };
    m.run(FRAME);
    expect(m.world.players[1].score).toBe(0);
  });
});

describe('time and territory', () => {
  it('on time, the higher score wins', () => {
    const m = match({ target: 5, seconds: 10 });
    m.world.fire(1);
    m.run(15);
    expect(m.world.result).toEqual({ winner: 1, by: 'time' });
  });

  it('if level, the goal exposed for longer wins', () => {
    const m = match({ target: 3, seconds: 4 });
    m.pose[0]!.heading = DOWN;
    m.run(1);
    expect(m.world.exposureLeader).toBe(1);
    m.pose[0]!.heading = UP + 40 * DEG; // within 45 degrees of the other player
    m.run(1);
    expect(m.world.players.map((p) => p.exposed)).toEqual([true, true]);
    m.run(3);
    expect(m.world.result).toEqual({ winner: 1, by: 'exposure' });
    expect(m.world.players[1].exposure).toBeCloseTo(4, 1);
  });

  it('is a draw if the exposure is level too', () => {
    const m = match({ target: 3, seconds: 2 });
    m.run(3);
    expect(m.world.result).toEqual({ winner: null, by: 'draw' });
  });

  it('keeps both rings apart and in their own half', () => {
    for (const [w, h] of [[158, 227], [199, 265], [129, 143], [110, 174]] as const) {
      const world = new DuelWorld({ target: 3, seconds: 60 }, w, h);
      world.setInput(0, { x: 999, y: 0, heading: 0 });
      world.setInput(1, { x: -999, y: h, heading: 0 });
      world.placeAll();
      const [a, b] = world.players;
      expect(a.y - D.player.ringRadius).toBeGreaterThan(h / 2);
      expect(b.y + D.player.ringRadius).toBeLessThan(h / 2);
    }
  });
});

describe('computer opponent', () => {
  it('plays whole matches that finish, with goals for both sides', () => {
    const total = [0, 0];
    const by: Record<string, number> = {};
    for (let seed = 1; seed <= 30; seed++) {
      const random = seeded(seed);
      const world = new DuelWorld({ target: 3, seconds: 120 }, W, H);
      const bots = [new DuelBot(world, 0, random), new DuelBot(world, 1, random)] as const;
      for (let t = 0; t < 400 && world.phase !== 'over'; t += FRAME) {
        for (const side of [0, 1] as const) {
          const fire = bots[side].update(FRAME);
          world.setInput(side, bots[side].pose);
          if (fire) world.fire(side);
        }
        world.advance(FRAME);
      }
      expect(world.phase).toBe('over');
      total[0]! += world.players[0].score;
      total[1]! += world.players[1].score;
      by[world.result!.by] = (by[world.result!.by] ?? 0) + 1;
    }
    console.log(`30 bot matches: goals ${total.join(' to ')}, decided by ${JSON.stringify(by)}`);
    // Enough goals to be fun, and no advantage to either end.
    expect(total[0]).toBeGreaterThan(30);
    expect(total[1]).toBeGreaterThan(30);
  });
});

describe('two pieces on one screen', () => {
  function pair(noise = false) {
    const S = 5;
    const make = (seed: number) =>
      new PieceSimulator(slidestick, CONFIG.piece.simulator, S, seeded(seed));
    const sims = [make(1), make(2)] as const;
    const source = new PairSimulator(sims);
    const tracker = new PairTracker(slidestick, CONFIG.piece.tracker, CONFIG.piece.pair, S, () => H * S);
    const types: [string[], string[]] = [[], []];
    for (const side of [0, 1] as const) {
      tracker.trackers[side].onEvent((e) => types[side].push(e.type));
      sims[side].noise = noise;
    }
    source.onFrame((f) => tracker.handleFrame(f));
    sims[0].pose = { x: 60, y: 177, heading: UP + 0.3 };
    sims[1].pose = { x: 90, y: 47, heading: DOWN - 0.1 };
    let t = 0;
    const run = (ms: number) => {
      for (const end = t + ms; t < end;) { t += 1000 / 60; source.update(t); tracker.tick(t); }
    };
    for (const s of sims) s.setProfile(slidestick, 0);
    run(200);
    return { sims, tracker, types, run, now: () => t };
  }

  it('tracks both, and keeps their events apart', () => {
    const { sims, tracker, types, run, now } = pair();
    const [a, b] = tracker.trackers;
    expect(a.state.y).toBeCloseTo(177);
    expect(b.state.y).toBeCloseTo(47);
    sims[0].press(now()); sims[1].press(now());
    run(100);
    expect([a.state.triggerDown, b.state.triggerDown]).toEqual([true, true]);
    sims[1].unpress(now());
    sims[0].unpress(now());
    run(50);
    sims[0].toggleLift(now());
    run(200);
    sims[1].toggleRelease(now());
    run(100);
    sims[0].toggleLift(now());
    run(200);
    expect(types[0]).toEqual(['acquired', 'triggerDown', 'triggerUp', 'lifted', 'acquired']);
    expect(types[1]).toEqual(['acquired', 'triggerDown', 'triggerUp', 'released']);
  });

  it('keeps hold of a piece that crosses the middle, and its trigger', () => {
    const { sims, tracker, types, run, now } = pair();
    for (let y = 177; y >= 92; y -= 3) { sims[0].moveTo(40, y); run(17); }
    run(200);
    expect(tracker.trackers[0].state.y).toBeCloseTo(93, 0);
    sims[0].press(now());
    run(50);
    expect(types[0]).toEqual(['acquired', 'triggerDown']);
    expect(types[1]).toEqual(['acquired']);
  });

  it('survives noise and quick movement by both players', () => {
    const { sims, types, run } = pair(true);
    const random = seeded(4);
    for (let i = 0; i < 1500; i++) {
      const a = i / 12;
      sims[0].moveTo(80 + 50 * Math.cos(a * 0.7), 177 + 25 * Math.sin(a));
      sims[1].moveTo(80 + 50 * Math.sin(a * 0.9), 52 + 25 * Math.cos(a));
      sims[0].rotateBy((random() - 0.5) * 12);
      sims[1].rotateBy((random() - 0.5) * 12);
      run(17);
    }
    expect(types).toEqual([['acquired'], ['acquired']]);
  });

  it('recognises a piece put down across the middle line', () => {
    const { sims, tracker, run, now } = pair();
    sims[0].toggleLift(now());
    run(300);
    sims[0].moveTo(60, H / 2 + 3);
    sims[0].toggleLift(now());
    run(200);
    expect(tracker.trackers[0].state.status).toBe('TRACKING');
  });
});

describe('the artwork', () => {
  it('has the same ring, goal and puck as the rules', () => {
    const script = readFileSync('scripts/duel-art.mjs', 'utf8');
    const [, ring, half, puck] = script.match(/const RING = ([\d.]+), HALF = ([\d.]+), PUCK = ([\d.]+)/)!.map(Number);
    expect(ring).toBe(D.player.ringRadius);
    expect(half! * 2 * DEG).toBeCloseTo(D.player.openingRad);
    expect(puck).toBe(D.puck.radius);
    // The ring stops exactly at each side of the opening.
    const at = (deg: number) => `${+(ring! * Math.sin(deg * DEG)).toFixed(2)} ${+(-ring! * Math.cos(deg * DEG)).toFixed(2)}`;
    for (const name of ['ring-blue', 'ring-orange']) {
      const svg = readFileSync(`assets/duel/${name}.svg`, 'utf8');
      expect(svg).toContain(`M${at(half!)}A${ring} ${ring}`);
      expect(svg).toContain(`1 1 ${at(-half!)}L`);
    }
  });
});
