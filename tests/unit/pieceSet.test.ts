import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import {
  boardSet, identifyPiece, padPosition, PairSimulator, PieceSetTracker, PieceSimulator, pieceSet,
} from '../../src/piece';
import { gaussian } from '../../src/piece/simulator';
import { seeded } from './helpers';

const { tracker: cfg, pieceSet: setCfg, simulator: simCfg } = CONFIG.piece;
const S = 5;

describe('telling pieces apart', () => {
  it.each([0.3, 0.5, 0.8])('never names the wrong piece with pads %s mm out', (sd) => {
    const random = seeded(3);
    let named = 0;
    const tries = 1500;
    for (let i = 0; i < tries; i++) {
      const index = i % pieceSet.length, fire = i % 4 === 0;
      const pose = { x: 100, y: 80, heading: random() * Math.PI * 2 };
      const touches = pieceSet[index]!.pads.filter((p) => p.kind !== 'trigger' || fire).map((p, id) => {
        const at = padPosition(p, pose);
        return { id, x: at.x + sd * gaussian(random), y: at.y + sd * gaussian(random) };
      }).sort(() => random() - 0.5);
      const match = identifyPiece(touches, pieceSet, cfg);
      if (!match) continue;
      expect(match.index).toBe(index);
      named++;
    }
    // When the pads are far out it should say nothing more often, not guess.
    expect(named / tries).toBeGreaterThan(sd <= 0.3 ? 0.99 : sd <= 0.5 ? 0.9 : 0.6);
  });
});

describe('the board game bases', () => {
  const board = CONFIG.piece.boardTracker;
  const read = (sd: number, only: readonly number[], tries = 1600) => {
    const random = seeded(5);
    const set = only.map((i) => boardSet[i]!);
    let right = 0, wrong = 0;
    for (let i = 0; i < tries; i++) {
      const index = i % set.length;
      const pose = { x: 100, y: 80, heading: random() * Math.PI * 2 };
      const touches = set[index]!.pads.map((p, id) => {
        const at = padPosition(p, pose);
        return { id, x: at.x + sd * gaussian(random), y: at.y + sd * gaussian(random) };
      }).sort(() => random() - 0.5);
      const match = identifyPiece(touches, set, board);
      if (match) { if (match.index === index) right++; else wrong++; }
    }
    return { right: right / tries, wrong: wrong / tries };
  };

  it('tells all eight apart, and says nothing rather than guess', () => {
    const all = boardSet.map((_, i) => i);
    expect(read(0.3, all).right).toBeGreaterThan(0.99);
    expect(read(0.5, all).right).toBeGreaterThan(0.9);
    expect(read(0.5, all).wrong).toBeLessThan(0.002);
    expect(read(0.8, all).wrong).toBeLessThan(0.02);
  });

  it.each([[[0, 1, 2, 3]], [[4, 5, 6, 7]]])('is surer between one player\'s four', (four) => {
    expect(read(0.5, four).right).toBeGreaterThan(0.98);
    expect(read(0.8, four).right).toBeGreaterThan(0.85);
  });

  it('tracks each one, and remembers it when the next is picked up', () => {
    boardSet.forEach((profile, i) => {
      const sim = new PieceSimulator(profile, simCfg, S, seeded(i));
      const tracker = new PieceSetTracker(boardSet, board, setCfg, S);
      sim.onFrame((f) => tracker.handleFrame(f));
      let t = 0;
      const run = (ms: number) => {
        for (const end = t + ms; t < end;) { t += 1000 / 60; sim.update(t); tracker.tick(t); }
      };
      const only = (status: string) => boardSet.map((_, j) => (j === i ? status : 'ABSENT'));
      const now = () => tracker.trackers.map((p) => p.state.status);
      sim.pose = { x: 80, y: 60, heading: i };
      sim.setProfile(profile, t); run(300);
      expect(now()).toEqual(only('TRACKING'));
      sim.release(t); run(300);
      expect(now()).toEqual(only('RELEASED'));
      expect(tracker.trackers[i]!.state.x).toBeCloseTo(80, 0);
      sim.place(t); run(300);
      sim.lift(t); run(300);
      expect(now()).toEqual(only('LIFTED'));
    });
  });

  it('says which bases are closest when it isn\'t sure', () => {
    const tracker = new PieceSetTracker(boardSet, board, setCfg, S);
    // Four touches that aren't any of them.
    const square = [[0, 0], [13, 0], [0, 13], [13, 13]].map(([x, y], id) => ({ id, x: x! * S, y: y! * S }));
    tracker.handleFrame({ t: 0, kind: 'start', touches: square, changed: [0, 1, 2, 3] });
    for (let t = 16; t < 300; t += 16) tracker.tick(t);
    expect(tracker.unsure).toHaveLength(8);
    expect(tracker.unsure[0]!.rms).toBeLessThanOrEqual(tracker.unsure[1]!.rms);
    expect(tracker.trackers.every((p) => p.state.status === 'ABSENT')).toBe(true);
  });
});

