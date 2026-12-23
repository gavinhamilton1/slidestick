import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { FingerPairTracker, FingerTracker, type TouchPoint } from '../../src/piece';
import { DEG, seeded } from './helpers';

const S = 5;
const C = CONFIG.piece.fingers;
type Name = 'thumb' | 'index' | 'middle' | 'ring' | 'little';
/** A right hand pointing up the screen, in mm from the middle of the grip. */
const HAND: Record<Name, [number, number]> = {
  thumb: [-35, 32], index: [-14, -34], middle: [10, -42], ring: [33, -30], little: [50, -8],
};
const GRIP: Name[] = ['thumb', 'middle', 'ring'];

class Hand {
  down = new Map<Name, number>();
  x = 100; y = 80; turn = 0; size = 1; mirror = 1;
  wobble: Partial<Record<Name, [number, number]>> = {};
  private next: number;
  constructor(first = 1) { this.next = first; }
  put(...names: Name[]) { for (const n of names) this.down.set(n, this.next++); }
  lift(...names: Name[]) { for (const n of names) this.down.delete(n); }
  touches(): TouchPoint[] {
    const c = Math.cos(this.turn), s = Math.sin(this.turn);
    return [...this.down].map(([name, id]) => {
      const [wx, wy] = this.wobble[name] ?? [0, 0];
      const hx = (HAND[name][0] + wx) * this.size * this.mirror, hy = (HAND[name][1] + wy) * this.size;
      return { id, x: (this.x + c * hx - s * hy) * S, y: (this.y + s * hx + c * hy) * S };
    });
  }
}

function rig(tracker: Pick<FingerTracker, 'handleFrame' | 'tick'>, hands: Hand[]) {
  let t = 0;
  let before: TouchPoint[] = [];
  const send = () => {
    const touches = hands.flatMap((h) => h.touches());
    const lost = before.filter((p) => !touches.some((q) => q.id === p.id)).map((p) => p.id);
    const added = touches.filter((p) => !before.some((q) => q.id === p.id)).map((p) => p.id);
    before = touches;
    tracker.handleFrame({
      t, kind: lost.length ? 'end' : added.length ? 'start' : 'move', touches,
      changed: lost.length ? lost : added,
    });
  };
  return {
    send,
    run(ms: number, each?: (f: number) => void) {
      const n = Math.max(1, Math.round(ms / (1000 / 60)));
      for (let i = 1; i <= n; i++) {
        t += 1000 / 60;
        if (each) { each(i / n); send(); }
        tracker.tick(t);
      }
    },
  };
}

function one(options = { startHeading: 0, keepHeading: true }) {
  const tracker = new FingerTracker(C, S, options);
  const events: string[] = [];
  tracker.onEvent((e) => events.push(e.type));
  const hand = new Hand();
  return { tracker, events, hand, ...rig(tracker, [hand]) };
}

