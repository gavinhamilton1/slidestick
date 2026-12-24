import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { sweep } from '../../src/game/collision';
import type { Enemy, EnemyKind } from '../../src/game/entities';
import { Flow } from '../../src/game/flow';
import { level1, LEVELS, type Level, type Spawn } from '../../src/game/levels';
import { weaponsAt, World, type Carry, type GameEventType, type Pose2 } from '../../src/game/world';
import { seeded } from './helpers';

const G = CONFIG.game;
const W = 158, H = 227; // an 11 inch tablet, held upright
const DOWN = Math.PI / 2;
const FRAME = 1 / 60;

function game(level: Level = level1, seed = 1, carry?: Carry) {
  const log: { type: GameEventType; t: number }[] = [];
  const world: World = new World(level, W, H, (type) => log.push({ type, t: world.time }), seeded(seed), carry);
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

const plain = { name: 'test', boss: 'nothing', power: 0, shotSpeed: 1 };
const one = (kind: EnemyKind, extra: Partial<Spawn> = {}): Level => ({
  ...plain,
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

type Spot = { x: number; y: number; vx: number; vy: number };
/** A simple player with a shaky aim: shoots at the nearest threat, moves round bosses, picks things up and dodges some of what's coming. */
const GOOD = { reactS: 0.3, pressS: 0.3, wobble: 0.4, hand: 120, sees: 45 };
const BEGINNER = { reactS: 0.7, pressS: 0.45, wobble: 0.8, hand: 70, sees: 28 };
function play(seed: number, immortal: boolean, level: Level = level1, skill = GOOD, carry?: Carry) {
  const g = game(level, seed, carry);
  const { world, pose } = g;
  const home = { x: W * G.start.x, y: H * G.start.y }, random = seeded(seed + 1000);
  Object.assign(pose, home);
  world.teleport(pose);
  let shaky = 0, next = 0, hits = 0, bossHits = 0, before = world.shields, looked = -1, goal = home, target: Spot | undefined;
  const causes: string[] = [];
  const cause = () => {
    const b = world.boss?.boss?.beam, near = world.enemies.filter((e) => !e.hidden && Math.hypot(e.x - pose.x, e.y - pose.y) < e.radius + 17)[0];
    return near ? near.kind : b && b.age > 1.5 ? 'beam' : 'shot';
  };
  // The real piece has to stay on the glass, so there is little room above a boss.
  const inside = (v: number, size: number) => Math.max(18, Math.min(size - 18, v));
  while (world.outcome === 'playing' && world.time < 600) {
    if (world.shields < before) { hits++; if (world.boss) bossHits++; causes.push(cause()); }
    if (immortal) world.shields = 5;
    before = world.shields;
    const boss = world.boss;
    goal = home;
    const look = world.time - looked > skill.reactS; // nobody changes what they're aiming at straight away
    if (look) { looked = world.time; target = undefined; }
    if (boss && !boss.target && boss.entered) {
      const b = boss.boss!;
      let a = DOWN;
      if (boss.kind === 'boss') a = b.ringAngle;
      if (boss.kind === 'dread' && b.phase < 3) a = Math.sin(b.ringAngle) > 0 ? b.ringAngle : b.ringAngle + Math.PI;
      // It stays below, where there's room, and waits there for a way in to come round.
      a = DOWN + Math.max(-1.2, Math.min(1.2, a - DOWN - 2 * Math.PI * Math.round((a - DOWN) / (2 * Math.PI))));
      const reach = boss.kind === 'boss' ? 50 : 75;
      // The long way round, so that it doesn't fly into it.
      const here = Math.atan2(pose.y - boss.y, pose.x - boss.x), off = a - here - 2 * Math.PI * Math.round((a - here) / (2 * Math.PI));
      const way = here + Math.max(-0.5, Math.min(0.5, off));
      goal = { x: inside(boss.x + Math.cos(way) * reach, W), y: inside(boss.y + Math.sin(way) * reach, H) };
      if (look) target = boss;
    }
    const gift = world.pickups[0];
    if (gift && gift.y > 40 && !(boss && Math.hypot(gift.x - boss.x, gift.y - boss.y) < 65)) goal = { x: inside(gift.x, W), y: inside(gift.y, H) };
    const threats = [...world.enemies.filter((e) => !e.boss && !e.hidden && e.health > 0), ...world.enemyShots.filter((s) => s.active)]
      .map((e) => ({ e, d: Math.hypot(e.x - pose.x, e.y - pose.y) })).sort((a, b) => a.d - b.d);
    if (look && threats[0] && (!boss || threats[0].d < 45 || (boss.kind === 'hive' && boss.boss!.open <= 0))) target = threats[0].e;
    const beam = boss?.boss?.beam;
    if (beam && beam.age > G.dread.beam.followS) {
      const side = pose.x < W / 2 ? 1 : -1;
      goal = { x: inside(pose.x + side * 60, W), y: pose.y };
    }
    const near = world.enemyShots.filter((s) => s.active).map((s) => {
      const x = pose.x - s.x, y = pose.y - s.y, v = Math.hypot(s.vx, s.vy), along = (x * s.vx + y * s.vy) / v;
      return { along, across: (y * s.vx - x * s.vy) / v, nx: -s.vy / v, ny: s.vx / v };
    }).filter((s) => s.along > 0 && s.along < skill.sees && Math.abs(s.across) < 18).sort((a, b) => a.along - b.along)[0];
    if (near && !(beam && beam.age > G.dread.beam.followS)) {
      const way = near.across < 0 ? -1 : 1;
      goal = { x: inside(pose.x + near.nx * way * 20, W), y: inside(pose.y + near.ny * way * 20, H) };
    }
    const dx = goal.x - pose.x, dy = goal.y - pose.y, d = Math.hypot(dx, dy);
    const stride = Math.min(d, skill.hand * FRAME); // mm/s
    if (d > 0) { pose.x += (dx / d) * stride; pose.y += (dy / d) * stride; }
    if (target) {
      const lead = Math.hypot(target.x - pose.x, target.y - pose.y) / G.shot.speed;
      pose.heading = Math.atan2(target.y + target.vy * lead - pose.y, target.x + target.vx * lead - pose.x) + shaky;
      if (world.time >= next) { g.press(); next = world.time + skill.pressS; shaky = (random() + random() - 1) * skill.wobble; }
    }
    g.run(FRAME);
  }
  return Object.assign(g, { hits, bossHits, causes });
}

describe('whole levels', () => {
  it.each(LEVELS.map((l) => [l.name, l] as const))('every wave of %s can be completed', (_, level) => {
    for (let seed = 1; seed <= 10; seed++) {
      const { world, count } = play(seed, true, level);
      expect(world.outcome).toBe('won');
      expect(count('wave')).toBe(level.waves.length);
    }
  });

  it.each(LEVELS.map((l) => [l.name, l] as const))('%s can be won within the five shields', (_, level) => {
    const won = Array.from({ length: 20 }, (_, i) => play(i + 1, false, level).world).filter((w) => w.outcome === 'won');
    console.log(`${level.name}: a good player won ${won.length} of 20`);
    expect(won.length).toBeGreaterThan(10);
  }, 30_000);

  it('get harder, for a beginner', () => {
    const hits = LEVELS.map((level) => {
      const runs = Array.from({ length: 20 }, (_, i) => play(i + 1, true, level, BEGINNER));
      const won = Array.from({ length: 20 }, (_, i) => play(i + 1, false, level, BEGINNER)).filter((g) => g.world.outcome === 'won');
      const avg = (f: (g: (typeof runs)[number]) => number) => runs.reduce((a, g) => a + f(g), 0) / runs.length;
      const boss = avg((g) => g.world.time - g.log.filter((e) => e.type === 'wave').at(-1)!.t), causes: Record<string, number> = {};
      for (const c of runs.flatMap((g) => g.causes)) causes[c] = (causes[c] ?? 0) + 1;
      console.log(`${level.name}: a beginner won ${won.length} of 20; ${avg((g) => g.world.time).toFixed(0)} s (boss ${boss.toFixed(0)} s), `
        + `${avg((g) => g.hits).toFixed(1)} hits (${avg((g) => g.bossHits).toFixed(1)} from the boss), ${avg((g) => g.world.power).toFixed(1)} power ups, ${JSON.stringify(causes)}`);
      console.log(`   hits in each game: ${runs.map((g) => g.hits).sort((a, b) => a - b).join(' ')}`);
      return runs.map((g) => g.hits).sort((a, b) => a - b)[10]!; // the middle one, because a few games go on and on
    });
    expect(hits[1]!).toBeGreaterThan(hits[0]!);
    expect(hits[2]!).toBeGreaterThan(hits[1]!);
  }, 30_000);
});
