import { describe, expect, it } from 'vitest';
import { applyPlan, planTurn } from '../../src/bedrock/bot';
import {
  BEACON_AT, BedrockWorld, CELLS, seeded, type BedrockEvent, type Block, type Piece,
} from '../../src/bedrock/world';
import { CONFIG } from '../../src/config';

const B = CONFIG.bedrock;
const at = (column: number, row: number) => row * B.columns + column;
const DRAGON = 0, GUARD = 1, HERO = 2, SCOUT = 3, DRAGON2 = 6, HERO2 = 7;

/** Flat ground with only the pieces asked for. */
function table(pieces: Record<number, Partial<Piece>>, columns: Record<number, Block[]> = {}) {
  const events: BedrockEvent[] = [];
  const world = new BedrockWorld(1, (e) => events.push(e));
  world.state.cells = world.state.cells.map((_, c) => (BEACON_AT.includes(c) ? [] : columns[c] ?? ['earth']));
  world.state.pieces.forEach((p, id) => Object.assign(p, pieces[id] ?? { at: -1, out: 99 }));
  return { world, events, piece: (id: number) => world.state.pieces[id]! };
}

describe('the landscape', () => {
  it('is fair, with the same crystals for both sides, whatever the seed', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { cells, pieces } = new BedrockWorld(seed).state;
      cells.forEach((column, c) => expect(column).toEqual(cells[CELLS - 1 - c]));
      expect(cells.flat().filter((b) => b === 'crystal')).toHaveLength(6);
      expect(Math.max(...cells.map((c) => c.length))).toBeLessThanOrEqual(B.maxHeight);
      expect(new Set(pieces.map((p) => p.at)).size).toBe(8);
    }
    expect(new BedrockWorld(5).state).toEqual(new BedrockWorld(5).state);
    expect(new BedrockWorld(5).state.cells).not.toEqual(new BedrockWorld(6).state.cells);
  });
});

describe('moving', () => {
  it('climbs one block, or two for a Scout, and drops any distance', () => {
    const high: Block[] = ['earth', 'earth', 'earth'], mid: Block[] = ['earth', 'earth'];
    const { world } = table({ [HERO]: { at: at(2, 4) }, [SCOUT]: { at: at(4, 4) } },
      { [at(2, 3)]: high, [at(3, 4)]: mid, [at(3, 2)]: high, [at(5, 2)]: [...high, 'earth'] });
    expect(world.moves(HERO)).not.toContain(at(2, 3));
    expect(world.moves(HERO)).toContain(at(3, 4));
    expect(world.moves(SCOUT)).toContain(at(3, 2));
    expect(world.moves(SCOUT)).not.toContain(at(5, 2));
    const down = table({ [HERO]: { at: at(2, 3) } }, { [at(2, 3)]: high });
    expect(down.world.moves(HERO)).toContain(at(2, 4));
  });

  it('lets a Dragon over pieces and low walls, and not over high ones', () => {
    const { world } = table({ [DRAGON]: { at: at(0, 5) }, [HERO2]: { at: at(1, 5) } },
      { [at(0, 4)]: ['earth', 'earth', 'earth', 'earth'] });
    expect(world.moves(DRAGON)).toEqual(expect.arrayContaining([at(2, 5), at(3, 5)]));
    expect(world.moves(DRAGON)).not.toContain(at(1, 5));
    expect(world.moves(DRAGON)).not.toContain(at(0, 3));
  });

  it('uses one piece a turn, and only a Scout can do something before it moves', () => {
    const { world } = table({ [GUARD]: { at: at(1, 5) }, [SCOUT]: { at: at(4, 5) } });
    expect(world.act(GUARD, { type: 'dig', at: at(1, 4) })).toBe(true);
    expect(world.moves(GUARD)).toEqual([]);
    expect(world.moves(SCOUT)).toEqual([]);
    world.undo();
    expect(world.height(at(1, 4))).toBe(1);
    world.act(SCOUT, { type: 'dig', at: at(4, 4) });
    world.act(SCOUT, { type: 'dig', at: at(3, 4) });
    expect(world.actions(SCOUT)).toEqual([]);
    expect(world.moves(SCOUT).length).toBeGreaterThan(0);
    expect(world.state.piles[0].earth).toBe(B.startEarth + 2);
  });
});

