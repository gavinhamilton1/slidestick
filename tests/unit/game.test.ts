import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { sweep } from '../../src/game/collision';
import type { Enemy, EnemyKind } from '../../src/game/entities';
import { Flow } from '../../src/game/flow';
import { level1, type Level, type Spawn } from '../../src/game/level1';
import { World, type GameEventType, type Pose2 } from '../../src/game/world';
import { seeded } from './helpers';

const G = CONFIG.game;
const W = 158, H = 227; // an 11 inch tablet, held upright
const DOWN = Math.PI / 2;
const FRAME = 1 / 60;

function game(level: Level = level1, seed = 1) {
  const log: { type: GameEventType; t: number }[] = [];
  const world: World = new World(level, W, H, (type) => log.push({ type, t: world.time }), seeded(seed));
  const pose: Pose2 = { x: 40, y: H / 2, heading: 0 };
  world.teleport(pose);
  return {
    world, pose, log,
    count: (type: GameEventType) => log.filter((e) => e.type === type).length,
    run(seconds: number) {
      for (let t = 0; t < seconds - 1e-9; t += FRAME) world.advance(FRAME, pose);
    },
    press() { world.pullTrigger(); },
  };
}

const one = (kind: EnemyKind, extra: Partial<Spawn> = {}): Level => ({
  name: 'test',
  waves: [{ name: 'w', latestStart: 0, spawns: [{ kind, edge: 'right', at: 0.5, delay: 0, ...extra }] }],
});

/** Put the only enemy somewhere and hold it there. */
function pin(e: Enemy, x: number, y: number): Enemy {
  Object.assign(e, { x, y, px: x, py: y, vx: 0, vy: 0, entered: true, target: null });
  return e;
}

describe('sweep', () => {
  it('finds a hit that a fast mover would step over', () => {
    expect(sweep(0, 0, 100, 0, 50, 0, 50, 0, 5)).toBeCloseTo(0.45);
    expect(sweep(0, 0, 100, 0, 50, 6, 50, 6, 5)).toBeNull();
    expect(sweep(0, 0, 40, 0, 50, 0, 50, 0, 5)).toBeNull();
    expect(sweep(0, 0, 0, 0, 3, 0, 3, 0, 5)).toBe(0);
  });
});

describe('level data', () => {
  it('matches the spec and is in order', () => {
    const contents = level1.waves.map((w) => {
      const n: Partial<Record<EnemyKind, number>> = {};
      for (const s of w.spawns) n[s.kind] = (n[s.kind] ?? 0) + 1;
      return n;
    });
    expect(contents).toEqual([
      { small: 4 }, { small: 6 }, { large: 3 }, { drone: 6 }, { turret: 2, small: 4 },
      { large: 2, drone: 6, turret: 1 }, { boss: 1 },
    ]);
    expect(level1.waves.map((w) => w.latestStart)).toEqual([3, 18, 38, 60, 82, 108, 135]);
    expect(level1.waves.map((w) => !!w.restoreShield))
      .toEqual([false, false, true, false, false, true, false]);
    for (const s of level1.waves.flatMap((w) => w.spawns)) {
      expect(s.at).toBeGreaterThanOrEqual(0);
      expect(s.at).toBeLessThanOrEqual(1);
    }
  });
});

describe('shooting', () => {
  it('fires once per press, no faster than every 120 ms, and loses no press', () => {
    const g = game();
    g.press(); g.run(0.05); g.press(); g.run(0.05);
    expect(g.count('fire')).toBe(1);
    g.run(0.1);
    expect(g.count('fire')).toBe(2);
    g.run(1);
    expect(g.count('fire')).toBe(2);
  });

  it('gives 50 shots for 50 presses', () => {
    const g = game();
    for (let i = 0; i < 50; i++) { g.press(); g.run(0.13); }
    expect(g.count('fire')).toBe(50);
  });

  it('hits something between the hull and the muzzle', () => {
    const g = game(one('turret'));
    g.run(1);
    pin(g.world.enemies[0]!, g.pose.x + 27, g.pose.y);
    g.press(); g.run(FRAME);
    expect(g.world.enemies[0]!.health).toBe(3);
  });

  it('splits a large asteroid in two, and ramming it does not', () => {
    const shot = game(one('large'));
    shot.run(1);
    pin(shot.world.enemies[0]!, 100, H / 2);
    for (let i = 0; i < 3; i++) { shot.press(); shot.run(0.5); }
    expect(shot.world.enemies.map((e) => e.kind)).toEqual(['small', 'small']);
    expect(shot.world.score).toBe(50);

    const rammed = game(one('large'));
    rammed.run(1);
    pin(rammed.world.enemies[0]!, 100, H / 2);
    rammed.pose.x = 150; // straight through it in one frame
    rammed.run(FRAME);
    expect(rammed.world.enemies).toHaveLength(0);
    expect(rammed.world.shields).toBe(4);
    expect(rammed.world.score).toBe(0);
  });

  it('can shoot down enemy shots', () => {
    const g = game(one('turret'));
    g.run(1);
    pin(g.world.enemies[0]!, 150, H / 2).fireTimer = 0;
    g.run(0.3);
    g.press(); g.run(0.8);
    expect(g.count('shotDestroyed')).toBe(1);
    expect(g.world.shields).toBe(5);
  });
});

