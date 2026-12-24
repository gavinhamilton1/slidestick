import { CONFIG } from '../../src/config';
import type { Enemy, EnemyKind } from '../../src/game/entities';
import { level1, type Level, type Spawn } from '../../src/game/levels';
import { World, type Carry, type GameEventType, type Pose2 } from '../../src/game/world';
import { seeded } from './helpers';

/** People to try Rocket Blaster out, for the tests. */
const G = CONFIG.game;
export const W = 158, H = 227; // an 11 inch tablet, held upright
export const DOWN = Math.PI / 2;
export const FRAME = 1 / 60;

export function game(level: Level = level1, seed = 1, carry?: Carry) {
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

export const plain = { name: 'test', boss: 'nothing', power: 0, shotSpeed: 1, stayS: Infinity };
export const one = (kind: EnemyKind, extra: Partial<Spawn> = {}): Level => ({
  ...plain,
  waves: [{ name: 'w', latestStart: 0, spawns: [{ kind, edge: 'right', at: 0.5, delay: 0, ...extra }] }],
});

/** Put the only enemy somewhere and hold it there. */
export function pin(e: Enemy, x: number, y: number): Enemy {
  Object.assign(e, { x, y, px: x, py: y, vx: 0, vy: 0, entered: true, target: null });
  return e;
}

type Spot = { x: number; y: number; vx: number; vy: number };
/** A simple player with a shaky aim: shoots at the nearest threat, moves round bosses, picks things up and dodges some of what's coming. */
export const GOOD = { reactS: 0.3, pressS: 0.3, wobble: 0.4, hand: 120, sees: 45, easesOff: 0.75, noticesS: 0.4 };
export const BEGINNER = { reactS: 0.7, pressS: 0.45, wobble: 0.8, hand: 70, sees: 28, easesOff: 2, noticesS: 0.8 };
export function play(seed: number, immortal: boolean, level: Level = level1, skill = GOOD, carry?: Carry) {
  const g = game(level, seed, carry);
  const { world, pose } = g;
  const home = { x: W * G.start.x, y: H * G.start.y }, random = seeded(seed + 1000);
  Object.assign(pose, home);
  world.teleport(pose);
  let resting = false, shaky = 0, next = 0, hits = 0, bossHits = 0, before = world.shields, looked = -1, goal = home, target: Spot | undefined;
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
    const { strike } = world;
    if (strike && strike.age > skill.noticesS && Math.hypot(strike.x - pose.x, strike.y - pose.y) < G.strike.radius + 6) {
      goal = { x: inside(strike.x + (strike.x < W / 2 ? 1 : -1) * 50, W), y: pose.y };
    }
    if (world.heat > skill.easesOff) resting = true;
    else if (world.heat < 0.4) resting = false;
    const dx = goal.x - pose.x, dy = goal.y - pose.y, d = Math.hypot(dx, dy);
    const stride = Math.min(d, skill.hand * FRAME); // mm/s
    if (d > 0) { pose.x += (dx / d) * stride; pose.y += (dy / d) * stride; }
    if (target) {
      const lead = Math.hypot(target.x - pose.x, target.y - pose.y) / G.shot.speed;
      pose.heading = Math.atan2(target.y + target.vy * lead - pose.y, target.x + target.vx * lead - pose.x) + shaky;
      if (world.time >= next && !resting) { g.press(); next = world.time + skill.pressS; shaky = (random() + random() - 1) * skill.wobble; }
    }
    g.run(FRAME);
  }
  return Object.assign(g, { hits, bossHits, causes });
}

/** Somebody who doesn't think: they stay still, or slide from side to side, and hammer the button. */
export function camp(seed: number, level: Level, turns: boolean, carry?: Carry, slides = false) {
  const g = game(level, seed, carry), { world, pose } = g;
  Object.assign(pose, world.start);
  world.teleport(pose);
  while (world.outcome === 'playing' && world.time < 400) {
    const near = world.enemies.filter((e) => e.entered && !e.hidden).sort((a, b) => Math.hypot(a.x - pose.x, a.y - pose.y) - Math.hypot(b.x - pose.x, b.y - pose.y))[0];
    if (slides) pose.x = W / 2 + Math.sin(world.time * 1.2) * 45;
    if (turns && near) pose.heading = Math.atan2(near.y - pose.y, near.x - pose.x);
    if (Math.floor(world.time * 6) !== Math.floor((world.time + FRAME) * 6)) g.press(); // six times a second
    g.run(FRAME);
  }
  return world;
}