describe('blocks', () => {
  it('takes two hits to break stone, or one from a Guard, who alone can place it', () => {
    const stone = { [at(2, 3)]: ['earth', 'stone'] as Block[] };
    const { world } = table({ [HERO]: { at: at(2, 4) }, [GUARD]: { at: at(3, 4) } }, stone);
    world.act(HERO, { type: 'dig', at: at(2, 3) });
    expect(world.height(at(2, 3))).toBe(2);
    world.endTurn();
    world.endTurn();
    world.act(HERO, { type: 'dig', at: at(2, 3) });
    expect(world.height(at(2, 3))).toBe(1);
    world.endTurn();
    world.endTurn();
    expect(world.actions(HERO).some((a) => a.type === 'build' && a.block === 'stone')).toBe(false);
    expect(world.act(GUARD, { type: 'build', at: at(2, 3), block: 'stone' })).toBe(true);
    world.endTurn();
    world.endTurn();
    world.act(GUARD, { type: 'dig', at: at(2, 3) });
    expect(world.height(at(2, 3))).toBe(1);
  });

  it('cannot build on a piece or a crystal, or too high', () => {
    const { world } = table({ [HERO]: { at: at(2, 4) }, [GUARD]: { at: at(3, 4) } },
      { [at(1, 4)]: ['earth', 'crystal'], [at(2, 3)]: ['earth', 'earth', 'earth', 'earth'] });
    const spots = world.actions(HERO).filter((a) => a.type === 'build').map((a) => a.at);
    for (const c of [at(3, 4), at(1, 4), at(2, 3)]) expect(spots).not.toContain(c);
  });
});

describe('crystals', () => {
  it('are dug, carried home and stacked, and the third one wins', () => {
    const home = BEACON_AT[0];
    const { world, piece } = table({ [HERO]: { at: home + 1 } }, { [home - B.columns + 1]: ['earth', 'crystal'] });
    world.state.beacons[0].crystals = 2;
    world.act(HERO, { type: 'dig', at: home - B.columns + 1 });
    expect(piece(HERO).crystal).toBe(true);
    world.endTurn();
    world.endTurn();
    world.act(HERO, { type: 'stack', at: home });
    expect(world.state.over).toEqual({ winner: 0, why: 'beacon' });
  });

  it('can be stolen from near the same height, but a raised beacon is safe from the ground', () => {
    const away = BEACON_AT[1];
    const { world, piece } = table({ [HERO]: { at: away + B.columns }, [DRAGON]: { at: away + 1 } });
    world.state.beacons[1] = { base: 1, crystals: 2 };
    expect(world.actions(DRAGON).some((a) => a.type === 'steal')).toBe(false);
    expect(world.actions(HERO).some((a) => a.type === 'steal')).toBe(true);
    world.state.beacons[1].base = 2;
    expect(world.actions(HERO).some((a) => a.type === 'steal')).toBe(false);
    world.state.cells[away + B.columns] = ['earth', 'earth'];
    world.act(HERO, { type: 'steal', at: away });
    expect(piece(HERO).crystal).toBe(true);
    expect(world.state.beacons[1].crystals).toBe(1);
  });

  it('are dropped by any hit', () => {
    const { world, piece } = table({ [HERO]: { at: at(2, 4) }, [HERO2]: { at: at(2, 3), crystal: true } });
    world.act(HERO, { type: 'attack', at: at(2, 3), target: HERO2 });
    expect(piece(HERO2).crystal).toBe(false);
    expect(world.state.cells.flat().filter((b) => b === 'crystal')).toHaveLength(1);
  });
});

