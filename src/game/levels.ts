import type { Edge, EnemyKind } from './entities';

export interface Spawn {
  kind: EnemyKind;
  edge: Edge;
  at: number; // 0 to 1 along the edge, from the top or left. The sides stop at `entry.depth`.
  delay: number; // seconds after the wave starts
  /** Carries a power up, which it leaves behind when it's shot. */
  drop?: boolean;
}

export interface Wave {
  name: string;
  /** Starts by this time, or sooner if the wave before it is cleared. */
  latestStart: number; // seconds
  /** Wait for the wave before it to be cleared, however long that takes. */
  needsClear?: boolean;
  restoreShield?: boolean;
  spawns: Spawn[];
}

export interface Level {
  name: string;
  /** The end of level boss, as it's named in a sentence. */
  boss: string;
  /** The power ups the rocket always has here, even after being hit. Later levels would be too hard without. */
  power: number;
  /** How fast enemy shots go, next to the first level. */
  shotSpeed: number;
  /** Seconds that the rocket can stay in one place before something aims at it. */
  stayS: number;
  waves: Wave[];
}

const s = (kind: EnemyKind, edge: Edge, at: number, delay: number): Spawn =>
  ({ kind, edge, at, delay });
/** The same, but it carries a power up. */
const gift = (...spawn: Parameters<typeof s>): Spawn => ({ ...s(...spawn), drop: true });

export const level1: Level = {
  name: 'Asteroid Belt',
  boss: 'the mining station',
  power: 0,
  shotSpeed: 1,
  stayS: 4,
  waves: [
    {
      name: 'Wave 1',
      latestStart: 3,
      spawns: [
        s('small', 'right', 0.5, 0), s('small', 'right', 0.25, 2),
        s('small', 'right', 0.75, 4), gift('small', 'right', 0.4, 6),
      ],
    },
    {
      name: 'Wave 2',
      latestStart: 18,
      spawns: [
        s('small', 'left', 0.5, 0), s('small', 'right', 0.5, 2),
        s('small', 'left', 0.25, 4), gift('small', 'right', 0.75, 6),
        s('small', 'left', 0.75, 8), s('small', 'right', 0.25, 10),
      ],
    },
    {
      name: 'Wave 3',
      latestStart: 38,
      restoreShield: true,
      spawns: [
        s('large', 'top', 0.3, 0), s('large', 'right', 0.6, 3), s('large', 'left', 0.4, 6),
        s('drone', 'top', 0.8, 5), s('drone', 'top', 0.2, 9),
      ],
    },
    {
      name: 'Wave 4',
      latestStart: 60,
      spawns: [
        s('drone', 'left', 0.5, 0), s('drone', 'right', 0.5, 0),
        s('drone', 'top', 0.3, 5), gift('drone', 'top', 0.7, 5),
        s('drone', 'left', 0.3, 10), s('drone', 'right', 0.7, 10),
        s('turret', 'top', 0.5, 2), s('small', 'left', 0.6, 7), s('small', 'right', 0.6, 8),
      ],
    },
    {
      name: 'Wave 5',
      latestStart: 82,
      spawns: [
        s('turret', 'left', 0.5, 0), s('turret', 'right', 0.5, 0),
        s('small', 'top', 0.3, 3), s('small', 'right', 0.2, 5),
        s('small', 'top', 0.7, 8), s('small', 'left', 0.2, 10),
        s('large', 'top', 0.5, 4), s('drone', 'left', 0.6, 7), s('drone', 'right', 0.6, 9),
      ],
    },
    {
      name: 'Wave 6',
      latestStart: 108,
      restoreShield: true,
      spawns: [
        gift('turret', 'top', 0.5, 0), s('large', 'left', 0.4, 1), s('large', 'right', 0.6, 4),
        s('drone', 'left', 0.7, 6), s('drone', 'right', 0.3, 6),
        s('drone', 'top', 0.2, 11), s('drone', 'top', 0.8, 11),
        s('drone', 'left', 0.2, 16), s('drone', 'right', 0.8, 16),
        s('turret', 'left', 0.3, 8), s('turret', 'right', 0.3, 8),
      ],
    },
    {
      name: 'Mining station',
      latestStart: 135,
      needsClear: true,
      spawns: [s('boss', 'top', 0.5, 0)],
    },
  ],
};