describe('being hit', () => {
  it('costs one shield, then nothing for 1.5 s', () => {
    const g = game(one('turret'));
    g.run(1);
    pin(g.world.enemies[0]!, g.pose.x + 10, g.pose.y);
    g.run(1.4);
    expect(g.world.shields).toBe(4);
    expect(g.world.enemies).toHaveLength(1); // turrets survive contact
    g.run(0.3);
    expect(g.world.shields).toBe(3);
    g.run(10);
    expect(g.world.outcome).toBe('lost');
  });
});

describe('entries', () => {
  it('warns for 0.8 s and never enters near the rocket', () => {
    for (let seed = 0; seed < 30; seed++) {
      const random = seeded(seed);
      const g = game(level1, seed);
      let warned = 0;
      const known = new Set<Enemy>();
      for (let i = 0; i < 60 * 60; i++) {
        if (i % 90 === 0) Object.assign(g.pose, { x: random() * W, y: random() * H });
        g.run(FRAME);
        g.world.shields = 5;
        for (const e of g.world.enemies) {
          if (known.has(e)) continue;
          known.add(e);
          if (e.entered) continue; // split from a large asteroid
          warned++;
          const d = Math.hypot(e.x - g.pose.x, e.y - g.pose.y);
          expect(d).toBeGreaterThanOrEqual(G.entry.clearanceMm - 1);
        }
      }
      expect(warned).toBeGreaterThan(0);
      expect(g.count('warning')).toBeGreaterThanOrEqual(warned);
    }
    const g = game(one('small'));
    g.run(0.75);
    expect(g.world.enemies).toHaveLength(0);
    g.run(0.15);
    expect(g.world.enemies).toHaveLength(1);
  });
});

describe('the bottom third, where the hand is', () => {
  it('nothing comes in from it, wherever the rocket is and whatever the screen', () => {
    for (const [w, h] of [[W, H], [199, 265], [129, 143], [110, 158]] as const) {
      for (let seed = 0; seed < 15; seed++) {
        const random = seeded(seed);
        const world: World = new World(level1, w, h, (type, _x, y) => {
          if (type === 'warning') expect(y).toBeLessThanOrEqual(h * G.entry.depth + 0.01);
        }, seeded(seed));
        const pose = { ...world.start };
        const known = new Set<Enemy>();
        for (let i = 0; i < 60 * 150; i++) {
          if (i % 90 === 0) Object.assign(pose, { x: random() * w, y: random() * h });
          world.advance(FRAME, pose);
          world.shields = 5;
          if (world.time > 125) for (const e of world.enemies) if (!e.boss) e.health = 0;
          for (const e of world.enemies) {
            if (!known.has(e) && !e.entered) expect(e.y).toBeLessThanOrEqual(h * G.entry.depth + 0.01);
            known.add(e);
            if (e.kind === 'turret') expect(e.y).toBeLessThanOrEqual(h * G.entry.depth + 0.01);
            if (e.boss) expect(e.y + e.radius).toBeLessThan(h * G.entry.depth);
          }
        }
        expect(world.boss).toBeDefined();
      }
    }
  });

  it('a drone that gets past flies off the bottom instead of turning back', () => {
    const g = game(one('drone'));
    g.run(1);
    Object.assign(g.pose, { x: 40, y: 160 });
    const d = pin(g.world.enemies[0]!, 70, 175);
    d.angle = DOWN;
    let highest = Infinity;
    for (let i = 0; i < 60 * 5 && g.world.enemies.length > 0; i++) {
      g.run(FRAME);
      highest = Math.min(highest, d.y);
    }
    expect(highest).toBeGreaterThanOrEqual(175);
    expect(g.world.outcome).toBe('won'); // it is gone, so the wave is over
    expect(g.world.score).toBe(0);
  });
});

describe('waves', () => {
  it('start on time, or 2 s after the last was cleared, and the boss waits', () => {
    const waves = [
      { name: 'a', latestStart: 1, spawns: [] },
      { name: 'b', latestStart: 10, spawns: [{ kind: 'turret', edge: 'right', at: 0.5, delay: 0 }] },
      { name: 'c', latestStart: 12, needsClear: true, spawns: [] },
    ] satisfies Level['waves'];
    const g = game({ name: 't', waves });
    g.run(4);
    const starts = () => g.log.filter((e) => e.type === 'wave').map((e) => e.t);
    expect(starts()[0]).toBeCloseTo(1, 1);
    expect(starts()[1]).toBeCloseTo(3, 1);
    g.pose.y = 20;
    g.run(12);
    expect(starts()).toHaveLength(2); // the turret is still alive
    g.world.enemies[0]!.health = 0;
    g.run(2.2);
    expect(g.world.outcome).toBe('won');
  });
});

