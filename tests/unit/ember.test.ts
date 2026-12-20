import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { planTurn } from '../../src/ember/bot';
import { EmberWorld, ROSTER, type EmberEvent, type Kind, type Side } from '../../src/ember/world';
import { seeded } from './helpers';

const E = CONFIG.ember;
const W = 227, H = 150;
const id = (kind: Kind, side: Side) => ROSTER.findIndex((p) => p.kind === kind && p.side === side);

/** A board with only the pieces named, and everyone else knocked out for good. */
function board(places: [Kind, Side, number, number][]) {
  const events: EmberEvent[] = [];
  const w = new EmberWorld(W, H, (e) => events.push(e));
  w.state.movesLeft = 2;
  for (const p of w.state.pieces) p.out = 99;
  for (const [kind, side, x, y] of places) Object.assign(w.state.pieces[id(kind, side)]!, { x, y, out: 0 });
  const go = (kind: Kind, side: Side, x: number, y: number) => {
    if (!w.begin(id(kind, side))) return false;
    w.drag(x, y);
    return w.finish();
  };
  const at = (kind: Kind, side: Side) => w.state.pieces[id(kind, side)]!;
  return { w, go, at, events };
}
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('moving', () => {
  it('starts with everyone in their castle, and the same board from either end', () => {
    const { pieces } = new EmberWorld(W, H).state;
    for (const p of pieces) {
      const twin = pieces.find((q) => q.kind === p.kind && q.side !== p.side)!;
      expect([twin.x, twin.y]).toEqual([expect.closeTo(W - p.x), expect.closeTo(H - p.y)]);
      for (const q of pieces) if (p !== q) expect(gap(p, q)).toBeGreaterThan(E.body);
    }
  });

  it('goes no further than its reach, and only once a turn', () => {
    const { w, go, at } = board([['scout', 0, 40, 120], ['hero', 0, 20, 40]]);
    expect(go('scout', 0, 220, 120)).toBe(true);
    expect(at('scout', 0).x).toBeCloseTo(40 + E.reach.scout, 0);
    expect(go('scout', 0, 40, 120)).toBe(false);
    expect(go('hero', 0, 40, 40)).toBe(true);
    expect(w.state.movesLeft).toBe(0);
  });

  it('does not count a nudge as a move', () => {
    const { w, go, at } = board([['scout', 0, 40, 120]]);
    expect(go('scout', 0, 44, 120)).toBe(false);
    expect(at('scout', 0).x).toBe(40);
    expect(w.state.movesLeft).toBe(2);
  });

  it('slides round a piece in the way, and never on top of it', () => {
    const { go, at } = board([['scout', 0, 40, 34], ['hero', 0, 75, 30]]);
    go('scout', 0, 120, 34);
    expect(at('scout', 0).x).toBeGreaterThan(105);
    const stuck = board([['scout', 0, 40, 40], ['hero', 0, 90, 40]]);
    stuck.go('scout', 0, 90, 40);
    expect(gap(stuck.at('scout', 0), stuck.at('hero', 0))).toBeGreaterThanOrEqual(E.body - 0.1);
  });

  it('is stopped by an enemy guard, unless it flies', () => {
    const wall: [Kind, Side, number, number][] = [['guard', 1, 90, 40]];
    const scout = board([['scout', 0, 40, 40], ...wall]);
    scout.go('scout', 0, 120, 40);
    expect(gap(scout.at('scout', 0), scout.at('guard', 1))).toBeGreaterThanOrEqual(E.guardZone - 0.1);
    const dragon = board([['dragon', 0, 55, 40], ...wall]);
    dragon.go('dragon', 0, 130, 40);
    expect(dragon.at('dragon', 0).x).toBeCloseTo(130, 0);
  });

  it('a dragon leaves fire that blocks the other side for one turn', () => {
    const { w, go, at } = board([['dragon', 0, 60, 60], ['scout', 1, 95, 110]]);
    go('dragon', 0, 130, 60);
    w.endTurn();
    expect(w.state.fires).toHaveLength(1);
    go('scout', 1, 95, 30);
    expect(at('scout', 1).y).toBeGreaterThan(60 + E.fireWidth - 1);
    w.endTurn();
    expect(w.state.fires).toHaveLength(0);
  });
});

