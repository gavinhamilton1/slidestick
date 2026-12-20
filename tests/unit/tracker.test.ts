import { describe, expect, it } from 'vitest';
import { slidestick } from '../../src/piece';
import { gaussian } from '../../src/piece/simulator';
import { wrapAngle } from '../../src/piece/solver';
import { DEG, REST, Rig, roundPiece, SCALE, seeded } from './helpers';

const held = () => new Rig(slidestick).down(...REST).wait(200);

describe('acquiring', () => {
  it('needs four pads and reports the pose', () => {
    const rig = new Rig(slidestick).down('TAIL', 'LEFT', 'RIGHT');
    rig.wait(200);
    expect(rig.tracker.state.status).toBe('ABSENT');
    rig.down(...REST).wait(100);
    expect(rig.types).toEqual(['acquired']);
    expect(rig.tracker.state.x).toBeCloseTo(100);
    expect(rig.tracker.state.heading).toBeCloseTo(0.4);
    expect(rig.tracker.state.confidence).toBeCloseTo(1);
  });

  it('waits for three frames of the same touches', () => {
    const rig = new Rig(slidestick).down(...REST);
    const next = () => { rig.t += 16; rig.send('move'); };
    next();
    expect(rig.types).toEqual([]);
    next();
    expect(rig.types).toEqual(['acquired']);
  });

  it('with 1 mm of noise, makes no wrong match in 1000 poses', () => {
    for (const fire of [false, true]) {
      const random = seeded(fire ? 31 : 32);
      let wrong = 0, slowest = 0;
      for (let i = 0; i < 1000; i++) {
        const rig = new Rig(slidestick, () => gaussian(random));
        rig.pose = { x: random() * 250, y: random() * 180, heading: (random() * 2 - 1) * Math.PI };
        rig.down(...REST, ...(fire ? ['FIRE' as const] : []));
        let frames = 1;
        for (; rig.types.length === 0 && frames < 60; frames++) {
          rig.t += 1000 / 60;
          rig.send('move');
        }
        slowest = Math.max(slowest, frames);
        const { touchIds } = rig.tracker.debug;
        if (REST.some((pad, n) => touchIds.get(pad) !== n + 1)) wrong++;
      }
      console.log(`trigger ${fire ? 'down' : 'up'}: slowest match took ${slowest} frames`);
      expect(wrong).toBe(0);
      expect(slowest).toBeLessThan(15);
    }
  });

  it('does not accept four fingers', () => {
    const rig = new Rig(slidestick);
    const square = [[0, 0], [23, 0], [0, 23], [23, 23]]
      .map(([x, y], id) => ({ id, x: x! * SCALE, y: y! * SCALE }));
    rig.send('start', [0, 1, 2, 3], square).wait(500);
    expect(rig.types).toEqual([]);
  });

  it('does not mistake FIRE for a pad that has not arrived', () => {
    for (const missing of REST) {
      const part = new Rig(slidestick).down(...REST.filter((p) => p !== missing), 'FIRE').wait(300);
      expect(part.types).toEqual([]);
    }
    const rig = new Rig(slidestick).down('TAIL', 'LEFT', 'RIGHT', 'FIRE').wait(20);
    rig.down(...REST, 'FIRE').wait(100);
    expect(rig.types).toEqual(['acquired', 'triggerDown']);
  });

  it('ignores stray fingers', () => {
    const rig = new Rig(slidestick);
    rig.down(...REST).wait(100);
    rig.send('start', [99], [{ id: 99, x: 10, y: 10 }]);
    expect(rig.types).toEqual(['acquired']);
    expect(rig.tracker.debug.touchIds.size).toBe(4);
  });
});

