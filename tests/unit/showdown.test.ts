import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { applyPlan, draftPick, planTurn } from '../../src/showdown/bot';
import { BENCH, OUT, POWERS, ShowdownWorld, seeded } from '../../src/showdown/world';

const S = CONFIG.showdown;
const DRAGON = 0, GUARD = 1, HERO = 2, SCOUT = 3; // Teal's; Orange's are 4 to 7
const O_SCOUT = 4, O_GUARD = 5, O_HERO = 7;

/** A plain board with the two fighters at the given squares. */
function board(teal: number, orange: number, at: [number, number] = [5, 9]): ShowdownWorld {
  const w = new ShowdownWorld({ seed: 1 });
  w.state.cells.fill('plain');
  w.state.next = [];
  w.start(teal, orange);
  w.state.pieces[teal]!.at = at[0];
  w.state.pieces[orange]!.at = at[1];
  return w;
}

describe('Showdown', () => {
  it('starts fair, with the board the same from both ends', () => {
    const w = new ShowdownWorld({ seed: 3 });
    w.state.cells.forEach((t, cell) => expect(w.state.cells[w.mirror(cell)]).toBe(t));
    for (let i = 0; i < w.state.next.length; i += 2) {
      expect(w.state.next[i + 1]).toEqual({ ...w.state.next[i], cell: w.mirror(w.state.next[i]!.cell) });
    }
    w.start(SCOUT, O_GUARD);
    expect(w.columnOf(w.state.pieces[SCOUT]!.at)).toBe(0);
    expect(w.columnOf(w.state.pieces[O_GUARD]!.at)).toBe(S.columns - 1);
    expect(w.state.cells[w.state.pieces[SCOUT]!.at]).toBe('plain');
  });

  it('works out a hit from attack, defence, being strong against them, and the ground', () => {
    const w = board(DRAGON, O_GUARD, [7, 8]);
    const card = S.cards;
    expect(w.hitOn(DRAGON, O_GUARD).damage).toBe(card.dragon.attack - card.guard.defence + S.strongBonus);
    w.state.cells[7] = 'hill';
    w.state.cells[8] = 'forest';
    const hit = w.hitOn(DRAGON, O_GUARD);
    expect(hit).toMatchObject({ hill: true, forest: true, strong: true });
    expect(hit.damage).toBe(card.dragon.attack + S.hill - card.guard.defence - S.forest + S.strongBonus);
    // At least one, and never more than half a full life.
    const scout = board(SCOUT, O_GUARD, [7, 8]);
    expect(scout.hitOn(SCOUT, O_GUARD).damage).toBe(Math.max(S.minHit, card.scout.attack - card.guard.defence));
    scout.state.pieces[SCOUT]!.attack = 99;
    expect(scout.hitOn(SCOUT, O_GUARD).damage).toBe(Math.ceil(card.guard.life / 2));
  });

  it('gives one move and one action a turn, in either order, and can undo them', () => {
    const w = board(HERO, O_SCOUT, [6, 9]);
    expect(w.actions()).toEqual([]); // too far away
    expect(w.move(8)).toBe(true);
    expect(w.moves()).toEqual([]);
    expect(w.swaps()).toEqual([]);
    expect(w.act({ type: 'attack' })).toBe(true);
    expect(w.actions()).toEqual([]);
    w.undo();
    w.undo();
    expect(w.state.pieces[HERO]!.at).toBe(6);
    // Attack first and then step away.
    w.state.pieces[HERO]!.at = 8;
    expect(w.act({ type: 'attack' })).toBe(true);
    expect(w.move(6)).toBe(true);
  });

  it('swaps a fighter for one on the bench, using the move', () => {
    const w = board(SCOUT, O_GUARD);
    const at = w.state.pieces[SCOUT]!.at;
    expect(w.swap(GUARD)).toBe(true);
    expect(w.state.pieces[GUARD]!.at).toBe(at);
    expect(w.state.pieces[SCOUT]!.at).toBe(BENCH);
    expect(w.state.moved).toBe(true);
    expect(w.swap(DRAGON)).toBe(false);
  });

  it('knocks a piece out, makes its team angrier, and has it choose who comes on', () => {
    const w = board(DRAGON, O_GUARD, [7, 8]);
    w.state.pieces[O_GUARD]!.life = 1;
    w.act({ type: 'attack' });
    expect(w.state.pieces[O_GUARD]!.at).toBe(OUT);
    expect(w.state.rage).toEqual([0, 1]);
    w.endTurn();
    expect(w.choosing).toBe(true);
    w.endTurn(); // not until someone comes on
    expect(w.state.turn).toBe(1);
    expect(w.choose(O_GUARD)).toBe(false);
    expect(w.choose(O_HERO)).toBe(true);
    expect(w.columnOf(w.state.pieces[O_HERO]!.at)).toBe(S.columns - 1);
    expect(w.state.pieces[O_HERO]!.attack + w.state.rage[1] * S.rage).toBe(S.cards.hero.attack + S.rage);
  });

  it('wins by knocking out all four', () => {
    const w = board(DRAGON, O_GUARD, [7, 8]);
    for (const id of [4, 6, 7]) w.state.pieces[id]!.at = OUT;
    w.state.pieces[O_GUARD]!.life = 1;
    w.act({ type: 'attack' });
    expect(w.state.over).toEqual({ winner: 0, why: 'out' });
  });

  it('plays power cards', () => {
    const w = board(DRAGON, O_GUARD, [7, 8]);
    w.give(GUARD, 'heal');
    w.give(HERO, 'tough');
    expect(w.state.pieces[HERO]!.max).toBe(S.cards.hero.life + S.power.tough);
    expect(w.actions().some((a) => a.type === 'power')).toBe(false); // nothing to heal yet
    w.state.pieces[DRAGON]!.life = 3;
    expect(w.act({ type: 'power', holder: GUARD, power: 'heal' })).toBe(true);
    expect(w.state.pieces[DRAGON]!.life).toBe(3 + S.power.heal);
    expect(w.state.pieces[GUARD]!.powers).toEqual([]);

    // A shield takes the whole of the next hit.
    const s = board(DRAGON, O_GUARD, [7, 8]);
    s.state.pieces[O_GUARD]!.shield = true;
    expect(s.hitOn(DRAGON, O_GUARD).damage).toBe(0);
    s.act({ type: 'attack' });
    expect(s.state.pieces[O_GUARD]!).toMatchObject({ life: S.cards.guard.life, shield: false });

    // Pounce jumps next to the other fighter and attacks, using the move as well.
    const p = board(HERO, O_SCOUT, [5, 9]);
    p.give(SCOUT, 'jump');
    const jump = p.actions().find((a) => a.type === 'power' && a.power === 'jump')!;
    expect(p.steps(jump.type === 'power' ? jump.to! : -1, 9)).toBe(1);
    expect(p.act(jump)).toBe(true);
    expect(p.state.pieces[O_SCOUT]!.life).toBeLessThan(S.cards.scout.life);
    expect(p.moves()).toEqual([]);
  });

  it('changes the board at the end of each round, as it said it would', () => {
    const w = new ShowdownWorld({ seed: 5 });
    w.start(GUARD, O_GUARD);
    for (let round = 1; round < S.crumbleRounds[0]!; round++) {
      const next = w.state.next.filter((c) => c.to !== 'lightning');
      w.endTurn();
      w.endTurn();
      for (const { cell, to } of next) expect(w.state.cells[cell]).toBe(to);
    }
    expect(w.state.next.every((c) => c.to === 'gone')).toBe(true);
    w.state.pieces[GUARD]!.at = w.state.next[0]!.cell;
    w.endTurn();
    w.endTurn();
    expect(w.live(w.state.pieces[GUARD]!.at)).toBe(true); // stepped in off the crumbling edge
  });

  it('strikes with lightning where it was shown', () => {
    const w = board(GUARD, O_GUARD);
    w.state.next = [{ cell: 5, to: 'lightning' }];
    w.endTurn();
    w.endTurn();
    expect(w.state.pieces[GUARD]!.life).toBe(S.cards.guard.life - S.lightning);
  });

  it('gives the win to whoever has most life left at the end', () => {
    const w = board(GUARD, O_GUARD);
    w.state.round = S.rounds;
    w.state.pieces[O_GUARD]!.life -= 2;
    w.endTurn();
    w.endTurn();
    expect(w.state.over).toEqual({ winner: 0, why: 'time' });
  });

  it('lets the computer play a whole game against itself', () => {
    const random = seeded(2);
    for (let game = 0; game < 4; game++) {
      const w = new ShowdownWorld({ seed: game + 1 });
      const left = [...POWERS];
      for (const side of [0, 1, 1, 0, 0, 1] as const) {
        const { power, id } = draftPick(left, side);
        left.splice(left.indexOf(power), 1);
        w.give(id, power);
      }
      w.start(game % 4, 4 + ((game + 1) % 4));
      for (let turn = 0; turn < 100 && !w.state.over; turn++) {
        applyPlan(w, planTurn(w, 'normal', random));
        w.endTurn();
      }
      expect(w.state.over).not.toBeNull();
      expect(w.state.round).toBeLessThanOrEqual(S.rounds);
    }
  });
});