describe('fighting', () => {
  it('one against one is a stand-off, and a second piece wins it', () => {
    const { w, go, at, events } = board([['scout', 0, 60, 40], ['guard', 0, 50, 90], ['hero', 1, 110, 60]]);
    go('scout', 0, 110, 25);
    expect(events).toContain('standoff');
    expect(at('hero', 1).out).toBe(0);
    go('guard', 0, 105, 95);
    expect(at('hero', 1).out).toBe(E.outTurns);
    // It misses one of its own turns, and comes back in its castle on the next.
    w.endTurn();
    expect(at('hero', 1).out).toBe(1);
    w.endTurn();
    w.endTurn();
    expect(at('hero', 1).out).toBe(0);
    expect(w.isHome(at('hero', 1).x, 1)).toBe(true);
  });

  it('an attacker with too little help is the one knocked out', () => {
    const { go, at } = board([['scout', 0, 60, 60], ['hero', 1, 130, 60], ['guard', 1, 130, 100]]);
    go('scout', 0, 130, 25);
    expect(at('scout', 0).out).toBe(E.outTurns);
  });
});

describe('the ember', () => {
  it('only the hero can take it, and it slows them down', () => {
    const { w, go, at } = board([['scout', 0, 60, 75], ['hero', 0, 70, 75]]);
    w.state.pieces[id('hero', 0)]!.y = 110;
    go('scout', 0, 113, 75);
    expect(w.state.ember.carrier).toBeNull();
    expect(gap(at('scout', 0), w.state.ember)).toBeGreaterThanOrEqual(E.emberHeat - 0.1);
    w.state.pieces[id('scout', 0)]!.out = 99;
    go('hero', 0, W / 2, H / 2);
    expect(w.state.ember.carrier).toBe(id('hero', 0));
    expect(w.reachOf(id('hero', 0))).toBe(E.carryReach);
  });

  it('wins when it is carried home', () => {
    const { w, go, events } = board([['hero', 0, 60, 75]]);
    w.state.ember.carrier = id('hero', 0);
    go('hero', 0, 20, 75);
    expect(w.state.winner).toBe(0);
    expect(events).toContain('won');
    expect(w.canMove(id('hero', 0))).toBe(false);
  });

  it('is dropped where its hero is knocked out', () => {
    const { w, go } = board([['hero', 1, 110, 60], ['scout', 0, 60, 30], ['guard', 0, 75, 95]]);
    w.state.ember.carrier = id('hero', 1);
    go('scout', 0, 110, 25);
    go('guard', 0, 105, 98);
    expect(w.state.ember).toMatchObject({ x: 110, y: 60, carrier: null, fuse: E.fuseTurns });
  });

  it('flares if it is left too long, and knocks out everyone close by', () => {
    const { w, at, events } = board([['hero', 0, 90, 75], ['hero', 1, 140, 75], ['scout', 0, 30, 30]]);
    for (let i = 0; i < E.fuseTurns; i++) w.endTurn();
    expect(events).toContain('flare');
    expect(at('hero', 0).out).toBeGreaterThan(0);
    expect(at('hero', 1).out).toBeGreaterThan(0);
    expect(at('scout', 0).out).toBe(0);
    expect(w.state.ember.fuse).toBe(E.fuseTurns);
  });
});

it('undo puts back everything this turn, and nothing from the turn before', () => {
  const { w, go, at } = board([['dragon', 0, 60, 60], ['scout', 0, 45, 115], ['hero', 1, 110, 80]]);
  const before = structuredClone(w.state);
  go('dragon', 0, 125, 45);
  go('scout', 0, 95, 115);
  expect(at('hero', 1).out).toBe(E.outTurns);
  w.undo();
  expect(at('hero', 1).out).toBe(0);
  w.undo();
  expect(w.state).toEqual(before);
  go('scout', 0, 95, 115);
  w.endTurn();
  expect(w.canUndo).toBe(false);
});

it('keeps its place on the board when the window changes', () => {
  const w = new EmberWorld(W, H);
  w.resize(W * 2, H);
  expect(w.state.ember).toMatchObject({ x: W, y: H / 2 });
  expect(w.unit).toBe(2);
});

it('the computer plays by the rules, and finishes a game', () => {
  const random = seeded(4);
  const w = new EmberWorld(W, H);
  while (w.state.winner === null && w.state.turnNumber < 80) {
    const plan = planTurn(w, () => random() * 6);
    expect(plan.length).toBeLessThanOrEqual(w.state.movesLeft);
    expect(new Set(plan.map((m) => m.id)).size).toBe(plan.length);
    for (const m of plan) {
      expect(w.begin(m.id)).toBe(true);
      w.drag(m.to.x, m.to.y);
      expect(w.finish()).toBe(true);
    }
    const on = w.state.pieces.filter((p) => p.out === 0);
    for (const p of on) for (const q of on) if (p !== q) expect(gap(p, q)).toBeGreaterThan(E.body - 0.2);
    w.endTurn();
  }
  expect(w.state.winner).not.toBeNull();
}, 30_000);