export const level2: Level = {
  name: 'Drone Nebula',
  boss: 'the hive',
  power: 2,
  shotSpeed: 1.25,
  stayS: 3.7,
  waves: [
    {
      name: 'Wave 1',
      latestStart: 3,
      spawns: [
        s('weaver', 'top', 0.3, 0), s('weaver', 'top', 0.7, 1), s('weaver', 'left', 0.3, 3), gift('weaver', 'right', 0.3, 4),
        s('weaver', 'top', 0.5, 9),
      ],
    },
    {
      name: 'Wave 2',
      latestStart: 22,
      spawns: [
        s('mine', 'top', 0.5, 0), s('small', 'left', 0.3, 1), s('small', 'right', 0.3, 2),
        s('mine', 'top', 0.25, 3), s('mine', 'top', 0.75, 3.5), s('small', 'left', 0.6, 5.5), s('small', 'right', 0.6, 6),
        s('weaver', 'top', 0.4, 3), s('weaver', 'top', 0.6, 7),
      ],
    },
    {
      name: 'Wave 3',
      latestStart: 44,
      restoreShield: true,
      spawns: [
        s('turret', 'left', 0.4, 0), gift('turret', 'right', 0.4, 0),
        s('weaver', 'top', 0.5, 2), s('weaver', 'top', 0.2, 4), s('weaver', 'top', 0.8, 5.5),
        s('mine', 'top', 0.5, 1), s('weaver', 'left', 0.2, 5), s('weaver', 'right', 0.2, 5),
      ],
    },
    {
      name: 'Wave 4',
      latestStart: 68,
      spawns: [
        s('drone', 'left', 0.2, 0), s('drone', 'right', 0.2, 0), s('drone', 'top', 0.5, 0.5), s('mine', 'top', 0.4, 2.5),
        s('drone', 'left', 0.5, 4), s('drone', 'right', 0.5, 4), s('mine', 'top', 0.6, 5.5), s('drone', 'top', 0.5, 6.5),
        s('weaver', 'top', 0.3, 3), s('weaver', 'top', 0.7, 3),
      ],
    },
    {
      name: 'Wave 5',
      latestStart: 92,
      restoreShield: true,
      spawns: [
        s('large', 'top', 0.3, 0), s('weaver', 'right', 0.3, 1), s('large', 'left', 0.4, 3), gift('weaver', 'left', 0.2, 4),
        s('large', 'right', 0.5, 6), s('weaver', 'top', 0.6, 7),
        s('mine', 'top', 0.5, 3), s('drone', 'top', 0.2, 8), s('drone', 'top', 0.8, 8),
      ],
    },
    {
      name: 'Wave 6',
      latestStart: 120,
      restoreShield: true,
      spawns: [
        s('turret', 'left', 0.3, 0), s('turret', 'right', 0.3, 0), s('weaver', 'top', 0.4, 1), s('weaver', 'top', 0.6, 2.5),
        s('mine', 'top', 0.5, 4), s('drone', 'left', 0.6, 6), s('drone', 'right', 0.6, 6), gift('weaver', 'top', 0.3, 8), s('weaver', 'top', 0.7, 8.5),
        s('mine', 'top', 0.2, 5), s('mine', 'top', 0.8, 5),
      ],
    },
    { name: 'The hive', latestStart: 150, needsClear: true, spawns: [s('hive', 'top', 0.5, 0)] },
  ],
};

export const level3: Level = {
  name: 'Alien Stronghold',
  boss: 'the dreadnought',
  power: 3,
  shotSpeed: 1.3,
  stayS: 3.5,
  waves: [
    {
      name: 'Wave 1',
      latestStart: 3,
      spawns: [
        s('phantom', 'top', 0.5, 0), s('weaver', 'left', 0.3, 2), s('weaver', 'right', 0.3, 2.5), gift('phantom', 'top', 0.3, 4),
        s('phantom', 'top', 0.7, 2), s('weaver', 'top', 0.5, 7),
      ],
    },
    {
      name: 'Wave 2',
      latestStart: 26,
      spawns: [
        gift('gunship', 'top', 0.5, 0), s('small', 'left', 0.4, 1.5), s('small', 'right', 0.4, 2.5),
        s('small', 'left', 0.7, 4), s('small', 'right', 0.7, 5),
        s('phantom', 'top', 0.2, 2), s('mine', 'top', 0.3, 4), s('mine', 'top', 0.7, 6),
      ],
    },
    {
      name: 'Wave 3',
      latestStart: 50,
      restoreShield: true,
      spawns: [
        s('mine', 'top', 0.3, 0), s('mine', 'top', 0.7, 0), s('drone', 'left', 0.3, 1.5), s('drone', 'right', 0.3, 1.5),
        s('drone', 'left', 0.6, 3), s('drone', 'right', 0.6, 3), s('mine', 'top', 0.5, 4), s('drone', 'top', 0.2, 5), s('drone', 'top', 0.8, 5),
        s('phantom', 'top', 0.5, 3), s('phantom', 'top', 0.3, 7), s('weaver', 'top', 0.5, 9),
      ],
    },
    {
      name: 'Wave 4',
      latestStart: 76,
      restoreShield: true,
      spawns: [
        s('turret', 'left', 0.5, 0), s('turret', 'right', 0.5, 0), s('phantom', 'top', 0.3, 1),
        gift('phantom', 'top', 0.7, 3), s('phantom', 'top', 0.5, 5.5),
        s('gunship', 'top', 0.5, 0), s('mine', 'top', 0.4, 5), s('mine', 'top', 0.6, 8),
      ],
    },
    {
      name: 'Wave 5',
      latestStart: 104,
      restoreShield: true,
      spawns: [
        s('gunship', 'left', 0.2, 0), gift('gunship', 'right', 0.2, 2.5), s('weaver', 'top', 0.5, 4.5),
        s('weaver', 'top', 0.3, 6), s('weaver', 'top', 0.7, 7),
        s('phantom', 'top', 0.5, 2), s('phantom', 'top', 0.4, 7), s('mine', 'top', 0.5, 5),
      ],
    },
    {
      name: 'Wave 6',
      latestStart: 134,
      restoreShield: true,
      spawns: [
        s('gunship', 'top', 0.5, 0), s('large', 'left', 0.4, 1.5), s('large', 'right', 0.4, 2.5), gift('phantom', 'top', 0.3, 4),
        s('drone', 'left', 0.5, 5.5), s('drone', 'right', 0.5, 5.5), s('phantom', 'top', 0.7, 7), s('drone', 'top', 0.5, 8),
        s('gunship', 'top', 0.3, 4), s('weaver', 'left', 0.3, 7), s('weaver', 'right', 0.3, 7), s('phantom', 'top', 0.5, 9),
      ],
    },
    { name: 'The dreadnought', latestStart: 165, needsClear: true, restoreShield: true, spawns: [s('dread', 'top', 0.5, 0)] },
  ],
};

export const LEVELS: readonly Level[] = [level1, level2, level3];
