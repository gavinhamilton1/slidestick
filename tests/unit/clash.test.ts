import { describe, expect, it } from 'vitest';
import { choose } from '../../src/clash/bot';
import { Charge } from '../../src/clash/charge';
import { ClashWorld } from '../../src/clash/world';
import { CONFIG } from '../../src/config';
import { seeded, type Pick, type Side } from '../../src/showdown/world';

const C = CONFIG.clash, CARDS = CONFIG.showdown.cards;
const DRAGON = 0, GUARD = 1, HERO = 2, SCOUT = 3; // Teal's
const ROVER = 4, BLOCKER = 5, DRONE = 6, RUNNER = 7; // Orange's
const picks = (a: number, b: number): [Pick, Pick] => [{ id: a, box: 0 }, { id: b, box: 0 }];
const aim = (teal: boolean, orange: boolean): [number, number] => [teal ? 0 : 1, orange ? 0 : 1];
const world = (seed = 1) => ClashWorld.seeded(seed);
const out = (w: ClashWorld, ...ids: number[]) => { for (const id of ids) w.state.pieces[id]!.defence = 0; };
/** A world where Teal has just filled its vault. */
const fight = () => {
  const w = world();
  w.state.energy[0] = C.vault - 1;
  w.play(picks(DRAGON, DRONE), aim(true, false));
  return w;
};

describe('Portal Clash charge', () => {
  const hold = (c: Charge, s: number, held: [Pick | null, Pick | null]) => {
    let ready = false;
    for (let t = 0; t < s; t += 0.01) ready = c.hold(0.01, held);
    return ready;
  };
  const one = { id: 0, box: 1 }, two = { id: 6, box: 2 };

  it('fills while both hold, and waits for the slower side', () => {
    const c = new Charge();
    expect(hold(c, C.chargeS * 2, [one, null])).toBe(false);
    expect(c.level).toEqual([1, 0]);
    expect(hold(c, C.chargeS + 0.02, [one, two])).toBe(true);
  });

  it('forgives a flicker, but drains once a piece is let go', () => {
    const c = new Charge();
    hold(c, C.chargeS / 2, [one, null]);
    const before = c.level[0];
    hold(c, C.graceS - 0.02, [null, null]);
    expect(c.level[0]).toBe(before);
    hold(c, C.graceS + C.leakS, [null, null]);
    expect(c.level[0]).toBe(0);
    expect(c.who[0]).toBeNull();
  });

  it('starts again with another piece or in another box', () => {
    for (const next of [{ id: 0, box: 2 }, { id: 2, box: 1 }]) {
      const c = new Charge();
      hold(c, C.chargeS, [one, null]);
      c.hold(0.01, [next, null]);
      expect(c.level[0]).toBeLessThan(0.05);
      expect(c.who[0]).toEqual(next);
    }
  });
});

