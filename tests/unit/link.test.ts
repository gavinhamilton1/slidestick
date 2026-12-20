import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { BallWorld, missBy, type Screen } from '../../src/link/ball';
import {
  layOut, poseAcross, SwipePairs, swipeFrom, toScreen, type Pose, type Swipe, type Vec,
} from '../../src/link/layout';
import { cleanCode, isCode, newCode } from '../../src/link/protocol';
import { makeQr } from '../../src/link/qr';

const LINK = CONFIG.link;
const DEG = Math.PI / 180;
const big = { width: 227, height: 158 }, small = { width: 180, height: 110 };
const swipe = (x: number, y: number, deg: number): Swipe => ({
  x, y, dx: Math.cos(deg * DEG), dy: Math.sin(deg * DEG),
});

/** The swipe somebody would make on a screen that really is at `pose`, aiming at a point. */
function aimedAt(pose: Pose, from: Vec, target: Vec): Swipe {
  const t = toScreen(target, pose), length = Math.hypot(t.x - from.x, t.y - from.y);
  const dx = (t.x - from.x) / length, dy = (t.y - from.y) / length;
  return { x: from.x + dx * 30, y: from.y + dy * 30, dx, dy };
}

describe('lining screens up', () => {
  const home: Pose = { x: 0, y: 0, angle: 0 };
  const cases: [string, Pose, Vec, Vec, Vec][] = [
    ['beside it', { x: 247, y: 30, angle: 0 }, { x: 237, y: 90 }, { x: 150, y: 80 }, { x: 80, y: 60 }],
    ['below it', { x: 20, y: 178, angle: 0 }, { x: 110, y: 168 }, { x: 110, y: 90 }, { x: 90, y: 50 }],
    ['upside down opposite', { x: 427, y: 130, angle: Math.PI }, { x: 237, y: 70 }, { x: 150, y: 75 }, { x: 100, y: 55 }],
    ['turned a quarter', { x: 357, y: 0, angle: Math.PI / 2 }, { x: 237, y: 80 }, { x: 150, y: 80 }, { x: 85, y: 50 }],
  ];
  it.each(cases)('finds a smaller screen %s', (_, real, spot, fromA, fromB) => {
    const pose = poseAcross(big, aimedAt(home, fromA, spot), small, aimedAt(real, fromB, spot), 20, LINK.layout);
    expect(pose.x).toBeCloseTo(real.x, 4);
    expect(pose.y).toBeCloseTo(real.y, 4);
    expect(Math.cos(pose.angle - real.angle)).toBeCloseTo(1, 6);
  });

  it('follows the swipes when the screens are nowhere near square', () => {
    const pose = poseAcross(big, swipe(180, 80, 0), small, swipe(60, 55, 140), 20, LINK.layout);
    expect(pose.angle / DEG).toBeCloseTo(40, 4);
  });

  it('chains three screens, and drops one that goes', () => {
    const pairs = new SwipePairs();
    pairs.add(1, swipe(180, 80, 0));
    pairs.add(1, swipe(180, 70, 0)); // a second try replaces the first
    pairs.add(2, swipe(40, 70, 180));
    expect(pairs.waiting).toBeNull();
    pairs.add(3, swipe(40, 50, 180));
    pairs.add(2, swipe(190, 50, 0));
    const sizes = new Map([[1, big], [2, big], [3, small]]);
    const poses = layOut(sizes, pairs.links, 20, LINK.layout);
    expect(poses.get(2)).toMatchObject({ x: 247 });
    expect(poses.get(2)!.y).toBeCloseTo(0, 6);
    expect(poses.get(3)!.x).toBeCloseTo(494, 6);
    pairs.remove(2);
    expect(layOut(sizes, pairs.links, 20, LINK.layout).size).toBe(1);
  });

  it('ignores a tap', () => {
    expect(swipeFrom({ x: 0, y: 0 }, { x: 3, y: 2 }, LINK.minSwipe)).toBeNull();
    expect(swipeFrom({ x: 0, y: 0 }, { x: 30, y: 40 }, LINK.minSwipe)).toEqual({ x: 30, y: 40, dx: 0.6, dy: 0.8 });
  });
});

describe('the ball', () => {
  const a: Screen = { pose: { x: 0, y: 0, angle: 0 }, size: big };
  const b: Screen = { pose: { x: 427, y: 130, angle: Math.PI }, size: small };
  const onAny = (p: Vec) => [a, b].some((s) => {
    const q = toScreen(p, s.pose);
    return q.x >= 0 && q.y >= 0 && q.x <= s.size.width && q.y <= s.size.height;
  });

  it('rolls across the gap and never stops in it', () => {
    for (let speed = 20; speed <= 500; speed += 7) {
      const world = new BallWorld(LINK.ball, [a, b]);
      world.set({ x: 200, y: 80, vx: speed, vy: 0 });
      world.advance(20);
      expect(Math.hypot(world.ball.vx, world.ball.vy)).toBe(0);
      expect(onAny(world.ball)).toBe(true);
    }
    const world = new BallWorld(LINK.ball, [a, b]);
    world.set({ x: 200, y: 80, vx: 160, vy: 0 });
    world.advance(5);
    expect(world.ball.x).toBeGreaterThan(247);
  });

  it('stays on the screens however it is thrown', () => {
    for (let i = 0; i < 400; i++) {
      const world = new BallWorld(LINK.ball, [a, b]);
      const angle = i * 2.399, speed = 100 + (i % 9) * 50;
      world.set({ x: 20 + (i * 37) % 190, y: 15 + (i * 53) % 130, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed });
      world.advance(10);
      expect(onAny(world.ball), `throw ${i}`).toBe(true);
      expect(world.ball.vx).toBe(0);
    }
  });

  it('ends up in the same place on a slow screen and a fast one', () => {
    const start = { x: 50, y: 40, vx: 320, vy: 210 };
    const [fast, slow] = [1 / 120, 1 / 23].map((dt) => {
      const world = new BallWorld(LINK.ball, [a, b]);
      world.set(start);
      for (let t = 0; t < 10; t += dt) world.advance(dt);
      return world.ball;
    });
    expect(fast).toEqual(slow);
  });

  it('measures how far a finger lands from the line', () => {
    const left = { x: 200, y: 80, vx: 100, vy: 0 };
    expect(missBy(left, { x: 260, y: 86 })).toBeCloseTo(6);
    expect(missBy(left, { x: 260, y: 77 })).toBeCloseTo(-3);
  });
});

describe('codes', () => {
  it('makes codes that can be typed back in', () => {
    for (let i = 0; i < 50; i++) expect(isCode(newCode())).toBe(true);
    expect(cleanCode(' bc-dfgh ')).toBe('BCDFG');
    expect(isCode('BCDF')).toBe(false);
    expect(isCode('BCDFA')).toBe(false);
  });

  it('makes a QR code the right size, and refuses one that is too long', () => {
    expect(makeQr('https://slidestick.fun/play/#link=BCDFG')).toHaveLength(29);
    expect(() => makeQr('x'.repeat(107))).toThrow();
  });
});