describe('release and lift', () => {
  it('release: every pad vanishes together', () => {
    const rig = held().down();
    expect(rig.types).toEqual(['acquired', 'released']);
    expect(rig.tracker.state.x).toBeCloseTo(100); // last pose is kept
  });

  it('release: LIFT goes first', () => {
    const rig = held().down('TAIL', 'LEFT', 'RIGHT').wait(10).down();
    expect(rig.types).toEqual(['acquired', 'released']);
    expect(rig.losses[0]!.spreadMs).toBe(10);
  });

  it('release on Android: pads are reported one at a time, a few ms apart', () => {
    const rig = held().down('LEFT', 'RIGHT', 'LIFT').wait(1).down('RIGHT', 'LIFT').wait(1)
      .down('LIFT').wait(2).down();
    expect(rig.types).toEqual(['acquired', 'released']);
  });

  it('slow lift: LIFT is still down after 120 ms', () => {
    const rig = held().down('LIFT').wait(119);
    expect(rig.tracker.state.status).toBe('TRACKING');
    rig.wait(1);
    expect(rig.types).toEqual(['acquired', 'lifted']);
    expect(rig.losses[0]!.reason).toBe('lift-held');
  });

  it('normal lift: 25 ms gap', () => {
    const rig = held().down('LIFT').wait(25).down();
    expect(rig.types).toEqual(['acquired', 'lifted']);
    expect(rig.losses[0]).toMatchObject({ spreadMs: 25, decision: 'LIFTED' });
    expect(rig.losses[0]!.order.at(-1)!.pad).toBe('LIFT');
  });

  it('fast lift: at the threshold is a lift, below it is a release', () => {
    expect(held().down('LIFT').wait(18).down().types.at(-1)).toBe('lifted');
    expect(held().down('LIFT').wait(17).down().types.at(-1)).toBe('released');
  });

  it('a lift counts whichever pad is last, even in one tilted movement', () => {
    const rig = held().down('TAIL', 'LIFT').wait(15).down('TAIL').wait(15).down();
    expect(rig.types).toEqual(['acquired', 'lifted']);
    expect(rig.losses[0]).toMatchObject({ spreadMs: 30, reason: 'spread' });
  });

  it('a pad that dropped out earlier does not turn a release into a lift', () => {
    for (const pad of REST) {
      const rig = held().down(...REST.filter((p) => p !== pad)).wait(200).down();
      expect(rig.types).toEqual(['acquired', 'released']);
      expect(rig.losses[0]!.spreadMs).toBe(0);
    }
    expect(held().down('LEFT', 'LIFT').wait(1000).down().types.at(-1)).toBe('released');
  });

  it('tilted lift: rigid pads leave one at a time, LIFT last', () => {
    const rig = held().down('LEFT', 'RIGHT', 'LIFT').wait(60).down('RIGHT', 'LIFT')
      .wait(60).down('LIFT').wait(30).down();
    expect(rig.types).toEqual(['acquired', 'lifted']);
    expect(rig.losses[0]!.order.map((o) => o.pad)).toEqual(['TAIL', 'LEFT', 'RIGHT', 'LIFT']);
  });

  it('a rigid pad returning before the decision resumes tracking', () => {
    const rig = held().down('LIFT').wait(60).down('LIFT', 'LEFT').wait(16).down(...REST).wait(500);
    expect(rig.types).toEqual(['acquired']);
    expect(rig.tracker.state.status).toBe('TRACKING');
  });

  it('four matching touches anywhere resume tracking', () => {
    for (const lose of [(r: Rig) => r.down(), (r: Rig) => r.down('LIFT').wait(30).down()]) {
      const rig = held();
      lose(rig);
      rig.wait(400);
      rig.pose = { x: 30, y: 40, heading: -2 };
      rig.down(...REST).wait(100);
      expect(rig.types.at(-1)).toBe('acquired');
      expect(rig.tracker.state.x).toBeCloseTo(30);
      expect(rig.tracker.state.heading).toBeCloseTo(-2);
    }
  });

  it('touchcancel sends cancelled, then is treated as a release', () => {
    const rig = held().cancel();
    expect(rig.types).toEqual(['acquired', 'cancelled', 'released']);
    expect(rig.tracker.state.status).toBe('RELEASED');
  });

  it('a symmetric piece keeps its heading across a re-grip', () => {
    const rig = new Rig(roundPiece);
    rig.pose.heading = 0.2;
    rig.down('TAIL', 'LEFT', 'RIGHT', 'LIFT').wait(100);
    for (let i = 0; i < 100; i++) {
      rig.pose.heading += 2 * DEG;
      rig.t += 16;
      rig.send('move');
    }
    rig.wait(300).down().wait(300).down('TAIL', 'LEFT', 'RIGHT', 'LIFT').wait(100);
    expect(Math.abs(wrapAngle(rig.tracker.state.heading - rig.pose.heading))).toBeLessThan(0.5 * DEG);
  });
});