describe('fighting', () => {
  it('never takes more than half a life, whatever adds up', () => {
    for (const id of [DRAGON, GUARD, HERO, SCOUT]) {
      const { world, piece } = table({ [id]: { at: at(2, 4) }, [HERO2]: { at: at(2, 3) } },
        { [at(2, 4)]: ['earth', 'earth', 'earth', 'earth'], [at(2, 3)]: ['earth', 'earth', 'earth', 'earth'], [at(2, 2)]: [] });
      world.act(id, { type: 'attack', at: at(2, 3), target: HERO2 });
      expect(piece(HERO2).life).toBeGreaterThanOrEqual(B.life / 2);
      expect(piece(HERO2).life).toBeLessThan(B.life);
    }
  });

  it('hits harder from above, and shoves people off towers', () => {
    const flat = table({ [HERO]: { at: at(2, 4) }, [HERO2]: { at: at(2, 3) } });
    expect(flat.world.hitOn(HERO, HERO2)!.damage).toBe(3);
    const up = table({ [HERO]: { at: at(2, 4) }, [HERO2]: { at: at(2, 3) } }, { [at(2, 4)]: ['earth', 'earth'] });
    expect(up.world.hitOn(HERO, HERO2)!.damage).toBe(4);
    const tower: Block[] = ['earth', 'earth', 'earth'];
    const top = table({ [GUARD]: { at: at(2, 4) }, [HERO2]: { at: at(2, 3) } },
      { [at(2, 4)]: tower, [at(2, 3)]: tower, [at(2, 2)]: ['earth'] });
    expect(top.world.hitOn(GUARD, HERO2)).toEqual({ damage: 3, shoveTo: at(2, 2), fall: 2 });
    top.world.act(GUARD, { type: 'attack', at: at(2, 3), target: HERO2 });
    expect(top.piece(HERO2).at).toBe(at(2, 2));
  });

  it('stops fire with a block, and rests the Dragon for a turn', () => {
    const wall = table({ [DRAGON]: { at: at(2, 5) }, [HERO2]: { at: at(2, 3) } }, { [at(2, 4)]: ['earth', 'wood'] });
    expect(wall.world.hitOn(DRAGON, HERO2)).toBeNull();
    wall.world.act(DRAGON, { type: 'burn', at: at(2, 4) });
    expect(wall.world.height(at(2, 4))).toBe(1);
    wall.world.endTurn();
    wall.world.endTurn();
    expect(wall.world.hitOn(DRAGON, HERO2)).toBeNull();
    wall.world.endTurn();
    wall.world.endTurn();
    expect(wall.world.hitOn(DRAGON, HERO2)!.damage).toBe(4);
  });

  it('sends a beaten piece home for three turns, and a Hero beaten twice loses', () => {
    const { world, piece } = table({ [HERO]: { at: at(2, 4) }, [HERO2]: { at: at(2, 3), life: 2 } });
    world.act(HERO, { type: 'attack', at: at(2, 3), target: HERO2 });
    expect(piece(HERO2)).toMatchObject({ at: -1, life: 0 });
    for (let missed = 0; missed < 3; missed++) {
      world.endTurn();
      expect(piece(HERO2).at).toBe(-1);
      world.endTurn();
    }
    world.endTurn();
    expect(piece(HERO2).life).toBe(B.backLife);
    world.endTurn();
    Object.assign(piece(HERO2), { at: at(2, 3), life: 1 });
    world.act(HERO, { type: 'attack', at: at(2, 3), target: HERO2 });
    expect(world.state.over).toEqual({ winner: 0, why: 'hero' });
  });

  it('warns about exactly the most that can happen next turn', () => {
    let checked = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const world = new BedrockWorld(seed), random = seeded(seed);
      for (let i = 0; i < 12 && !world.state.over; i++) {
        applyPlan(world, planTurn(world, 'easy', random));
        world.endTurn();
      }
      if (world.state.over) continue;
      const were = world.state.pieces.map((p) => p.at);
      const side = world.state.turn, said = world.threats(side);
      world.endTurn();
      if (world.state.over) continue;
      const worst = said.map(() => 0);
      world.state.pieces.forEach((_, id) => {
        for (const to of [null, ...world.moves(id)]) {
          const look = world.clone();
          if (to !== null) look.move(id, to);
          for (const a of look.actions(id)) {
            if (a.type === 'attack') worst[a.target] = Math.max(worst[a.target]!, look.hitOn(id, a.target)!.damage);
          }
        }
      });
      // An enemy that has only just come back wasn't there to be warned about.
      if (world.state.pieces.some((p, id) => p.side !== side && p.at >= 0 && were[id]! < 0)) continue;
      expect(said).toEqual(worst);
      checked++;
    }
    expect(checked).toBeGreaterThan(12);
  });
});

describe('whole games', () => {
  const play = (seed: number, goals: [number, number], a: 'easy' | 'normal', b: 'easy' | 'normal') => {
    const world = new BedrockWorld(seed, undefined, goals), random = seeded(seed);
    while (!world.state.over) {
      applyPlan(world, planTurn(world, world.state.turn === 0 ? a : b, random));
      // Crystals never appear or vanish.
      const { cells, pieces, beacons } = world.state;
      expect(cells.flat().filter((c) => c === 'crystal').length + pieces.filter((p) => p.crystal).length
        + beacons[0].crystals + beacons[1].crystals).toBe(6);
      world.endTurn();
    }
    return world.state;
  };

  it('always end by nightfall, and the better player usually wins', () => {
    let better = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const { over, turnNumber } = play(seed, [3, 3], seed % 2 ? 'normal' : 'easy', seed % 2 ? 'easy' : 'normal');
      expect(turnNumber).toBeLessThanOrEqual(B.days * 2 + 1);
      if (over!.winner === (seed % 2 ? 0 : 1)) better++;
    }
    expect(better).toBeGreaterThanOrEqual(17);
  }, 30_000);

  it('are won at night by whoever is closest to filling their beacon', () => {
    const world = new BedrockWorld(1, undefined, [3, 4]);
    world.state.beacons = [{ base: 1, crystals: 1 }, { base: 1, crystals: 2 }];
    world.state.pieces[DRAGON2]!.life = 2;
    world.state.turnNumber = B.days * 2;
    world.endTurn();
    expect(world.state.over).toEqual({ winner: 0, why: 'night' }); // level, so the most hearts
  });
});
