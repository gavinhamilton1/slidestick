import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import {
  accuracy, Calibrator, parseTrace, PieceSimulator, PieceTracker, PROFILES, replayTrace,
  explainMismatch, findContacts, suggestLiftGap, TracePlayer, TraceRecorder, v3, v4, type PieceProfile, type Trial,
} from '../../src/piece';
import { DEG, seeded } from './helpers';

const { tracker: trackerCfg, simulator: simCfg, calibration: calCfg } = CONFIG.piece;

function simRig(profile: PieceProfile = v4, pxPerMm = 5) {
  const sim = new PieceSimulator(profile, simCfg, pxPerMm, seeded(9));
  const tracker = new PieceTracker(profile, trackerCfg, pxPerMm);
  const types: string[] = [];
  tracker.onEvent((e) => types.push(e.type));
  sim.onFrame((f) => tracker.handleFrame(f));
  sim.moveTo(80, 60);
  let t = 0;
  const run = (ms: number) => {
    for (const end = t + ms; t < end;) {
      t += 1000 / 60;
      sim.update(t);
      tracker.tick(t);
    }
  };
  sim.setProfile(profile, t);
  run(100);
  return { sim, tracker, types, run, now: () => t };
}

describe('simulator', () => {
  it('drives the real tracker through every action', () => {
    const { sim, tracker, types, run, now } = simRig();
    expect(tracker.state.status).toBe('TRACKING');
    sim.moveTo(120, 70);
    sim.rotateBy(90);
    run(1500);
    expect(tracker.state.x).toBeCloseTo(120, 0);
    expect(Math.abs(tracker.state.heading - 90 * DEG)).toBeLessThan(2 * DEG);
    sim.press(now()); run(100); sim.unpress(now()); run(100);
    sim.toggleRelease(now()); run(200); sim.toggleRelease(now()); run(200);
    sim.toggleLift(now()); run(200); sim.toggleLift(now()); run(200);
    expect(types).toEqual([
      'acquired', 'triggerDown', 'triggerUp', 'released', 'acquired', 'lifted', 'acquired',
    ]);
  });

  it('works with v3, which has no trigger', () => {
    const { sim, types, run, now } = simRig(v3);
    sim.press(now()); run(50); sim.unpress(now()); run(50);
    sim.toggleLift(now()); run(200);
    expect(types).toEqual(['acquired', 'lifted']);
  });

  it('counts 50 presses as exactly 50 with noise on', () => {
    const { sim, types, run, now } = simRig();
    sim.noise = true;
    for (let i = 0; i < 50; i++) {
      sim.press(now()); run(90); sim.unpress(now()); run(90);
    }
    expect(types.filter((e) => e === 'triggerDown')).toHaveLength(50);
    expect(types.filter((e) => e === 'released')).toHaveLength(0);
  });
});

describe('calibration', () => {
  for (const profile of [v3, v4]) {
    for (const scale of [3.8, 5.2, 6.4, 9]) {
      it(`finds ${scale} px per mm with ${profile.id}`, () => {
        const sim = new PieceSimulator(profile, simCfg, scale);
        let touches: { id: number; x: number; y: number }[] = [];
        sim.onFrame((f) => { touches = f.touches; });
        sim.pose = { x: 50, y: 50, heading: 1 };
        sim.setProfile(profile, 0);
        sim.update(100);
        const cal = new Calibrator(profile, calCfg);
        for (let t = 100; t <= 1150; t += 16) cal.update(t, touches);
        expect(cal.status.phase).toBe('done');
        if (cal.status.phase === 'done') expect(cal.status.pxPerMm).toBeCloseTo(scale, 5);
      });
    }
  }

  const explain = (real: PieceProfile, pads: string[], chosen: PieceProfile, extra: [number, number][] = []) => {
    const at = [...real.pads.filter((p) => pads.includes(p.id)), ...extra.map(([x, y]) => ({ x, y }))];
    return explainMismatch(at.map((p, id) => ({ id, x: 300 + p.x * 5, y: 300 + p.y * 5 })), chosen, calCfg);
  };

  it('says when the other piece is on the screen', () => {
    expect(explain(v3, ['TAIL', 'LEFT', 'RIGHT', 'LIFT'], v4)).toMatchObject({ touches: 4, centreMissing: false });
    expect(explain(v3, ['TAIL', 'LEFT', 'RIGHT', 'LIFT'], v4).looksLike?.id).toBe('v3');
  });

  it('says when the centre pad is missing and something else is touching', () => {
    for (const real of [v3, v4]) {
      const m = explain(real, ['TAIL', 'LEFT', 'RIGHT'], real, [[-35, 10]]);
      expect(m).toMatchObject({ looksLike: null, centreMissing: true });
    }
  });

  it('shows which pads are missing, on screens of different sizes', () => {
    for (const real of [v3, v4]) {
      for (const scale of [4.6, 5.2, 6.4]) {
        for (let turn = 0; turn < 6.2; turn += 0.5) {
          const look = (pads: string[], extra: [number, number][] = []) => {
            const at = [...real.pads.filter((p) => pads.includes(p.id)), ...extra.map(([x, y]) => ({ x, y }))];
            const touches = at.map((p, id) => ({
              id,
              x: 400 + scale * (p.x * Math.cos(turn) - p.y * Math.sin(turn)),
              y: 400 + scale * (p.x * Math.sin(turn) + p.y * Math.cos(turn)),
            }));
            const c = findContacts(touches, real, calCfg, 5.2);
            return { on: c.touching, others: c.others.length, lift: c.pads?.find((p) => p.id === 'LIFT')!.touching };
          };
          expect(look(['TAIL', 'LEFT', 'RIGHT', 'LIFT'])).toEqual({ on: 4, others: 0, lift: true });
          expect(look(['TAIL', 'LEFT', 'RIGHT'])).toEqual({ on: 3, others: 0, lift: false });
          expect(look(['TAIL', 'LEFT', 'RIGHT'], [[-35, 10]])).toEqual({ on: 3, others: 1, lift: false });
          expect(look(['LEFT', 'RIGHT', 'LIFT'])).toEqual({ on: 3, others: 0, lift: true });
          expect(look(['TAIL', 'LIFT'])).toEqual({ on: 2, others: 0, lift: true });
          expect(look(['TAIL', 'LEFT'])).toEqual({ on: 2, others: 0, lift: false });
        }
      }
    }
  });

  it('rejects four fingers and restarts if the piece moves', () => {
    const cal = new Calibrator(v4, calCfg);
    const square = [[0, 0], [300, 0], [0, 300], [300, 300]].map(([x, y], id) => ({ id, x: x!, y: y! }));
    for (let t = 0; t <= 990; t += 16) cal.update(t, square);
    expect(cal.update(1005, square)).toMatchObject({ phase: 'waiting', message: 'poor-fit' });
    cal.update(1100, square);
    const moved = cal.update(1900, square.map((p) => ({ ...p, x: p.x + 20 })));
    expect(moved).toEqual({ phase: 'holding', progress: 0 });
  });
});

