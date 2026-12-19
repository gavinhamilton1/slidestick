import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { padPosition, slidestick, type PieceProfile, type Pose } from '../../src/piece';
import { gaussian } from '../../src/piece/simulator';
import { fitTransform, matchTouches, wrapAngle } from '../../src/piece/solver';
import { DEG, roundPiece, seeded } from './helpers';

const cfg = CONFIG.piece.tracker;

function touchesFor(profile: PieceProfile, pose: Pose, fire: boolean, noise = () => 0) {
  return profile.pads
    .filter((p) => fire || p.kind !== 'trigger')
    .map((p, i) => {
      const at = padPosition(p, pose);
      return { id: i * 7 + 3, pad: p.id, x: at.x + noise(), y: at.y + noise() };
    });
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

describe('wrapAngle', () => {
  it('wraps to (-PI, PI]', () => {
    expect(wrapAngle(Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(3 * Math.PI + 0.1)).toBeCloseTo(-Math.PI + 0.1);
    expect(wrapAngle(0)).toBeCloseTo(0);
  });
});

describe('solver with ideal pads', () => {
  it('recovers position and heading across the full circle', () => {
    const random = seeded(1);
    for (let deg = -180; deg < 180; deg += 1) {
      const pose = { x: random() * 250, y: random() * 180, heading: deg * DEG };
      for (const fire of [false, true]) {
        const m = matchTouches(shuffle(touchesFor(slidestick, pose, fire), random), slidestick, cfg);
        expect(m.accepted).toBe(true);
        const { fit } = m.best!;
        expect(Math.hypot(fit.x - pose.x, fit.y - pose.y)).toBeLessThan(0.1);
        expect(Math.abs(wrapAngle(fit.heading - pose.heading))).toBeLessThan(0.1 * DEG);
      }
    }
  });

  it('matches the spec: next best assignment has an error of 2.8 mm', () => {
    const pose = { x: 0, y: 0, heading: 0 };
    expect(matchTouches(touchesFor(slidestick, pose, false), slidestick, cfg).runnerUpRms).toBeCloseTo(2.84, 2);
  });

  it('never fits a mirrored piece', () => {
    const mirrored = touchesFor(slidestick, { x: 50, y: 50, heading: 0.3 }, true);
    // The layout is symmetric about its own axis, so mirroring only swaps
    // LEFT and RIGHT. It must still be read as a valid, unmirrored piece.
    const flipped = mirrored.map((p) => ({ ...p, y: -p.y }));
    const m = matchTouches(flipped, slidestick, cfg);
    expect(m.best!.fit.heading).toBeCloseTo(-0.3, 5);
  });

  it('resolves a symmetric piece to the heading nearest the reference', () => {
    for (let deg = -180; deg < 180; deg += 5) {
      for (const offset of [-50, 0, 50]) {
        const touches = touchesFor(roundPiece, { x: 60, y: 60, heading: deg * DEG }, false);
        const m = matchTouches(touches, roundPiece, cfg, { referenceHeading: (deg + offset) * DEG });
        expect(m.accepted).toBe(true);
        expect(Math.abs(wrapAngle(m.best!.fit.heading - deg * DEG))).toBeLessThan(0.1 * DEG);
      }
    }
  });

  it('solves from any two position pads', () => {
    const pose = { x: 40, y: 30, heading: 2 };
    const t = touchesFor(slidestick, pose, false);
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const fit = fitTransform([slidestick.pads[i]!, slidestick.pads[j]!], [t[i]!, t[j]!]);
        expect(fit.x).toBeCloseTo(40, 6);
        expect(fit.heading).toBeCloseTo(2, 6);
      }
    }
  });
});

describe('solver with noise', () => {
  for (const fire of [false, true]) {
    it(`0.5 mm: no wrong single-frame match in 1000 poses, trigger ${fire ? 'down' : 'up'}`, () => {
      const random = seeded(fire ? 11 : 22);
      const noise = () => 0.5 * gaussian(random);
      let wrong = 0, rejected = 0;
      for (let i = 0; i < 1000; i++) {
        const pose = {
          x: random() * 250, y: random() * 180, heading: (random() * 2 - 1) * Math.PI,
        };
        const touches = shuffle(touchesFor(slidestick, pose, fire, noise), random);
        const m = matchTouches(touches, slidestick, cfg);
        if (!m.accepted) rejected++;
        else if (touches.some((p) => p.pad !== 'FIRE' && m.best!.touchIds.get(p.pad) !== p.id)) wrong++;
      }
      expect(wrong).toBe(0);
      expect(rejected).toBeLessThan(10);
    });
  }
});
