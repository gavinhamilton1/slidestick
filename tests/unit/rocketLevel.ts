import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels';
import type { World } from '../../src/game/world';
import { BEGINNER, camp, play } from './rocketPlayers';

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const ALL = 7; // every power up
const wins = (worlds: readonly World[]) => worlds.filter((w) => w.outcome === 'won');
const mean = (all: readonly number[]) => all.reduce((a, b) => a + b, 0) / all.length;

export function tryLevel(n: number): void {
  const level = LEVELS[n]!;
  describe(level.name, () => {
    it('has waves that can all be completed', () => {
      for (const seed of SEEDS.slice(0, 10)) {
        const { world, count } = play(seed, true, level);
        expect(world.outcome).toBe('won');
        expect(count('wave')).toBe(level.waves.length);
      }
    }, 30_000);

    it('can be won within the five shields', () => {
      const worlds = SEEDS.map((seed) => play(seed, false, level).world), won = wins(worlds);
      console.log(`${level.name}: a good player won ${won.length} of 20, with ${mean(won.map((w) => w.shields)).toFixed(1)} shields left`);
      expect(won.length).toBeGreaterThan(10);
    }, 30_000);

    it('takes a beginner a few goes', () => {
      const won = wins(SEEDS.map((seed) => play(seed, false, level, BEGINNER).world));
      const runs = SEEDS.map((seed) => play(seed, true, level, BEGINNER)), causes: Record<string, number> = {};
      for (const c of runs.flatMap((g) => g.causes)) causes[c] = (causes[c] ?? 0) + 1;
      const hits = runs.map((g) => g.hits).sort((a, b) => a - b);
      console.log(`${level.name}: a beginner won ${won.length} of 20; ${mean(runs.map((g) => g.world.time)).toFixed(0)} s, ${mean(runs.map((g) => g.world.power)).toFixed(1)} power ups, `
        + `${mean(runs.map((g) => g.bossHits)).toFixed(1)} hits from the boss, ${JSON.stringify(causes)}\n   hits in each game: ${hits.join(' ')}`);
      expect(won.length).toBeLessThan(18);
    }, 30_000);

    it("can't be won by staying in one place and hammering the button", () => {
      for (const slides of [false, true]) for (const turns of [false, true]) for (const power of [level.power, ALL]) {
        const worlds = SEEDS.map((seed) => camp(seed, level, turns, { score: 0, power }, slides));
        console.log(`${level.name}: ${slides ? 'sliding about' : 'staying still'}, ${turns ? 'turning to aim' : 'only pointing up'}, with ${power} power ups: won ${wins(worlds).length} of 20, `
          + `lasted ${mean(worlds.map((w) => w.time)).toFixed(0)} s, reached wave ${mean(worlds.map((w) => w.wave + 1)).toFixed(1)}`);
        // Aiming while you move is playing, so that's allowed to win some.
        if (!slides) expect(wins(worlds)).toHaveLength(0);
        else if (!turns && power === level.power) expect(wins(worlds).length).toBeLessThan(4);
      }
    }, 30_000);
  });
}