describe('dropouts', () => {
  it('keeps tracking on two pads and re-adopts the others', () => {
    const rig = held().down('LEFT', 'LIFT').wait(400);
    rig.pose.x += 6;
    rig.t += 16;
    rig.send('move').wait(300);
    expect(rig.tracker.state.x).toBeCloseTo(106, 0);
    rig.down(...REST);
    expect(rig.tracker.debug.touchIds.size).toBe(4);
    expect(rig.types).toEqual(['acquired']);
  });

  it('holds the pose for 150 ms on one pad, then counts it as a lift', () => {
    const rig = held().down('LEFT').wait(149);
    expect(rig.tracker.state.status).toBe('TRACKING');
    rig.wait(1);
    expect(rig.types).toEqual(['acquired', 'lifted']);
    expect(rig.losses[0]!.reason).toBe('one-pad');
  });

  it('re-adopts a pad while the piece is moving fast', () => {
    const rig = held().down('TAIL', 'RIGHT', 'LIFT');
    rig.pose.x += 10; // further than the 4 mm matching radius in one event
    rig.t += 16;
    rig.down(...REST);
    expect(rig.tracker.debug.touchIds.has('LEFT')).toBe(true);
  });

  /** Feed touches for real time, since the piece is being held still. */
  const hold = (rig: Rig, touches: ReturnType<Rig['touches']>, ms: number) => {
    rig.tracker.handleFrame({ t: rig.t, kind: 'move', touches, changed: [] });
    rig.wait(ms);
  };

  it('switches to a clearly better match after 100 ms, without losing the piece', () => {
    const rig = held();
    const good = rig.touches();
    // Two touches swap identity, as if the browser had mixed them up.
    const swapped = good.map((p, i) => ({ ...good[[1, 0, 2, 3][i]!]!, id: p.id }));
    hold(rig, swapped, 99);
    expect(rig.tracker.debug.touchIds.get('TAIL')).toBe(1);
    rig.wait(1);
    expect(rig.tracker.debug.touchIds.get('TAIL')).toBe(2);
    expect(rig.tracker.state.heading).toBeCloseTo(0.4);
    expect(rig.types).toEqual(['acquired']);
  });

  it('never switches a good match because of 1 mm noise', () => {
    const random = seeded(77);
    const rig = new Rig(slidestick, () => gaussian(random));
    rig.down(...REST);
    for (let i = 0; i < 60 * 120; i++) {
      rig.t += 1000 / 60;
      rig.send('move');
    }
    expect(rig.types).toEqual(['acquired']);
    expect(REST.map((p) => rig.tracker.debug.touchIds.get(p))).toEqual([1, 2, 3, 4]);
  });

  it('drops a match that stays wrong for 150 ms, then acquires again', () => {
    const rig = held();
    const bent = rig.touches();
    bent[1] = { ...bent[1]!, x: bent[1]!.x + 15 * SCALE }; // fits nothing
    hold(rig, bent, 149);
    expect(rig.types).toEqual(['acquired']);
    rig.wait(1);
    expect(rig.types).toEqual(['acquired', 'released']);
    expect(rig.losses[0]!.reason).toBe('poor-fit');
    hold(rig, rig.touches(), 200);
    expect(rig.types).toEqual(['acquired', 'released', 'acquired']);
  });
});

describe('trigger', () => {
  it('sends one down and one up per press without moving the pose', () => {
    const rig = held();
    const before = { ...rig.tracker.debug.rawPose };
    rig.down(...REST, 'FIRE');
    expect(rig.types.at(-1)).toBe('triggerDown');
    expect(rig.tracker.debug.rawPose).toEqual(before);
    rig.wait(100).down(...REST);
    expect(rig.types).toEqual(['acquired', 'triggerDown', 'triggerUp']);
    expect(rig.tracker.debug.rawPose).toEqual(before);
  });

  it('ignores contact bounce within 60 ms', () => {
    const rig = held().down(...REST, 'FIRE').wait(5).down(...REST).wait(59)
      .down(...REST, 'FIRE').wait(100).down(...REST);
    expect(rig.types).toEqual(['acquired', 'triggerDown', 'triggerUp']);
    rig.wait(60).down(...REST, 'FIRE');
    expect(rig.types.at(-1)).toBe('triggerDown');
  });

  it('sends triggerUp before a release, lift or cancel', () => {
    const pressed = () => held().down(...REST, 'FIRE').wait(50);
    expect(pressed().down().types.slice(1)).toEqual(['triggerDown', 'triggerUp', 'released']);
    expect(pressed().down('LIFT').wait(30).down().types.slice(1))
      .toEqual(['triggerDown', 'triggerUp', 'lifted']);
    expect(pressed().cancel().types.slice(1))
      .toEqual(['triggerDown', 'triggerUp', 'cancelled', 'released']);
  });

  it('a finger away from the button does not fire', () => {
    const rig = held();
    rig.send('start', [99], [{ id: 99, x: (rig.pose.x - 25) * SCALE, y: rig.pose.y * SCALE }]);
    expect(rig.types).toEqual(['acquired']);
  });
});

