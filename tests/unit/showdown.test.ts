import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { choose } from '../../src/showdown/bot';
import { guardOf, ShowdownWorld, seeded, type Pick } from '../../src/showdown/world';

const S = CONFIG.showdown;
const DRAGON = 0, GUARD = 1, HERO = 2, SCOUT = 3; // Teal's; Orange's are 4 to 7
const O_SCOUT = 4, O_GUARD = 5, O_DRAGON = 6, O_HERO = 7;

const picks = (a: number, b: number, boxes: [number, number] = [0, 0]): [Pick, Pick] =>
  [{ id: a, box: boxes[0] }, { id: b, box: boxes[1] }];
/** Lines where Teal's piece in box 0 hits or misses, and Orange's too. */
const lines = (teal: boolean, orange: boolean): [number[], number[]] => [[teal ? 0 : 1, 2, 2], [orange ? 0 : 1, 2, 2]];

describe('Showdown', () => {
  it('starts every piece on its card, with defence as its life', () => {
    const w = new ShowdownWorld({ seed: 1 });
    for (const p of w.state.pieces) {
      expect(p.attack).toBe(S.cards[p.kind].attack);
      expect(p.defence).toBe(S.cards[p.kind].defence);
      expect(p.steps).toBe(0);
    }
    expect(Math.max(...Object.values(S.cards).map((c) => c.attack))).toBe(S.cards.dragon.attack);
    expect(Math.max(...Object.values(S.cards).map((c) => c.defence))).toBe(S.cards.guard.defence);
  });

  it('hits when the line from your box ends on their box, and steps you forward', () => {
    const w = new ShowdownWorld({ seed: 1 });
    const round = w.play(picks(DRAGON, O_HERO), lines(true, false));
    expect(round.hits).toEqual([true, false]);
    expect(w.state.pieces[O_HERO]!.defence).toBe(S.cards.hero.defence - S.cards.dragon.attack);
    expect(w.state.pieces[DRAGON]!.steps).toBe(1);
    expect(w.state.pieces[O_HERO]!.steps).toBe(0);
    expect(w.state.pieces[DRAGON]!.defence).toBe(S.cards.dragon.defence);
  });

  it('works out the lines from the boxes the pieces are in', () => {
    const w = new ShowdownWorld({ seed: 1 });
    const round = w.play(picks(HERO, O_DRAGON, [2, 1]), [[0, 0, 1], [0, 0, 0]]);
    expect(round.hits).toEqual([true, false]);
  });

  it('lets both hit at once, so both can be knocked out together', () => {
    const w = new ShowdownWorld({ seed: 1 });
    w.state.pieces[HERO]!.defence = 1;
    w.state.pieces[O_HERO]!.defence = 1;
    const round = w.play(picks(HERO, O_HERO), lines(true, true));
    expect(round.out.sort()).toEqual([HERO, O_HERO]);
    // Neither steps forward, since they are out.
    expect(w.state.pieces[HERO]!.steps).toBe(0);
    expect(w.alive(HERO)).toBe(false);
    expect(w.choices(0)).not.toContain(HERO);
  });

  it('keeps the guard home until the others are out, and rests the scout after a round', () => {
    const w = new ShowdownWorld({ seed: 1 });
    expect(w.choices(0).sort()).toEqual([DRAGON, HERO, SCOUT]);
    w.play(picks(SCOUT, O_HERO), lines(false, false));
    expect(w.choices(0)).not.toContain(SCOUT);
    w.play(picks(HERO, O_HERO), lines(false, false));
    expect(w.choices(0)).toContain(SCOUT);
    for (const id of [DRAGON, HERO, SCOUT]) w.state.pieces[id]!.defence = 0;
    expect(w.choices(0)).toEqual([GUARD]);
  });

  it('makes your next line land after you play the scout', () => {
    const w = new ShowdownWorld({ seed: 1 });
    w.play(picks(SCOUT, O_HERO), lines(false, false));
    expect(w.state.sure).toEqual([true, false]);
    for (let i = 0; i < 20; i++) {
      const p = picks(DRAGON, O_DRAGON, [i % 3, (i * 2 + 1) % 3]);
      expect(w.drawLines(p)[0][p[0].box]).toBe(p[1].box);
    }
    const round = w.play(picks(DRAGON, O_DRAGON, [1, 2]));
    expect(round.hits[0]).toBe(true);
    expect(round.sure).toEqual([true, false]);
    expect(w.state.sure).toEqual([false, false]);
  });

  it(`sends a piece that gets ${S.steps} steps to fight the guard, and beating it wins`, () => {
    const w = new ShowdownWorld({ seed: 1 });
    w.state.pieces[DRAGON]!.steps = S.steps - 1;
    w.play(picks(DRAGON, O_HERO), lines(true, false));
    expect(w.state.duel).toEqual({ side: 0, id: DRAGON });
    expect(w.choices(0)).toEqual([DRAGON]);
    expect(w.choices(1)).toEqual([O_GUARD]);
    w.state.pieces[O_GUARD]!.defence = 1;
    w.play(picks(DRAGON, O_GUARD), lines(true, false));
    expect(w.state.over).toEqual({ winner: 0, why: 'crystal' });
  });

  it('ends the fight at the crystal if the guard knocks the attacker out', () => {
    const w = new ShowdownWorld({ seed: 1 });
    w.state.pieces[SCOUT]!.steps = S.steps;
    w.state.duel = { side: 0, id: SCOUT };
    w.state.pieces[SCOUT]!.defence = 1;
    w.play(picks(SCOUT, O_GUARD), lines(false, true));
    expect(w.state.duel).toBeNull();
    expect(w.state.over).toBeNull();
    expect(w.choices(1)).not.toContain(guardOf(1));
  });

  it('keeps the guard at home when it hits while looking after the crystal', () => {
    const w = new ShowdownWorld({ seed: 1 });
    w.state.pieces[DRAGON]!.steps = S.steps;
    w.state.duel = { side: 0, id: DRAGON };
    const round = w.play(picks(DRAGON, O_GUARD), lines(false, true));
    expect(round.damage[1]).toBe(S.cards.guard.attack);
    expect(round.stepped).toEqual([false, false]);
    expect(w.state.pieces[O_GUARD]!.steps).toBe(0);
  });

  it('gives the game to the other side when a whole team is out', () => {
    const w = new ShowdownWorld({ seed: 1 });
    for (const id of [O_SCOUT, O_DRAGON, O_HERO]) w.state.pieces[id]!.defence = 0;
    w.state.pieces[O_GUARD]!.defence = 1;
    w.play(picks(HERO, O_GUARD), lines(true, false));
    expect(w.state.over).toEqual({ winner: 0, why: 'out' });
  });

  it('has a computer that only picks pieces it can play, and games that end', () => {
    for (let g = 0; g < 40; g++) {
      const w = new ShowdownWorld({ seed: g + 1 });
      const random = seeded(g);
      while (!w.state.over) {
        const a = choose(w, 0, 'hard', random), b = choose(w, 1, g % 2 ? 'easy' : 'normal', random);
        expect(w.canPick(0, a.id) && w.canPick(1, b.id)).toBe(true);
        w.play([a, b]);
        expect(w.state.round).toBeLessThan(200);
      }
    }
  });
});
