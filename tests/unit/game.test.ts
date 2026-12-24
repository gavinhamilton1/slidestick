import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { sweep } from '../../src/game/collision';
import type { Enemy, EnemyKind } from '../../src/game/entities';
import { Flow } from '../../src/game/flow';
import { level1, LEVELS, type Level } from '../../src/game/levels';
import { weaponsAt, World } from '../../src/game/world';
import { seeded } from './helpers';
import { DOWN, FRAME, game, H, one, pin, plain, W } from './rocketPlayers';

const G = CONFIG.game;

describe('sweep', () => {
  it('finds a hit that a fast mover would step over', () => {
    expect(sweep(0, 0, 100, 0, 50, 0, 50, 0, 5)).toBeCloseTo(0.45);
    expect(sweep(0, 0, 100, 0, 50, 6, 50, 6, 5)).toBeNull();
    expect(sweep(0, 0, 40, 0, 50, 0, 50, 0, 5)).toBeNull();
    expect(sweep(0, 0, 0, 0, 3, 0, 3, 0, 5)).toBe(0);
  });
});

describe('level data', () => {
  it('is as it was planned, and in order', () => {
    const contents = level1.waves.map((w) => {
      const n: Partial<Record<EnemyKind, number>> = {};
      for (const s of w.spawns) n[s.kind] = (n[s.kind] ?? 0) + 1;
      return n;
    });
    expect(contents).toEqual([
      { small: 4 }, { small: 6 }, { large: 3, drone: 2 }, { drone: 6, turret: 1, small: 2 }, { turret: 2, small: 4, large: 1, drone: 2 },
      { large: 2, drone: 6, turret: 3 }, { boss: 1 },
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

  it('gives 50 shots for 50 presses, when there is time to cool down between them', () => {
    const g = game();
    for (let i = 0; i < 50; i++) { g.press(); g.run(0.4); }
    expect(g.count('fire')).toBe(50);
    expect(g.count('overheat')).toBe(0);
  });

  it('gets too hot to fire when the button is hammered, and sooner with more power ups', () => {
    const hammer = (power: number) => {
      const g = game(level1, 1, { score: 0, power });
      while (!g.world.overheated) { g.press(); g.run(0.13); }
      const shots = g.count('fire');
      g.press(); g.run(1);
      expect(g.count('fire')).toBe(shots); // locked
      g.run(4);
      expect(g.count('fire')).toBe(shots); // and that press isn't saved up
      expect(g.count('cooled')).toBe(1);
      g.press(); g.run(0.1);
      expect(g.count('fire')).toBe(shots + 1);
      return shots;
    };
    expect(hammer(G.weapons.order.length)).toBeLessThan(hammer(0));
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

describe('staying in one place', () => {
  const quiet = () => {
    const g = game({ ...one('turret'), stayS: 3 });
    g.run(1);
    pin(g.world.enemies[0]!, 150, 20).fireTimer = 1e9;
    return g;
  };

  it('gets you aimed at, and costs a shield if you ignore it', () => {
    const g = quiet();
    g.run(3);
    expect(g.world.strike).toMatchObject({ x: g.pose.x, y: g.pose.y });
    g.run(G.strike.aimS);
    expect(g.count('strike')).toBe(1);
    expect(g.world.shields).toBe(4);
  });

  it('is safe if you move out of the target in time, and never happens if you keep moving', () => {
    const g = quiet();
    g.run(3);
    g.pose.x += G.strike.radius + 4;
    g.run(G.strike.aimS);
    expect(g.count('strike')).toBe(1);
    expect(g.world.shields).toBe(5);

    const m = quiet();
    for (let i = 0; i < 10; i++) { m.pose.x = i % 2 ? 40 : 90; m.run(1.5); }
    expect(m.count('target')).toBe(0);
  });

  it('is fine when there is nobody about', () => {
    const g = game({ ...level1, waves: [{ name: 'later', latestStart: 60, spawns: [] }] });
    g.run(20);
    expect(g.count('target')).toBe(0);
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
  }, 30_000); // it plays 60 whole levels, which is slow on GitHub's machines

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
    const g = game({ ...plain, waves });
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
    expect(boss.health).toBe(G.enemies.boss.health);
    expect(count('blocked')).toBe(1);
    shoot(Math.PI);
    expect(boss.health).toBe(G.enemies.boss.health - 1);
  });

  it('never waits for a rock that was knocked away before it got here', () => {
    const g = game(one('small'));
    g.run(1);
    Object.assign(g.world.enemies[0]!, { x: W + 6, y: 50, vx: 20, vy: 0, entered: false });
    g.run(5);
    expect(g.world.enemies).toHaveLength(0);
    expect(g.world.outcome).toBe('won');
  });

  it('changes phase halfway and keeps to 4 drones', () => {
    const { world, boss, press, run, count } = bossFight();
    boss.health = G.phases.boss[0]! + 1;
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

describe('the later levels', () => {
  it('end in a boss each, and bring in something new', () => {
    const kinds = LEVELS.map((l) => new Set(l.waves.flatMap((w) => w.spawns.map((q) => q.kind))));
    expect(LEVELS.map((l) => l.waves.at(-1)!.spawns.map((q) => q.kind))).toEqual([['boss'], ['hive'], ['dread']]);
    expect(kinds[1]!.has('weaver') && kinds[1]!.has('mine')).toBe(true);
    expect(kinds[2]!.has('phantom') && kinds[2]!.has('gunship')).toBe(true);
    expect(kinds[0]!.has('weaver') || kinds[1]!.has('gunship')).toBe(false);
    for (const l of LEVELS) {
      for (const q of l.waves.flatMap((w) => w.spawns)) { expect(q.at).toBeGreaterThanOrEqual(0); expect(q.at).toBeLessThanOrEqual(1); }
      expect(l.waves.map((w) => w.latestStart)).toEqual(l.waves.map((w) => w.latestStart).sort((a, b) => a - b));
    }
  });

  it('a mine lets off shots when it goes', () => {
    const g = game(one('mine'));
    g.run(1);
    const m = pin(g.world.enemies[0]!, 100, H / 2);
    for (let i = 0; i < G.enemies.mine.health; i++) { g.press(); g.run(0.4); }
    expect(m.health).toBeLessThanOrEqual(0);
    expect(g.count('enemyFire')).toBe(G.mine.shots);
  });

  it("a phantom can't be hit or hurt anybody while it's hidden, and never appears on the rocket", () => {
    const g = game(one('phantom'));
    g.run(1);
    const e = g.world.enemies[0]!;
    expect(e.hidden).toBe(true);
    Object.assign(e, { x: g.pose.x + 30, y: g.pose.y, px: g.pose.x + 30, py: g.pose.y, target: { x: g.pose.x + 30, y: g.pose.y } });
    e.target = { x: 150, y: 20 };
    g.press(); g.run(FRAME);
    expect(e.health).toBe(G.enemies.phantom.health);
    let seen = 0, was = true;
    for (let i = 0; i < 60 * 40; i++) {
      g.world.shields = 5;
      g.run(FRAME);
      if (was && !e.hidden) { seen++; expect(Math.hypot(e.x - g.pose.x, e.y - g.pose.y)).toBeGreaterThan(G.phantom.clearanceMm - 16); }
      was = e.hidden;
    }
    expect(seen).toBeGreaterThan(5);
  });

  function boss(kind: 'hive' | 'dread', power = 0) {
    const g = game(one(kind), 1, { score: 0, power });
    g.run(1);
    const e = g.world.boss!;
    pin(e, W / 2, H * G.boss.height).fireTimer = 1e9;
    e.boss!.droneTimer = 1e9;
    Object.assign(g.pose, { x: W / 2, y: 175, heading: -DOWN });
    g.world.teleport(g.pose);
    return { ...g, e, b: e.boss! };
  }

  it('the hive only opens once its pods have gone, and then grows more', () => {
    const { world, e, b, run, press, count } = boss('hive');
    const pods = () => world.enemies.filter((q) => q.kind === 'pod');
    expect(pods()).toHaveLength(G.hive.pods[0]!);
    for (const q of pods()) q.hidden = true; // so that the shot gets through
    press(); run(1);
    expect(e.health).toBe(G.enemies.hive.health);
    expect(count('blocked')).toBe(1);
    for (const q of pods()) q.health = 0;
    run(0.1);
    expect(b.open).toBeGreaterThan(0);
    press(); run(1);
    expect(e.health).toBe(G.enemies.hive.health - 1);
    run(G.hive.openS);
    expect(b.open).toBe(0);
    expect(pods()).toHaveLength(G.hive.pods[0]!);
  });

  it('the dreadnought has two ways in, and no ring by the end', () => {
    const { e, b, pose, run, press } = boss('dread');
    const shoot = (gap: number) => {
      const before = e.health;
      pose.heading = Math.atan2(e.y - pose.y, e.x - pose.x);
      b.ringAngle = pose.heading + gap;
      press(); run(0.75);
      return before - e.health;
    };
    expect(shoot(0)).toBe(1);
    expect(shoot(Math.PI)).toBe(1);
    expect(shoot(Math.PI / 2)).toBe(0);
    b.phase = 3;
    b.beamTimer = 1e9;
    expect(shoot(Math.PI / 2)).toBe(1);
  });

  it('its beam gives time to get out of the way, and hurts anybody who stays', () => {
    for (const move of [true, false]) {
      const { world, b, pose, run, count } = boss('dread');
      b.phase = 2;
      b.beamTimer = 0;
      b.droneTimer = 1e9;
      run(0.1);
      expect(count('beamCharge')).toBe(1);
      run(G.dread.beam.followS);
      if (move) pose.x += 45;
      run(G.dread.beam.holdS + G.dread.beam.fireS);
      expect(count('beam')).toBe(1);
      expect(world.shields).toBe(move ? 5 : 4);
    }
  });
});

describe('power ups', () => {
  it('are left behind by what carries them, and make the rocket stronger', () => {
    const level = one('small', { drop: true });
    level.waves.push({ name: 'later', latestStart: 60, needsClear: true, spawns: [{ kind: 'small', edge: 'top', at: 0.5, delay: 50 }] });
    const g = game(level);
    g.run(1);
    pin(g.world.enemies[0]!, 100, H / 2);
    g.press(); g.run(0.4);
    expect(g.world.pickups).toHaveLength(1);
    expect(g.world.nextPickup).toBe(G.weapons.order[0]);
    Object.assign(g.pose, { x: g.world.pickups[0]!.x, y: g.world.pickups[0]!.y });
    g.run(0.1);
    expect(g.world.pickups).toHaveLength(0);
    expect(g.world.power).toBe(1);
    expect(g.count('pickup')).toBe(1);
  });

  it('every step does more damage than the last', () => {
    const damage = (power: number) => {
      const w = weaponsAt(power);
      return G.weapons.barrels[w.blaster]!.length * G.weapons.plasma[w.plasma]!.damage + w.missile * G.weapons.missile.damage;
    };
    const all = G.weapons.order.map((_, i) => damage(i)).concat(damage(G.weapons.order.length));
    for (let i = 1; i < all.length; i++) expect(all[i]!).toBeGreaterThan(all[i - 1]!);
  });

  it('missiles turn towards enemies, and one press is one shot for accuracy', () => {
    const g = game(one('turret'), 1, { score: 0, power: G.weapons.order.length });
    g.run(1);
    pin(g.world.enemies[0]!, 110, H / 2 - 45); // well off to the side
    g.world.enemies[0]!.fireTimer = 1e9;
    g.press(); g.run(2);
    expect(g.world.enemies[0]?.health ?? 0).toBeLessThan(G.enemies.turret.health);
    expect(g.world.accuracy).toBe(1);
  });

  it('a hit costs one, but never what the level gives you', () => {
    const level = { ...one('turret'), power: 2 };
    const g = game(level, 1, { score: 500, power: 3 });
    g.run(1);
    pin(g.world.enemies[0]!, g.pose.x + 10, g.pose.y);
    g.run(0.1);
    expect(g.world.power).toBe(2);
    g.run(3);
    expect(g.world.power).toBe(2);
    expect(g.world.score).toBe(500);
  });

  it('mend a shield once the rocket has everything', () => {
    const g = game(one('turret'), 1, { score: 0, power: G.weapons.order.length });
    g.world.shields = 3;
    g.world.pickups.push({ x: g.pose.x, y: g.pose.y, px: 0, py: 0, vx: 0, vy: 0, age: 0 });
    g.run(0.1);
    expect(g.world.shields).toBe(4);
  });
});