function table(noise = false) {
  const sims = pieceSet.map((p, i) => new PieceSimulator(p, simCfg, S, seeded(i + 1)));
  const source = new PairSimulator<readonly PieceSimulator[]>(sims);
  const tracker = new PieceSetTracker(pieceSet, cfg, setCfg, S);
  const types: string[][] = pieceSet.map(() => []);
  tracker.trackers.forEach((p, i) => p.onEvent((e) => types[i]!.push(e.type)));
  source.onFrame((f) => tracker.handleFrame(f));
  let t = 0;
  const run = (ms: number) => {
    for (const end = t + ms; t < end;) { t += 1000 / 60; source.update(t); tracker.tick(t); }
  };
  const status = () => tracker.trackers.map((p) => p.state.status);
  const put = (i: number, x: number, y: number, heading: number) => {
    sims[i]!.pose = { x, y, heading };
    sims[i]!.noise = noise;
    sims[i]!.setProfile(pieceSet[i]!, t);
  };
  return { sims, tracker, types, run, put, status, now: () => t };
}

describe('several pieces on one screen', () => {
  it('finds each one, wherever it is put down and in any order', () => {
    const r = table();
    r.put(2, 40, 50, 1); r.run(300);
    expect(r.status()).toEqual(['ABSENT', 'ABSENT', 'TRACKING']);
    r.put(0, 120, 60, -2); r.run(300);
    r.put(1, 190, 90, 3); r.run(300);
    expect(r.status()).toEqual(['TRACKING', 'TRACKING', 'TRACKING']);
    r.sims.forEach((sim, i) => {
      const { x, y, heading } = r.tracker.trackers[i]!.state;
      expect([x, y]).toEqual([expect.closeTo(sim.pose.x, 1), expect.closeTo(sim.pose.y, 1)]);
      expect(Math.cos(heading - sim.pose.heading)).toBeCloseTo(1, 3);
    });
  });

  it('separates two that are put down side by side at the same moment', () => {
    const r = table();
    r.put(0, 60, 60, Math.PI / 2); r.put(1, 97, 60, Math.PI / 2);
    r.run(400);
    expect(r.status()).toEqual(['TRACKING', 'TRACKING', 'ABSENT']);
    expect(r.tracker.trackers[1]!.state.x).toBeCloseTo(97, 0);
  });

  it('keeps triggers apart, and remembers where a released piece was', () => {
    const r = table();
    r.put(0, 50, 60, 0); r.put(1, 120, 60, 0); r.run(300);
    r.sims[1]!.press(r.now()); r.run(100);
    r.sims[1]!.unpress(r.now()); r.run(100);
    r.sims[0]!.toggleRelease(r.now()); r.run(200);
    r.sims[1]!.toggleLift(r.now()); r.run(300);
    expect(r.types).toEqual([
      ['acquired', 'released'], ['acquired', 'triggerDown', 'triggerUp', 'lifted'], [],
    ]);
    expect(r.tracker.trackers[0]!.state).toMatchObject({ status: 'RELEASED', x: expect.closeTo(50, 0) });
    r.sims[0]!.toggleRelease(r.now()); r.run(300);
    expect(r.status()[0]).toBe('TRACKING');
  });

  it('holds on to them through noise and quick movement', () => {
    const r = table(true);
    r.put(1, 60, 80, 0); r.put(2, 160, 80, 0); r.run(1500);
    for (let i = 0; i < 900; i++) {
      const a = i / 12;
      r.sims[1]!.moveTo(60 + 20 * Math.sin(a), 80 + 40 * Math.cos(a * 0.7));
      r.sims[2]!.moveTo(160 + 20 * Math.cos(a), 80 + 40 * Math.sin(a * 0.9));
      r.run(17);
    }
    expect(r.types[0]).toEqual([]);
    expect(r.status()).toEqual(['ABSENT', 'TRACKING', 'TRACKING']);
  });

  it('ignores a hand', () => {
    const r = table();
    const hand = [[40, 40], [58, 30], [76, 32], [90, 45], [60, 75]] as const;
    r.tracker.handleFrame({
      t: 10, kind: 'start', changed: [], touches: hand.map(([x, y], id) => ({ id, x: x * S, y: y * S })),
    });
    for (let t = 20; t < 1000; t += 16) r.tracker.tick(t);
    expect(r.status()).toEqual(['ABSENT', 'ABSENT', 'ABSENT']);
  });
});
