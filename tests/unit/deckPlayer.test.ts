import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { analyse } from '../../src/deck/beats';
import { fresh, Mixer, tempoRate, type Where } from '../../src/deck/mixer';
import { fromFile, usable, type AudiusTrack } from '../../src/deck/music';
import { Pair } from '../../src/deck/player.worklet';
import { side } from '../../src/deck/sound';
import { seeded } from './helpers';

const RATE = 8000;
/** A kick on every beat, a hat between them and some noise. */
function track(bpm: number, firstS: number, seconds: number, rate = RATE): Float32Array {
  const x = new Float32Array(rate * seconds), random = seeded(5), beat = 60 / bpm;
  for (let i = 0; i < x.length; i++) x[i] = (random() - 0.5) * 0.02;
  const add = (at: number, hz: number, level: number, length: number) => {
    const from = Math.round(at * rate);
    for (let i = 0; i < length * rate && from + i < x.length; i++) x[from + i]! += Math.sin((2 * Math.PI * hz * i) / rate) * level * Math.exp((-6 * i) / (length * rate));
  };
  for (let n = 0; firstS + n * beat < seconds; n++) { add(firstS + n * beat, 60, 0.7, 0.15); add(firstS + (n + 0.5) * beat, 3000, 0.2, 0.04); }
  return x;
}

describe('finding the beat', () => {
  it.each([[88, 0.31], [120, 0.1], [127.5, 0.25], [128, 0.02], [140, 0.2], [174, 0.15]])('at %s BPM', (bpm, first) => {
    const got = analyse(track(bpm, first, 40), null, RATE);
    expect(got.bpm).toBeCloseTo(bpm, 1);
    const beat = 60 / bpm, out = ((got.first / RATE - first) / beat + 10.5) % 1 - 0.5;
    expect(Math.abs(out * beat)).toBeLessThan(0.02);
  });

  it('says so when there is no beat', () => {
    expect(analyse(new Float32Array(RATE * 20), null, RATE).bpm).toBeNull();
    expect(analyse(track(120, 0, 4), null, RATE).bpm).toBeNull();
  });
});

function pair(beats: [number, number] = [4000, 4000], firsts: [number, number] = [0, 0], seconds = 60) {
  const p = new Pair(RATE), outs = [0, 1].map(() => [new Float32Array(128), new Float32Array(128)]);
  const wave = Int16Array.from({ length: RATE * seconds }, (_, i) => Math.sin(i / 10) * 20000);
  for (const deck of [0, 1] as const) p.tell({ deck, type: 'load', value: { left: wave, right: null, beat: beats[deck], first: firsts[deck] } });
  let biggest = 0, last = 0;
  const run = (s: number) => { for (let i = 0; i < (s * RATE) / 128; i++) { p.fill(outs); for (const v of outs[0]![0]!) { biggest = Math.max(biggest, Math.abs(v - last)); last = v; } } };
  return { p, run, a: p.decks[0], b: p.decks[1], step: () => { const s = biggest; biggest = 0; return s; }, loud: () => Math.max(...outs[0]![0]!.map(Math.abs)) };
}

describe('the player', () => {
  it('plays, pauses and plays at another speed', () => {
    const { p, run, a, loud } = pair();
    run(1); expect(a.at).toBe(0);
    p.tell({ deck: 0, type: 'play' }); run(2);
    expect(a.at / RATE).toBeCloseTo(2, 1);
    expect(loud()).toBeGreaterThan(0.4);
    p.tell({ deck: 0, type: 'tempo', value: 1.1 }); const at = a.at; run(2);
    expect((a.at - at) / RATE).toBeCloseTo(2.2, 1);
    p.tell({ deck: 0, type: 'play' }); run(0.5);
    const stopped = a.at; run(1);
    expect(a.at).toBeCloseTo(stopped, 0);
    expect(loud()).toBeLessThan(0.001);
  });

  it('works the cue button like a real deck', () => {
    const { p, run, a } = pair([4000, 4000], [800, 0]);
    p.tell({ deck: 0, type: 'cueDown' }); run(1); // held at the cue, so it plays
    expect(a.at / RATE).toBeCloseTo(1.1, 1);
    p.tell({ deck: 0, type: 'cueUp' }); run(0.2);
    expect(a.at).toBeCloseTo(800, 0);
    p.tell({ deck: 0, type: 'play' }); run(1); p.tell({ deck: 0, type: 'play' }); run(0.2);
    const here = a.at;
    p.tell({ deck: 0, type: 'cueDown' }); p.tell({ deck: 0, type: 'cueUp' }); // stopped somewhere else, so it's the new cue
    expect(a.cue).toBeCloseTo(here, 0);
    p.tell({ deck: 0, type: 'play' }); run(1);
    p.tell({ deck: 0, type: 'cueDown' }); run(0.2);
    expect([a.playing, Math.round(a.at)]).toEqual([false, Math.round(here)]);
    p.tell({ deck: 0, type: 'cueDown' }); run(0.1); p.tell({ deck: 0, type: 'play' }); p.tell({ deck: 0, type: 'cueUp' }); run(0.1);
    expect(a.playing).toBe(true); // play while cue is held keeps it going
  });

  it('follows a hand both ways, and carries on afterwards', () => {
    const { p, run, a } = pair();
    p.tell({ deck: 0, type: 'play' }); run(2);
    p.tell({ deck: 0, type: 'held', value: true }); p.tell({ deck: 0, type: 'speed', value: -2 }); run(0.5);
    expect(a.at / RATE).toBeCloseTo(1, 1);
    p.tell({ deck: 0, type: 'held', value: false }); run(1);
    expect(a.at / RATE).toBeCloseTo(2, 1);
  });

  it('never clicks when it jumps', () => {
    const { p, run, step } = pair();
    p.tell({ deck: 0, type: 'play' }); run(1); step(); run(1);
    const usual = step();
    for (const to of [12345, 200001, 77]) { p.tell({ deck: 0, type: 'seek', value: to }); run(0.3); }
    expect(step()).toBeLessThan(usual * 1.6);
  });

  it('stops at both ends', () => {
    const { p, run, a } = pair([0, 0], [0, 0], 2);
    p.tell({ deck: 0, type: 'play' }); run(3);
    expect(a.playing).toBe(false);
    p.tell({ deck: 0, type: 'held', value: true }); p.tell({ deck: 0, type: 'speed', value: -8 }); run(2);
    expect(a.at).toBe(0);
  });

  it.each([[4000, 3600], [3750, 4100], [5450, 2760]])('sync keeps beats of %i and %i samples together', (one, two) => {
    const { p, run, a, b } = pair([one, two], [100, 900]);
    p.tell({ deck: 0, type: 'play' }); run(1.37);
    p.tell({ deck: 1, type: 'play' }); p.tell({ deck: 1, type: 'sync', value: true }); run(6);
    const f = Math.abs(two / one - 1) > 0.4 ? 0.5 : 1; // 2760 is close to half of 5450, so it goes round twice
    const off = () => { const x = (b.at - 900) / two, y = (a.at - 100) / one; const d = ((f === 1 ? x - y : x / 2 - y) * (f === 1 ? 1 : 2) + 100.5) % 1 - 0.5; return Math.abs(d); };
    expect(off()).toBeLessThan(0.02);
    p.tell({ deck: 0, type: 'tempo', value: 1.06 }); run(8);
    expect(off()).toBeLessThan(0.02);
    // Only one can follow at a time.
    p.tell({ deck: 0, type: 'sync', value: true });
    expect([a.sync, b.sync]).toEqual([true, false]);
  });
});

