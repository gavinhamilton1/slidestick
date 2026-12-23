import { describe, expect, it } from 'vitest';
import { AutoPlayer } from '../../src/deck/auto';
import { LEVELS, makeChart } from '../../src/deck/chart';
import { Mixer } from '../../src/deck/mixer';
import { beatS, SETS, SONGS, totalBars } from '../../src/deck/songs';
import { musicStart } from '../../src/deck/sound';
import { DeckWorld, type Values } from '../../src/deck/world';

const cases = SETS.flatMap((set) => LEVELS.map((level) => ({ set, level, name: `${set.name}, ${level}` })));
const still: Values = { platter: 0, gain: 0, filter: 0, cross: 0.5, volume: 0.5 };
const NONE = { platter: false, gain: false, filter: false, cross: false, volume: false };

describe('the music', () => {
  it('has a strength for every 16th, and both tracks of a set go at the same speed', () => {
    for (const s of Object.values(SONGS)) expect([s.low.length, s.high.length]).toEqual([s.bars * 16, s.bars * 16]);
    for (const { songs: [a, b] } of SETS) expect(SONGS[a].bpm).toBe(SONGS[b].bpm);
  });
  it('finds where it starts, however much silence the browser added', () => {
    for (const extra of [0, 1024, 2112]) {
      const data = new Float32Array(44100);
      data[4410 + extra] = 0.8;
      data[11025 + extra] = 0.9; // the music itself
      expect(musicStart(data, 44100)).toBeCloseTo(0.25 + extra / 44100, 4);
    }
  });
  it('lasts between two and three minutes', () => {
    for (const s of SETS) {
      const seconds = totalBars(s) * 4 * beatS(s);
      expect(seconds).toBeGreaterThan(120); expect(seconds).toBeLessThan(180);
    }
  });
});

describe.each(cases)('the notes for $name', ({ set, level }) => {
  const notes = makeChart(set, level), beat = beatS(set);
  it('never need more than two hands, or one hand in two places', () => {
    const moves = notes.filter((n) => n.kind !== 'tap');
    moves.forEach((m, i) => {
      const next = moves[i + 1];
      if (next) expect(next.at - m.at - m.length).toBeGreaterThanOrEqual(1);
      const during = notes.filter((n) => n.kind === 'tap' && n.at >= m.at && n.at < m.at + m.length + 0.5);
      expect(during.length).toBeLessThanOrEqual(m.kind === 'scratch' && level === 'hard' ? 2 : 0);
    });
    const taps = notes.filter((n) => n.kind === 'tap').map((n) => n.at);
    expect(new Set(taps).size).toBe(taps.length);
  });
  it('leave enough time between hits', () => {
    const taps = notes.filter((n) => n.kind === 'tap');
    const gap = Math.min(...taps.slice(1).map((n, i) => (n.at - taps[i]!.at) * beat));
    expect(gap).toBeGreaterThan({ easy: 0.45, medium: 0.2, hard: 0.1 }[level]);
    for (const pad of ['pad1', 'pad2']) {
      const one = taps.filter((n) => n.control === pad);
      expect(one.length).toBeGreaterThan(20);
      expect(Math.min(...one.slice(1).map((n, i) => (n.at - one[i]!.at) * beat))).toBeGreaterThan(0.2);
    }
  });
  it('send each slider back the other way, so it never runs out of room', () => {
    for (const control of ['cross', 'volume']) {
      const dirs = notes.filter((n) => n.control === control).map((n) => n.dir);
      if (control === 'volume') dirs.forEach((d, i) => expect(d).toBe(i % 2 ? 1 : -1));
      else dirs.slice(1).forEach((d, i) => expect(d).not.toBe(dirs[i]));
    }
  });
  it('can all be played perfectly', () => {
    const world = new DeckWorld(notes, level, beat), auto = new AutoPlayer();
    for (let t = -1; t < totalBars(set) * 4 * beat; t += 1 / 60) {
      auto.update(1 / 60, t, world, (p) => world.pad(p, t));
      world.update(t, auto.values, auto.held);
    }
    expect(world.over).toBe(true);
    expect(world.counts).toEqual({ perfect: notes.length, good: 0, miss: 0 });
    expect([world.accuracy, world.stars, world.bestCombo]).toEqual([1, 5, notes.length]);
  });
  it('score nothing for doing nothing', () => {
    const world = new DeckWorld(notes, level, beat);
    for (let t = -1; t < totalBars(set) * 4 * beat; t += 1 / 30) world.update(t, { ...still, cross: 0, volume: 1 }, NONE);
    expect([world.score, world.stars, world.counts.miss]).toEqual([0, 0, notes.length]);
  });
});

