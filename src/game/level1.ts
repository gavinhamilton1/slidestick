import type { Edge, EnemyKind } from './entities';

export interface Spawn {
  kind: EnemyKind;
  edge: Edge;
  at: number; // 0 to 1 along the edge, from the top or left. The sides stop at `entry.depth`.
  delay: number; // seconds after the wave starts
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

export interface Level { name: string; waves: Wave[] }

const s = (kind: EnemyKind, edge: Edge, at: number, delay: number): Spawn =>
  ({ kind, edge, at, delay });

export const level1: Level = {
  name: 'Asteroid Belt',
  waves: [
    {
      name: 'Wave 1',
      latestStart: 3,
      spawns: [
        s('small', 'right', 0.5, 0), s('small', 'right', 0.25, 2),
        s('small', 'right', 0.75, 4), s('small', 'right', 0.4, 6),
      ],
    },
    {
      name: 'Wave 2',
      latestStart: 18,
      spawns: [
        s('small', 'left', 0.5, 0), s('small', 'right', 0.5, 2),
        s('small', 'left', 0.25, 4), s('small', 'right', 0.75, 6),
        s('small', 'left', 0.75, 8), s('small', 'right', 0.25, 10),
      ],
    },
    {
      name: 'Wave 3',
      latestStart: 38,
      restoreShield: true,
      spawns: [s('large', 'top', 0.3, 0), s('large', 'right', 0.6, 3), s('large', 'left', 0.4, 6)],
    },
    {
      name: 'Wave 4',
      latestStart: 60,
      spawns: [
        s('drone', 'left', 0.5, 0), s('drone', 'right', 0.5, 0),
        s('drone', 'top', 0.3, 5), s('drone', 'top', 0.7, 5),
        s('drone', 'left', 0.3, 10), s('drone', 'right', 0.7, 10),
      ],
    },
    {
      name: 'Wave 5',
      latestStart: 82,
      spawns: [
        s('turret', 'left', 0.5, 0), s('turret', 'right', 0.5, 0),
        s('small', 'top', 0.3, 3), s('small', 'right', 0.2, 5),
        s('small', 'top', 0.7, 8), s('small', 'left', 0.2, 10),
      ],
    },
    {
      name: 'Wave 6',
      latestStart: 108,
      restoreShield: true,
      spawns: [
        s('turret', 'top', 0.5, 0), s('large', 'left', 0.4, 1), s('large', 'right', 0.6, 4),
        s('drone', 'left', 0.7, 6), s('drone', 'right', 0.3, 6),
        s('drone', 'top', 0.2, 11), s('drone', 'top', 0.8, 11),
        s('drone', 'left', 0.2, 16), s('drone', 'right', 0.8, 16),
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