describe('the mixer', () => {
  const where = (k: Partial<Where>): Where => ({ tempo: { held: false, at: 0.5 }, volume: { held: false, at: 1 }, bass: { held: false, at: 0 }, filter: { held: false, at: 0 }, ...k });

  it('never jumps when the control is somewhere else, and still reaches both ends', () => {
    const m = new Mixer();
    m.decks[0].volume = 0.2;
    m.update(where({ volume: { held: true, at: 0.9 } }));
    expect(m.decks[0].volume).toBe(0.2);
    m.update(where({ volume: { held: true, at: 1 } }));
    expect(m.decks[0].volume).toBeCloseTo(1);
    m.update(where({})); m.update(where({ volume: { held: true, at: 1 } })); m.update(where({ volume: { held: true, at: 0 } }));
    expect(m.decks[0].volume).toBeCloseTo(0);
  });

  it('only changes the deck that was chosen', () => {
    const m = new Mixer();
    m.choose(1);
    m.update(where({ bass: { held: true, at: 700 } })); m.update(where({ bass: { held: true, at: 700 - CONFIG.deck.mix.knobDeg } }));
    expect(m.decks[1].bass).toBeCloseTo(-1);
    expect(m.decks[0]).toEqual(fresh());
  });

  it('turns back straight away after going past the end', () => {
    const m = new Mixer(), turn = (at: number) => m.update(where({ filter: { held: true, at } }));
    turn(0); turn(400); turn(400 - CONFIG.deck.mix.knobDeg);
    expect(m.decks[0].filter).toBeCloseTo(0);
  });

  it('has a normal speed in the middle, and plays all of both tracks there', () => {
    expect([tempoRate(0.5), tempoRate(0.51), tempoRate(1), tempoRate(0)]).toEqual([1, 1, 1.16, 0.84]);
    expect([side(0), side(0.5)]).toEqual([1, 1]);
    expect(side(1)).toBeCloseTo(0);
  });
});

describe('music', () => {
  it('reads names from files', () => {
    const named = (n: string) => { const { title, artist } = fromFile(new File([], n)); return [artist, title]; };
    expect(named('03 Some_Band - A Song.mp3')).toEqual(['Some Band', 'A Song']);
    expect(named('jingle.wav')).toEqual(['Your music', 'jingle']);
  });

  it('leaves out Audius tracks that are explicit, locked, too long or not to be mixed', () => {
    const ok: AudiusTrack = { id: 'a', title: 'Song', duration: 200, permalink: '/x/y', user: { name: 'X' }, license: null };
    expect(usable(ok)).toBe(true);
    expect(usable({ ...ok, license: 'Attribution CC BY', parental_warning_type: 'NotExplicit' })).toBe(true);
    for (const bad of [{ parental_warning_type: 'Explicit' }, { title: 'Song (Explicit)' }, { is_stream_gated: true }, { access: { stream: false } }, { duration: 5000 },
      { license: 'All rights reserved' }, { license: 'Attribution-NoDerivatives CC BY-ND' }, { license: 'CC BY-NC-ND' }]) expect(usable({ ...ok, ...bad }), JSON.stringify(bad)).toBe(false);
  });
});