describe('finger mode', () => {
  it('steers with three fingers and fires with the index finger', () => {
    const { tracker, events, hand, send, run } = one();
    hand.put(...GRIP);
    send(); run(200);
    expect(events).toEqual(['acquired']);
    const { x, y } = tracker.state;
    run(300, (f) => { hand.x = 100 + 40 * f; });
    run(300);
    expect(tracker.state.x - x).toBeCloseTo(40, 0);
    expect(tracker.state.y).toBeCloseTo(y, 0);
    expect(tracker.state.heading).toBeCloseTo(0, 1);
    for (let i = 0; i < 3; i++) {
      hand.put('index'); send(); run(80);
      hand.lift('index'); send(); run(80);
    }
    expect(events.filter((e) => e === 'triggerDown')).toHaveLength(3);
    expect(tracker.state.x - x).toBeCloseTo(40, 0); // firing does not move it
  });

  it('turns with the wrist, by the gain', () => {
    const { tracker, hand, send, run } = one();
    hand.put(...GRIP); send(); run(200);
    run(400, (f) => { hand.turn = 50 * DEG * f; });
    run(300);
    expect(tracker.state.heading / DEG).toBeCloseTo(50 * C.turnGain, -0.5);
  });

  it('finds the index finger in hands of any size, side or angle', () => {
    for (const mirror of [1, -1]) for (const size of [0.6, 0.8, 1, 1.2]) for (let a = 0; a < 360; a += 45) {
      const { events, hand, send, run } = one();
      Object.assign(hand, { mirror, size, turn: a * DEG });
      hand.put('index', ...GRIP); send(); run(200); // all four land together
      expect(events).toEqual(['acquired']); // without firing
      hand.lift('index'); send(); run(100);
      hand.put('index'); send(); run(50);
      expect(events).toEqual(['acquired', 'triggerDown']);
    }
  });

  it('fires for nearly every hand shape, however the index finger starts', () => {
    const random = seeded(7);
    for (const landFirst of [false, true]) {
      let fired = 0;
      for (let i = 0; i < 1000; i++) {
        const { events, hand, send, run } = one();
        for (const n of ['index', ...GRIP] as const) {
          hand.wobble[n] = [(random() - 0.5) * 20, (random() - 0.5) * 20]; // up to 10 mm each way
        }
        if (landFirst) hand.put('index');
        hand.put(...GRIP); send(); run(200);
        hand.lift('index'); send(); run(250);
        hand.put('index'); send();
        if (events.join() === 'acquired,triggerDown') fired++;
      }
      console.log(`index ${landFirst ? 'already down' : 'in the air'}: fired for ${fired} of 1000 hands`);
      expect(fired).toBeGreaterThan(980);
    }
  });

  it('waits for a hand that lands one finger at a time', () => {
    const { events, hand, send, run } = one();
    for (const n of ['index', 'thumb', 'middle', 'ring'] as const) { hand.put(n); send(); run(60); }
    run(150);
    hand.lift('index'); send(); run(100);
    hand.put('index'); send();
    expect(events).toEqual(['acquired', 'triggerDown']);
  });

  it('ignores the little finger, whether it lands first or later', () => {
    const late = one();
    late.hand.put(...GRIP); late.send(); late.run(200);
    late.hand.put('little'); late.send(); late.run(100);
    expect(late.events).toEqual(['acquired']);
    late.hand.put('index'); late.send();
    expect(late.events).toEqual(['acquired', 'triggerDown']);

    const early = one();
    early.hand.put(...GRIP, 'little'); early.send(); early.run(200);
    early.hand.put('index'); early.send();
    expect(early.events).toEqual(['acquired', 'triggerDown']);
  });

  it('a steering finger can lift and come back without firing or jumping', () => {
    for (const name of GRIP) {
      const { tracker, events, hand, send, run } = one();
      hand.put(...GRIP); send(); run(200);
      const { x, y, heading } = tracker.state;
      hand.lift(name); send(); run(300);
      hand.put(name); send(); run(300);
      expect(events).toEqual(['acquired']);
      expect(Math.hypot(tracker.state.x - x, tracker.state.y - y)).toBeLessThan(0.5);
      expect(tracker.state.heading).toBeCloseTo(heading, 2);
    }
  });

  it('a lifted hand counts as a lift, and keeps or resets the heading', () => {
    for (const keepHeading of [true, false]) {
      const { tracker, events, hand, send, run } = one({ startHeading: 0, keepHeading });
      hand.put(...GRIP); send(); run(200);
      run(400, (f) => { hand.turn = 60 * DEG * f; });
      run(200);
      hand.lift(...GRIP); send(); run(300);
      expect(events).toEqual(['acquired', 'lifted']);
      hand.turn = 0;
      hand.put(...GRIP); send(); run(200);
      expect(tracker.state.heading / DEG).toBeCloseTo(keepHeading ? 90 : 0, -0.5);
    }
  });

  it('two hands play at once, even reaching over the middle', () => {
    const pair = new FingerPairTracker(C, CONFIG.piece.fingerCrossMm, S, () => 227 * S, [-Math.PI / 2, Math.PI / 2]);
    const near = new Hand(1), far = new Hand(1000);
    Object.assign(near, { x: 80, y: 172, turn: 0 });
    Object.assign(far, { x: 80, y: 55, turn: 180 * DEG });
    const events: string[][] = [[], []];
    for (const side of [0, 1] as const) pair.trackers[side].onEvent((e) => events[side]!.push(e.type));
    const { send, run } = rig(pair, [near, far]);
    near.put(...GRIP); far.put(...GRIP); send(); run(200);
    expect(pair.trackers.map((p) => p.state.heading)).toEqual([-Math.PI / 2, Math.PI / 2]);
    run(300, (f) => { near.y = 172 - 35 * f; });
    near.put('index'); send(); run(80); // at 103 mm, past the middle at 113.5
    far.put('index'); send(); run(80);
    expect(events).toEqual([['acquired', 'triggerDown'], ['acquired', 'triggerDown']]);
    far.lift(...GRIP, 'index'); send(); run(300);
    expect(events[0]).toEqual(['acquired', 'triggerDown']);
    expect(events[1]).toEqual(['acquired', 'triggerDown', 'triggerUp', 'lifted']);
  });
});