describe('filtering', () => {
  it('passes through 180 degrees without a jump', () => {
    const rig = held();
    let last = rig.tracker.state.heading;
    let wraps = 0;
    for (let i = 0; i < 400; i++) {
      rig.pose.heading += 2 * DEG;
      rig.t += 1000 / 60;
      rig.send('move');
      const h = rig.tracker.state.heading;
      expect(Math.abs(wrapAngle(h - last))).toBeLessThan(4 * DEG);
      if (Math.abs(h - last) > Math.PI) wraps++;
      last = h;
    }
    expect(wraps).toBe(2);
  });

  it('holds a still, noisy heading within 1 degree', () => {
    let worstOverall = 0, rawSq = 0, n = 0, outside = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const random = seeded(seed);
      const rig = new Rig(slidestick, () => gaussian(random));
      // The first sample can itself be rejected as too noisy, so keep trying.
      rig.down(...REST);
      for (let i = 0; i < 60 * 12; i++) {
        rig.t += 1000 / 60;
        rig.send('move');
        if (i < 120) continue; // settling after acquisition
        const err = Math.abs(wrapAngle(rig.tracker.state.heading - 0.4)) / DEG;
        rawSq += (wrapAngle(rig.tracker.debug.rawPose.heading - 0.4) / DEG) ** 2;
        n++;
        if (err > 1) outside++;
        worstOverall = Math.max(worstOverall, err);
      }
    }
    console.log(`raw sd ${Math.sqrt(rawSq / n).toFixed(2)} deg, worst filtered `
      + `${worstOverall.toFixed(2)} deg, outside 1 deg ${((100 * outside) / n).toFixed(3)}%`);
    expect(worstOverall).toBeLessThan(1);
  });

  /** Delay in ms that best lines the output up with the true motion. */
  function lag(truth: (t: number) => number, output: { t: number; v: number }[]): number {
    let best = 0, bestErr = Infinity;
    for (let d = 0; d <= 150; d += 0.5) {
      let err = 0;
      for (const o of output) err += (o.v - truth(o.t - d)) ** 2;
      if (err < bestErr) { bestErr = err; best = d; }
    }
    return best;
  }

  for (const noisy of [false, true]) {
    it(`adds under 30 ms of lag in normal movement${noisy ? ' with noise' : ''}`, () => {
      const random = seeded(5);
      const slide = (t: number) => 100 + 50 * Math.sin((2 * Math.PI * 0.6 * t) / 1000);
      const twist = (t: number) => 80 * DEG * Math.sin((2 * Math.PI * 0.6 * t) / 1000);
      const rig = new Rig(slidestick, noisy ? () => gaussian(random) : undefined);
      rig.t = 0;
      rig.pose = { x: 100, y: 80, heading: 0 };
      rig.down(...REST);
      const xs: { t: number; v: number }[] = [], hs: { t: number; v: number }[] = [];
      for (let i = 1; i < 600; i++) {
        rig.t = (i * 1000) / 60;
        rig.pose = { x: slide(rig.t), y: 80, heading: twist(rig.t) };
        rig.send('move');
        if (i < 60) continue;
        xs.push({ t: rig.t, v: rig.tracker.state.x });
        hs.push({ t: rig.t, v: rig.tracker.state.heading });
      }
      const posLag = lag(slide, xs), headingLag = lag(twist, hs);
      console.log(`lag: position ${posLag} ms, heading ${headingLag} ms`);
      expect(posLag).toBeLessThan(30);
      expect(headingLag).toBeLessThan(30);
    });
  }

  it('stays close in a slow, careful twist', () => {
    const rig = held();
    for (let i = 0; i < 180; i++) {
      rig.pose.heading += (20 / 60) * DEG; // 20 degrees per second
      rig.t += 1000 / 60;
      rig.send('move');
      const err = wrapAngle(rig.pose.heading - rig.tracker.state.heading);
      expect(Math.abs(err)).toBeLessThan(4 * DEG);
    }
  });

  it('settles on the true pose after a sudden stop with no more events', () => {
    const rig = held();
    for (let i = 0; i < 15; i++) {
      rig.pose.x += 5; // 300 mm/s
      rig.t += 1000 / 60;
      rig.send('move');
    }
    rig.wait(250);
    expect(Math.abs(rig.tracker.state.x - rig.pose.x)).toBeLessThan(0.5);
  });
});