describe('what each level asks for', () => {
  it('adds the sliders on medium and the knobs on hard', () => {
    const used = (i: number) => new Set(makeChart(SETS[0]!, LEVELS[i]!).map((n) => n.control));
    expect([...used(0)].sort()).toEqual(['pad1', 'pad2', 'platter']);
    expect([...used(1)].sort()).toEqual(['cross', 'pad1', 'pad2', 'platter', 'volume']);
    expect(used(2).size).toBe(7);
  });
  it('gets busier', () => {
    const [a, b, c] = LEVELS.map((l) => makeChart(SETS[0]!, l).length) as [number, number, number];
    expect(b).toBeGreaterThan(a); expect(c).toBeGreaterThan(b);
  });
});

describe('scoring', () => {
  const tap = { kind: 'tap', control: 'pad1', length: 0, dir: 0 } as const;
  it('goes by how close a hit is, and extra hits cost nothing', () => {
    const w = new DeckWorld([{ ...tap, at: 2 }, { ...tap, at: 4 }, { ...tap, at: 6 }], 'medium', 0.5);
    expect(w.pad('pad1', 0.5)).toBeNull();
    expect(w.pad('pad2', 1)).toBeNull();
    expect(w.pad('pad1', 1.03)).toBe('perfect');
    expect(w.pad('pad1', 1.9)).toBe('good');
    w.update(3.5, still, NONE);
    expect(w.counts).toEqual({ perfect: 1, good: 1, miss: 1 });
    expect([w.score, w.combo, w.bestCombo]).toEqual([160, 0, 2]);
  });
  it('multiplies after ten in a row', () => {
    const w = new DeckWorld(Array.from({ length: 12 }, (_, i) => ({ ...tap, at: i })), 'easy', 0.5);
    for (let i = 0; i < 12; i++) w.pad('pad1', i * 0.5);
    expect(w.score).toBe(9 * 100 + 3 * 200);
    expect(w.accuracy).toBe(1);
  });
  it('lets a slider that is nearly at the end already just finish', () => {
    const w = new DeckWorld([{ kind: 'slide', control: 'cross', at: 2, length: 3, dir: 1 }], 'medium', 0.5);
    for (let t = 0; t < 3; t += 0.02) w.update(t, { ...still, cross: t < 1.5 ? 0.8 : 1 }, { cross: true });
    expect(w.counts.perfect).toBe(1);
  });
  it('does not take finding out where a slider is for a slide', () => {
    const w = new DeckWorld([{ kind: 'slide', control: 'cross', at: 2, length: 3, dir: 1 }], 'medium', 0.5);
    for (let t = 0; t < 3; t += 0.02) {
      if (t > 1.2 && t < 1.22) w.found('cross', 0.9);
      w.update(t, { ...still, cross: t < 1.2 ? 0.2 : 0.9 }, { cross: t >= 1.2 });
    }
    expect(w.counts.miss).toBe(1);
  });
  it('does not count a slide the wrong way', () => {
    const w = new DeckWorld([{ kind: 'slide', control: 'volume', at: 2, length: 3, dir: 1 }], 'medium', 0.5);
    for (let t = 0; t < 3; t += 0.02) w.update(t, { ...still, volume: Math.max(0, 0.5 - t / 4) }, { volume: true });
    expect(w.counts.miss).toBe(1);
  });
});

describe('the mixer', () => {
  const run = (m: Mixer, s: number, v: Partial<Values>, held: Partial<typeof NONE> = {}) => {
    for (let t = 0; t < s; t += 0.01) m.update(0.01, { ...still, ...v }, { ...NONE, ...held });
  };
  it('stays on the right track wherever the sliders were left', () => {
    const m = new Mixer();
    run(m, 2, { cross: 1, volume: 0 });
    expect(m.mix).toBeCloseTo(0); expect(m.volume).toBeCloseTo(1);
  });
  it('follows a slider that is held all the way, from anywhere, and drifts back', () => {
    const m = new Mixer();
    run(m, 0.05, { cross: 0.4 }, { cross: true }); run(m, 0.05, { cross: 1 }, { cross: true });
    expect(m.mix).toBeCloseTo(1);
    run(m, 2, { cross: 1 });
    expect(m.mix).toBeCloseTo(0);
  });
  it('hears a scratch forwards and backwards, and not when nobody is touching it', () => {
    const m = new Mixer();
    for (let i = 0; i < 30; i++) m.update(0.01, { ...still, platter: i * 2 }, { ...NONE, platter: true });
    expect(m.scratch).toBeCloseTo(1, 1);
    for (let i = 0; i < 30; i++) m.update(0.01, { ...still, platter: 60 - i * 4 }, { ...NONE, platter: true });
    expect(m.scratch).toBeCloseTo(-2, 1);
    run(m, 0.5, { platter: 500 });
    expect(m.scratch).toBeCloseTo(0);
  });
});