describe('boss', () => {
  function bossFight() {
    const g = game(one('boss'));
    g.run(1);
    const boss = pin(g.world.enemies[0]!, W / 2, H * G.boss.height);
    boss.fireTimer = 1e9;
    Object.assign(g.pose, { x: W / 2, y: 165, heading: -DOWN });
    g.world.teleport(g.pose);
    return { ...g, boss };
  }

  it('is only hurt through the opening', () => {
    const { boss, pose, press, run, count } = bossFight();
    const shoot = (gap: number) => {
      pose.heading = Math.atan2(boss.y - pose.y, boss.x - pose.x);
      boss.boss!.ringAngle = pose.heading + gap;
      press(); run(0.7);
    };
    shoot(0); // facing away from the rocket
    expect(boss.health).toBe(40);
    expect(count('blocked')).toBe(1);
    shoot(Math.PI);
    expect(boss.health).toBe(39);
  });

  it('changes phase at 20 health and keeps to 4 drones', () => {
    const { world, boss, press, run, count } = bossFight();
    boss.health = 21;
    boss.boss!.ringAngle = DOWN;
    press(); run(0.7);
    expect(boss.boss!.phase).toBe(2);
    expect(count('bossPhase')).toBe(1);
    let most = 0;
    for (let i = 0; i < 40 * 60; i++) {
      run(FRAME);
      world.shields = 5;
      world.rocket.invulnerable = 1;
      most = Math.max(most, world.enemies.filter((e) => e.kind === 'drone').length);
    }
    expect(most).toBe(4);
  });
});

describe('flow', () => {
  it('handles release, lift, and placing the rocket back', () => {
    const f = new Flow();
    const run = (s: number, grip: Parameters<Flow['update']>[1]) => {
      for (let t = 0; t < s; t += FRAME) f.update(FRAME, grip);
      return f.phase;
    };
    expect(run(1, 'ABSENT')).toBe('placing');
    expect(run(0.9, 'TRACKING')).toBe('countdown');
    expect(run(0.2, 'TRACKING')).toBe('playing');
    expect(run(1, 'RELEASED')).toBe('slow');
    expect(f.timeScale).toBe(0.25);
    expect(run(0.1, 'TRACKING')).toBe('playing');
    expect(run(1.7, 'RELEASED')).toBe('paused');
    expect(run(1.2, 'TRACKING')).toBe('playing');
    expect(run(0.05, 'LIFTED')).toBe('paused');
    expect(f.timeScale).toBe(0);
  });
});

/** A simple player: aims ahead of the nearest threat, and circles the boss. */
function play(seed: number, immortal: boolean) {
  const g = game(level1, seed);
  const { world, pose } = g;
  const home = { x: W * G.start.x, y: H * G.start.y };
  Object.assign(pose, home);
  world.teleport(pose);
  let next = 0;
  while (world.outcome === 'playing' && world.time < 600) {
    if (immortal) world.shields = 5;
    const boss = world.boss;
    let goal = home;
    let target: { x: number; y: number; vx: number; vy: number } | undefined;
    if (boss) {
      const a = boss.boss!.ringAngle;
      const reach = 50;
      // The real piece has to stay on the glass, so there is little room above the station.
      const inside = (v: number, size: number) => Math.max(18, Math.min(size - 18, v));
      goal = { x: inside(boss.x + Math.cos(a) * reach, W), y: inside(boss.y + Math.sin(a) * reach, H) };
      target = { x: boss.x, y: boss.y, vx: 0, vy: 0 };
    }
    const threats = [...world.enemies.filter((e) => !e.boss), ...world.enemyShots.filter((s) => s.active)]
      .map((e) => ({ e, d: Math.hypot(e.x - pose.x, e.y - pose.y) })).sort((a, b) => a.d - b.d);
    if (threats[0] && (!boss || threats[0].d < 45)) target = threats[0].e;
    const dx = goal.x - pose.x, dy = goal.y - pose.y, d = Math.hypot(dx, dy);
    const stride = Math.min(d, 120 * FRAME); // a hand moving at 120 mm/s
    if (d > 0) { pose.x += (dx / d) * stride; pose.y += (dy / d) * stride; }
    if (target) {
      const lead = Math.hypot(target.x - pose.x, target.y - pose.y) / G.shot.speed;
      pose.heading = Math.atan2(target.y + target.vy * lead - pose.y, target.x + target.vx * lead - pose.x);
      if (world.time >= next) { g.press(); next = world.time + 0.25; }
    }
    g.run(FRAME);
  }
  return g;
}

describe('whole level', () => {
  it('every wave can be completed', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { world, count } = play(seed, true);
      expect(world.outcome).toBe('won');
      expect(count('wave')).toBe(7);
    }
  });

  it('can be won within the five shields', () => {
    const runs = Array.from({ length: 20 }, (_, i) => play(i + 1, false).world);
    const won = runs.filter((w) => w.outcome === 'won');
    const avg = (f: (w: World) => number) => won.reduce((a, w) => a + f(w), 0) / won.length;
    console.log(`bot won ${won.length} of 20; average ${avg((w) => w.time).toFixed(0)} s, `
      + `${avg((w) => w.shields).toFixed(1)} shields left, score ${avg((w) => w.score).toFixed(0)}`);
    expect(won.length).toBeGreaterThan(0);
  });
});