describe('Portal Clash rules', () => {
  it('takes the attack off their defence and fills the vault on a hit', () => {
    const w = world(), r = w.play(picks(DRAGON, RUNNER), aim(true, false));
    expect(r.hits).toEqual([true, false]);
    expect(r.before).toEqual([CARDS.dragon.defence, CARDS.hero.defence]);
    expect(r.after).toEqual([CARDS.dragon.defence, CARDS.hero.defence - CARDS.dragon.attack]);
    expect(w.state.energy).toEqual([1, 0]);
  });

  it('rests every piece for a round after it plays, unless it is the only one', () => {
    const w = world();
    w.play(picks(DRAGON, DRONE), aim(false, false));
    expect(w.choices(0)).toEqual([HERO, SCOUT]);
    expect(w.whyNot(DRAGON)).toBe('resting');
    expect(() => w.play(picks(DRAGON, ROVER))).toThrow();
    w.play(picks(HERO, ROVER), aim(false, false));
    expect(w.choices(0)).toEqual([DRAGON, SCOUT]);
    out(w, DRAGON, SCOUT);
    expect(w.choices(0)).toEqual([HERO]);
  });

  it('keeps the Guard at home until its team is out', () => {
    const w = world();
    expect(w.whyNot(GUARD)).toBe('home');
    out(w, DRAGON, HERO, SCOUT);
    expect(w.choices(0)).toEqual([GUARD]);
    expect(w.whyNot(HERO)).toBe('out');
  });

  it('gives nothing for a Scout that is knocked out, as it never gets back to its team', () => {
    const w = world(), at: [Pick, Pick] = [{ id: SCOUT, box: 0 }, { id: DRONE, box: 2 }];
    w.state.pieces[SCOUT]!.defence = 4;
    const r = w.play(at, [2, 0]);
    expect(r.hits).toEqual([true, true]); // its own shot still counts
    expect(r.after[0]).toBe(0);
    expect(w.state.sure).toEqual([false, false]);
    // One that is hit and survives still reports back.
    const v = world();
    v.play(at, [2, 0]);
    expect(v.state.pieces[SCOUT]!.defence).toBe(1);
    expect(v.state.sure).toEqual([true, false]);
  });

  it('makes the attack after a Scout or Rover certain to hit, once', () => {
    for (let seed = 1; seed < 30; seed++) {
      const w = world(seed);
      w.play([{ id: SCOUT, box: 0 }, { id: DRONE, box: 2 }], [0, 1]);
      expect(w.state.sure).toEqual([true, false]);
      const r = w.play([{ id: HERO, box: 1 }, { id: RUNNER, box: seed % 3 }]);
      expect(r.hits[0]).toBe(true);
      expect(w.state.sure).toEqual([false, false]);
    }
  });

  it('starts the Guard fight when a vault is full, and the Guard defends every round', () => {
    const w = fight();
    expect(w.state.fight).toBe(0);
    expect(w.choices(1)).toEqual([BLOCKER]);
    expect(w.whyNot(DRONE)).toBe('fight');
    expect(w.choices(0)).toEqual([HERO, SCOUT]); // the dragon is resting
    w.play(picks(HERO, BLOCKER), aim(true, true));
    expect(w.state.energy).toEqual([C.vault, 1]); // only the defending side can still gain energy
    expect(w.choices(1)).toEqual([BLOCKER]);
  });

  it('swaps the sides when the defending side fills its own vault', () => {
    const w = fight();
    w.state.energy[1] = C.vault - 1;
    const r = w.play(picks(HERO, BLOCKER), aim(false, true));
    expect(r.filled).toEqual([C.vault, C.vault]);
    expect(r.starts).toBe(1);
    expect(w.state.fight).toBe(1);
    expect(w.state.energy).toEqual([C.drained, C.vault]); // or one more hit would swap them back
    expect(w.choices(0)).toEqual([GUARD]);
    expect(w.choices(1)).toEqual([ROVER, DRONE, RUNNER]);
  });

  it('never drains a vault that has less in it, or adds to it', () => {
    const w = world();
    w.state.energy = [C.vault - 1, 1];
    w.play(picks(DRAGON, DRONE), aim(true, false));
    expect(w.state.energy).toEqual([C.vault, 1]);
  });

  it('gives the defending side a real chance', () => {
    const random = seeded(4);
    let first = 0;
    for (let i = 0; i < 500; i++) {
      const w = world(i + 1);
      let began: Side | null = null;
      while (!w.state.over) {
        const { starts } = w.play([choose(w, 0, 'easy', random), choose(w, 1, 'easy', random)]);
        began ??= starts;
      }
      if (w.state.over.winner === began) first++;
    }
    expect(first / 500).toBeGreaterThan(0.6);
    expect(first / 500).toBeLessThan(0.85);
  });

  it('carries on with another piece when an attacker goes out', () => {
    const w = fight();
    w.state.pieces[HERO]!.defence = 1;
    w.play(picks(HERO, BLOCKER), aim(false, true));
    expect(w.state.over).toBeNull();
    expect(w.state.fight).toBe(0);
    expect(w.choices(0)).toEqual([DRAGON, SCOUT]);
  });

  it('gives the crystal to the attacker who beats the Guard, even if both go out', () => {
    const w = fight();
    out(w, DRAGON, SCOUT, GUARD);
    w.state.pieces[HERO]!.defence = 1;
    w.state.pieces[BLOCKER]!.defence = 1;
    expect(w.play(picks(HERO, BLOCKER), aim(true, true)).over).toEqual({ winner: 0, why: 'crystal' });
  });

  it('picks either side to attack first when both vaults fill together', () => {
    const first = new Set<Side | null>();
    for (let seed = 1; seed < 30; seed++) {
      const w = world(seed);
      w.state.energy = [C.vault - 1, C.vault - 1];
      first.add(w.play(picks(HERO, RUNNER), aim(true, true)).starts);
    }
    expect(first).toEqual(new Set([0, 1]));
  });

  it('is won by knocking everyone out, and drawn if both sides go together', () => {
    const w = world();
    out(w, DRAGON, HERO, SCOUT, ROVER, DRONE, RUNNER);
    w.state.pieces[BLOCKER]!.defence = w.state.pieces[GUARD]!.defence = 1;
    const both = w.clone();
    expect(w.play(picks(GUARD, BLOCKER), aim(true, false)).over).toEqual({ winner: 0, why: 'out' });
    expect(both.play(picks(GUARD, BLOCKER), aim(true, true)).over).toEqual({ winner: null, why: 'out' });
  });

  it('always finishes, and the harder computer wins more', () => {
    const random = seeded(9), wins = [0, 0];
    for (let i = 0; i < 300; i++) {
      const w = world(i + 1), hard: Side = i % 2 ? 1 : 0;
      for (let n = 0; !w.state.over; n++) {
        expect(n).toBeLessThan(400);
        w.play([choose(w, 0, hard === 0 ? 'hard' : 'easy', random), choose(w, 1, hard === 1 ? 'hard' : 'easy', random)]);
      }
      if (w.state.over.winner !== null) wins[w.state.over.winner === hard ? 0 : 1]!++;
    }
    expect(wins[0]!).toBeGreaterThan(wins[1]! * 1.15);
  });
});
