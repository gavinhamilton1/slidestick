import { describe, expect, it } from 'vitest';
import { choose } from '../../src/clash/bot';
import { Charge } from '../../src/clash/charge';
import { ClashWorld, CRYSTAL } from '../../src/clash/world';
import { CONFIG } from '../../src/config';
import type { Level } from '../../src/clash/bot';
import { baseName, JOB_NAMES, ROSTER, seeded, type Pick, type Side } from '../../src/clash/pieces';
import { boardSet } from '../../src/piece';

const C = CONFIG.clash, CARDS = CONFIG.clash.cards;
const DRAGON = 0, KNIGHT = 1, SCOUT = 2, GUARD = 3; // the A squad
const DRONE = 4, RUNNER = 5, ROVER = 6, BLOCKER = 7; // the B squad
const picks = (a: number, b: number): [Pick, Pick] => [{ id: a, box: 0 }, { id: b, box: 0 }];
const aim = (teal: boolean, orange: boolean): [number, number] => [teal ? 0 : 1, orange ? 0 : 1];
const world = (seed = 1) => ClashWorld.seeded(seed);
const out = (w: ClashWorld, ...ids: number[]) => { for (const id of ids) w.state.pieces[id]!.defence = 0; };
/** What two computers play. If they both want the crystal, one of them got there first. */
function both(w: ClashWorld, a: Level, b: Level, random: () => number): [Pick, Pick] {
  const p: [Pick, Pick] = [choose(w, 0, a, random), choose(w, 1, b, random)];
  if (p[0].box === CRYSTAL && p[1].box === CRYSTAL) { const late: Side = random() < 0.5 ? 0 : 1; p[late] = { ...p[late], box: w.boxes(late)[0]! }; }
  return p;
}

it('has the same four jobs in each squad, in the order of the printed bases', () => {
  expect(boardSet.map((b) => b.id)).toEqual(ROSTER.map((_, id) => `base${baseName(id)}`));
  expect(ROSTER.map(({ kind, side }, id) => `${side} ${baseName(id)} ${JOB_NAMES[kind]}`)).toEqual([
    '0 A1 Flyer', '0 A2 Attacker', '0 A3 Scout', '0 A4 Defender', '1 B1 Flyer', '1 B2 Attacker', '1 B3 Scout', '1 B4 Defender']);
});