describe('labelled trials', () => {
  const trial = (label: 'release' | 'lift', gapMs: number | null): Trial => ({
    label,
    report: {
      t: 0, order: [], gapMs, reason: gapMs === null ? 'lift-held' : 'gap', decision: 'LIFTED',
    },
  });

  it('suggests a threshold midway between the two kinds', () => {
    const trials = [
      trial('release', 0), trial('release', 8), trial('release', -5),
      trial('lift', 24), trial('lift', 33), trial('lift', null),
    ];
    expect(accuracy(trials, 5)).toBeCloseTo(5 / 6);
    expect(suggestLiftGap(trials, { min: 0, max: 60 })).toEqual({ liftGapMs: 16, accuracy: 1 });
  });

  it('is honest when the kinds overlap', () => {
    const trials = [trial('release', 20), trial('release', 0), trial('lift', 10), trial('lift', 30)];
    expect(suggestLiftGap(trials, { min: 0, max: 60 }).accuracy).toBe(0.75);
  });
});

describe('recording', () => {
  it('replays to the same events, at once and in real time', () => {
    const { sim, types, run, now } = simRig();
    const rec = new TraceRecorder(60_000);
    sim.toggleLift(now()); run(200);
    const from = types.length;
    rec.begin(now());
    sim.onFrame((f) => rec.add(f));
    sim.toggleLift(now()); run(200);
    rec.mark(now(), 'release');
    sim.press(now()); run(100); sim.toggleRelease(now()); run(200);
    const expected = types.slice(from);
    expect(expected).toEqual(['acquired', 'triggerDown', 'triggerUp', 'released']);

    const trace = parseTrace(JSON.stringify(
      rec.finish({ profile: 'v4', pxPerMm: 5, liftGapMs: 12, device: 'test' }),
    ));
    const replay = replayTrace(trace, v4, trackerCfg);
    expect(replay.events.map((e) => e.type)).toEqual(expected);
    expect(replay.losses[0]!.label).toBe('release');

    const player = new TracePlayer(trace);
    const tracker = new PieceTracker(v4, trackerCfg, 5);
    const live: string[] = [];
    tracker.onEvent((e) => live.push(e.type));
    player.onFrame((f) => tracker.handleFrame(f));
    for (let t = 5000; t < 6000; t += 16) { player.update(t); tracker.tick(t); }
    expect(player.finished).toBe(true);
    expect(live).toEqual(expected);
  });

  it('rejects files that are not traces', () => {
    for (const bad of ['null', '{}', '{"version":1,"profile":"v4"}']) {
      expect(() => parseTrace(bad)).toThrow();
    }
  });
});

// Traces exported from the Touch Lab. Drop new ones in tests/traces/.
describe('trace fixtures', () => {
  const dir = new URL('../traces/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    it(`${file}: labelled losses are classified at least 95% correctly`, () => {
      const trace = parseTrace(readFileSync(new URL(file, dir), 'utf8'));
      const { losses } = replayTrace(trace, PROFILES[trace.profile]!, trackerCfg);
      const labelled = losses.filter((l) => l.label !== null);
      expect(labelled.length).toBeGreaterThan(0);
      const correct = labelled.filter((l) => (l.decision === 'LIFTED') === (l.label === 'lift'));
      expect(correct.length / labelled.length).toBeGreaterThanOrEqual(0.95);
    });
  }
});