describe('Portal Clash charge', () => {
  const hold = (c: Charge, s: number, held: [Pick | null, Pick | null]) => {
    let ready = false;
    for (let t = 0; t < s; t += 0.01) ready = c.hold(0.01, held);
    return ready;
  };
  const one = { id: 0, box: 1 }, two = { id: DRONE, box: 2 };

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
    expect(r.before).toEqual([CARDS.dragon.defence, CARDS.knight.defence]);
    expect(r.after).toEqual([CARDS.dragon.defence, CARDS.knight.defence - CARDS.dragon.attack]);
    expect(w.state.energy).toEqual([1, 0]);
  });

  it('rests a piece for a round after it plays, and the Dragon and Drone for two', () => {
    const w = world();
    w.play(picks(DRAGON, DRONE), aim(false, false));
    expect(w.choices(0)).toEqual([KNIGHT, SCOUT, GUARD]);
    expect(w.choices(1)).toEqual([RUNNER, ROVER, BLOCKER]);
    expect(w.whyNot(DRAGON)).toBe('resting');
    expect(w.state.rest[DRAGON]).toBe(2);
    expect(() => w.play(picks(DRAGON, ROVER))).toThrow();
    w.play(picks(KNIGHT, ROVER), aim(false, false));
    expect(w.choices(0)).toEqual([SCOUT, GUARD]); // the Dragon has one more to go
    expect(w.choices(1)).toEqual([RUNNER, BLOCKER]);
    w.play(picks(SCOUT, RUNNER), aim(false, false));
    expect(w.choices(0)).toEqual([DRAGON, KNIGHT, GUARD]);
    expect(w.choices(1)).toEqual([DRONE, ROVER, BLOCKER]);
  });

  it('never leaves a side with nothing to play', () => {
    const w = world();
    out(w, GUARD, SCOUT, KNIGHT);
    w.play(picks(DRAGON, ROVER), aim(false, false));
    expect(w.choices(0)).toEqual([DRAGON]); // the only one left
    const v = world();
    out(v, GUARD, SCOUT);
    v.play(picks(DRAGON, ROVER), aim(false, false));
    expect(v.choices(0)).toEqual([KNIGHT]);
    v.play(picks(KNIGHT, RUNNER), aim(false, false));
    expect(v.choices(0)).toEqual([DRAGON, KNIGHT]); // both have a round to go
    expect(v.whyNot(SCOUT)).toBe('out');
  });

  it('gives nothing for a Scout that is knocked out, as it never gets back to its team', () => {
    const w = world(), at: [Pick, Pick] = [{ id: SCOUT, box: 0 }, { id: DRONE, box: 2 }];
    w.state.pieces[SCOUT]!.defence = 4;
    const r = w.play(at, [2, 0]);
    expect(r.hits).toEqual([true, true]); // its own shot still counts
    expect(r.after[0]).toBe(0);
    expect(w.state.blocked).toEqual([null, null]);
    // One that is hit and survives still reports back.
    const v = world();
    v.play(at, [2, 0]);
    expect(v.state.pieces[SCOUT]!.defence).toBe(1);
    expect(v.state.blocked[0]).toBeNull();
    expect(v.state.blocked[1]).not.toBeNull();
  });

  it('blocks one of the other side\'s boxes for the round after a Scout or Rover, once', () => {
    const seen = new Set<number>();
    let hits = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const w = world(seed);
      expect(w.play([{ id: SCOUT, box: 0 }, { id: DRONE, box: 2 }], [0, 1]).blocked).toEqual([null, null]);
      const box = w.state.blocked[1]!; // everyone can see it before they choose
      seen.add(box);
      expect(w.state.blocked[0]).toBeNull();
      expect(w.boxes(1)).toHaveLength(2);
      expect(w.boxes(1)).not.toContain(box);
      expect(() => w.play([{ id: KNIGHT, box: 1 }, { id: RUNNER, box }])).toThrow();
      const r = w.play([{ id: KNIGHT, box: 1 }, { id: RUNNER, box: w.boxes(1)[seed % 2]! }]);
      expect(r.blocked).toEqual([null, box]);
      expect(r.to[0]).not.toBe(box); // and nothing is fired at it
      expect(w.state.blocked).toEqual([null, null]);
      if (r.hits[0]) hits++;
    }
    expect(seen.size).toBe(3);
    expect(hits / 600).toBeGreaterThan(0.44); // 1 in 2
    expect(hits / 600).toBeLessThan(0.56);
  });

  it('has no order of playing the pieces that always wins', () => {
    const random = seeded(3);
    const any = (c: number[]) => c[Math.floor(random() * c.length)]!;
    for (const order of [[SCOUT, DRAGON, KNIGHT, GUARD], [SCOUT, KNIGHT, DRAGON, GUARD], [DRAGON, SCOUT, KNIGHT, GUARD]]) {
      let won = 0;
      for (let i = 0; i < 1500; i++) {
        const w = world(i + 1);
        while (!w.state.over) w.play([{ id: order.find((id) => w.canPick(0, id))!, box: any(w.boxes(0)) }, { id: any(w.choices(1)), box: any(w.boxes(1)) }]);
        if (w.state.over.winner === 0) won++;
      }
      expect(won / 1500).toBeLessThan(0.61); // it was about 0.69 when the Scout's shot was certain
    }
  });

  it('fires at every box from the crystal with half the power, once each for the Dragon and the Knight', () => {
    const w = world(), on = (id: number, them: number): [Pick, Pick] => [{ id, box: CRYSTAL }, { id: them, box: 2 }];
    expect(w.state.pieces.map((_, id) => w.hasCrystal(id))).toEqual([true, true, false, false, true, true, false, false]);
    for (const id of [GUARD, SCOUT]) expect(() => w.play(on(id, RUNNER))).toThrow();
    expect(() => w.play([{ id: DRAGON, box: CRYSTAL }, { id: DRONE, box: CRYSTAL }])).toThrow(); // there's only room for one
    w.state.marks[0] = 0;
    const r = w.play(on(DRAGON, RUNNER), [0, 1]); // wherever it was aimed
    expect(r.hits).toEqual([true, false]);
    expect(r.to).toEqual([2, 1]);
    expect(r.after).toEqual([CARDS.dragon.defence, CARDS.knight.defence - 2]);
    expect(w.state.energy).toEqual([1, 0]);
    expect(w.hasCrystal(DRAGON)).toBe(false);
    expect(w.hasCrystal(DRONE)).toBe(true);
    expect(w.power(KNIGHT, CRYSTAL)).toBe(2); // half of 3, rounded up
    const mark = w.state.marks[0], hit = w.play(on(KNIGHT, DRONE), [0, mark]);
    expect([hit.marks, hit.hits]).toEqual([[mark, null], [true, true]]);
    expect(w.state.pieces[KNIGHT]!.defence).toBe(CARDS.knight.defence - 2); // and it can be hit there, for half of the Drone's 4
    w.play(picks(SCOUT, ROVER), aim(false, false));
    expect(() => w.play(on(DRAGON, BLOCKER))).toThrow();
  });

  it('has a 1 in 3 chance of being hit on the crystal, even with a box blocked', () => {
    for (const blocked of [null, 1]) {
      let hits = 0;
      for (let seed = 1; seed <= 3000; seed++) {
        const w = world(seed);
        w.state.blocked[0] = blocked;
        const mark = w.state.marks[0] = blocked === null ? seed % 3 : (seed % 2) * 2;
        const { to, hits: [, hit] } = w.play([{ id: DRAGON, box: CRYSTAL }, { id: RUNNER, box: 0 }]);
        // Everyone can see the marker, so a shot there has to be a hit and anywhere else a miss.
        expect(hit).toBe(to[1] === mark);
        expect(to[1]).not.toBe(blocked);
        if (hit) hits++;
      }
      expect(hits / 3000).toBeGreaterThan(0.3);
      expect(hits / 3000).toBeLessThan(0.37);
    }
  });

  it('never marks a box that is blocked, and marks them all about as often', () => {
    const seen = [0, 0, 0];
    for (let seed = 1; seed <= 900; seed++) {
      const w = world(seed);
      w.play(picks(SCOUT, RUNNER), aim(false, false));
      expect(w.state.marks[1]).not.toBe(w.state.blocked[1]);
      seen[w.state.marks[1]]!++;
    }
    for (const n of seen) expect(n / 900).toBeGreaterThan(0.28);
  });

  it('takes half the damage on the crystal, rounded up, and still gives away an energy', () => {
    for (const [them, takes] of [[DRONE, 2], [RUNNER, 2], [ROVER, 1], [BLOCKER, 1]] as const) {
      const w = world(), r = w.play([{ id: DRAGON, box: CRYSTAL }, { id: them, box: 0 }], [0, w.state.marks[0]]);
      expect(r.before[0] - r.after[0]).toBe(takes);
      expect(r.gained[1]).toBe(true);
    }
  });

  it('gives no big advantage to whoever rushes to use the crystal', () => {
    const random = seeded(6), any = (c: number[]) => c[Math.floor(random() * c.length)]!;
    let won = 0;
    const games = 3000;
    for (let i = 0; i < games; i++) {
      const w = world(i + 1);
      while (!w.state.over) {
        const can = w.choices(0), first = can.find((id) => w.hasCrystal(id));
        const me: Pick = first === undefined ? { id: any(can), box: any(w.boxes(0)) } : { id: first, box: CRYSTAL };
        const id = any(w.choices(1)), box = w.hasCrystal(id) && me.box !== CRYSTAL && random() < 0.5 ? CRYSTAL : any(w.boxes(1));
        w.play([me, { id, box }]);
      }
      if (w.state.over.winner === 0) won++;
    }
    expect(won / games).toBeLessThan(0.58);
  });

  it('gives the crystal to the first full vault, even if the last piece goes out', () => {
    const w = world();
    w.state.energy = [C.vault - 1, 2];
    out(w, DRAGON, SCOUT, GUARD);
    w.state.pieces[KNIGHT]!.defence = 1;
    const r = w.play(picks(KNIGHT, BLOCKER), aim(true, true));
    expect(r.filled).toEqual([C.vault, 3]);
    expect(r.over).toEqual({ winner: 0, why: 'crystal' });
    expect(w.choices(1)).toEqual([]);
  });

  it('plays on when both vaults fill together, until one side hits on its own', () => {
    const w = world();
    w.state.energy = [C.vault - 1, C.vault - 1];
    const r = w.play(picks(KNIGHT, RUNNER), aim(true, true));
    expect(r.tied).toBe(true);
    expect(r.over).toBeNull();
    for (const both of [true, false]) {
      const next = w.play(both ? picks(GUARD, BLOCKER) : picks(KNIGHT, RUNNER), aim(both, both));
      expect(next.over).toBeNull();
      expect(next.tied).toBe(false); // that was news once
      expect(next.gained).toEqual([false, false]);
    }
    expect(w.state.energy).toEqual([C.vault, C.vault]);
    expect(w.play(picks(GUARD, BLOCKER), aim(false, true)).over).toEqual({ winner: 1, why: 'crystal' });
  });

  it('is won by knocking everyone out, and drawn if both sides go together', () => {
    const w = world();
    out(w, DRAGON, KNIGHT, SCOUT, ROVER, DRONE, RUNNER);
    w.state.pieces[BLOCKER]!.defence = w.state.pieces[GUARD]!.defence = 1;
    const both = w.clone();
    expect(w.play(picks(GUARD, BLOCKER), aim(true, false)).over).toEqual({ winner: 0, why: 'out' });
    expect(both.play(picks(GUARD, BLOCKER), aim(true, true)).over).toEqual({ winner: null, why: 'out' });
  });

  it('always finishes, and the harder computer wins more', () => {
    const random = seeded(9), wins = [0, 0], games = 6000; // it is mostly luck, so it takes a lot of games to see
    for (let i = 0; i < games; i++) {
      const w = world(i + 1), hard: Side = i % 2 ? 1 : 0;
      for (let n = 0; !w.state.over; n++) {
        if (n > 400) throw new Error('It never finished');
        w.play(both(w, hard === 0 ? 'hard' : 'easy', hard === 1 ? 'hard' : 'easy', random));
      }
      if (w.state.over.winner !== null) wins[w.state.over.winner === hard ? 0 : 1]!++;
    }
    expect(wins[0]! / games).toBeGreaterThan(0.55);
  }, 30_000); // GitHub's machines are a lot slower

  it('is nearly always won with the crystal, with most of the winners still in', () => {
    const random = seeded(4), games = 3000;
    let out = 0, winners = 0, losers = 0;
    for (let i = 0; i < games; i++) {
      const w = world(i + 1);
      while (!w.state.over) w.play(both(w, 'easy', 'easy', random));
      const { winner, why } = w.state.over;
      if (why === 'out') out++;
      w.state.pieces.forEach((p, id) => { if (w.alive(id)) { if (p.side === winner) winners++; else losers++; } });
    }
    expect(out / games).toBeLessThan(0.01);
    expect(winners / games).toBeGreaterThan(3); // of 4
    expect(losers / games).toBeGreaterThan(2);
  }, 30_000);
});
