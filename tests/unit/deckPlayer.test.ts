import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { passOnMusic } from '../../relay/music';
import { CONFIG } from '../../src/config';
import { analyse } from '../../src/deck/beats';
import { EFFECTS } from '../../src/deck/effects';
import { makeKit } from '../../src/deck/kit';
import { fresh, Mixer, tempoRate, type Where } from '../../src/deck/mixer';
import { archiveQuery, fromArchive, fromKevin, licenceName, usable, type AudiusTrack, type Piece } from '../../src/deck/libraries';
import { fromFile } from '../../src/deck/music';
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
  return { p, outs, run, a: p.decks[0], b: p.decks[1], step: () => { const s = biggest; biggest = 0; return s; }, loud: () => Math.max(...outs[0]![0]!.map(Math.abs)) };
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

  it('repeats a piece of the beat without a click, and carries on where it would have been', () => {
    const { run, p, a, step, outs } = pair([4000, 4000], [100, 0]);
    p.tell({ deck: 0, type: 'play' }); run(1); step(); run(1.1);
    const usual = step(), at = a.at;
    p.tell({ deck: 0, type: 'effect', value: { key: 'fx1', kind: 'repeat', long: 2000 } }); run(0.1);
    const heard: number[] = [];
    for (let i = 0; i < 80; i++) { run(128 / RATE); heard.push(...outs[0]![0]!); }
    const apart = (n: number) => Math.max(...heard.slice(n).map((v, i) => Math.abs(v - heard[i]!)));
    expect(apart(2000)).toBeLessThan(0.02); // the same again every 2000 samples
    expect(apart(1990)).toBeGreaterThan(0.2);
    p.tell({ deck: 0, type: 'effect', value: { key: 'fx1' } }); run(0.5);
    // Blending two loud parts over 24 samples adds up to 0.05 at this low rate, and a click would be up to 1.2.
    expect(step()).toBeLessThan(usual + 0.055);
    expect((a.at - at) / RATE).toBeCloseTo(0.1 + (80 * 128) / RATE + 0.5, 1);
  });

  it('does every other effect without a click or a runaway, and is back to normal afterwards', () => {
    const E = CONFIG.deck.effects.record;
    for (const [kind, set] of Object.entries({ reverse: E.reverse, brake: E.brake, chop: E.chop, wobble: E.wobble, jet: E.jet, phone: E.phone, crush: E.crush })) {
      const { run, p, a, outs } = pair();
      p.tell({ deck: 0, type: 'play' }); run(4);
      p.tell({ deck: 0, type: 'effect', value: { ...set, key: 'fx1', kind, long: set.beats * 4000 } });
      let top = 0;
      for (let i = 0; i < 150; i++) { run(128 / RATE); for (const v of outs[0]![0]!) { expect(Number.isFinite(v)).toBe(true); top = Math.max(top, Math.abs(v)); } }
      expect(top, kind).toBeLessThan(1.6);
      expect(top, kind).toBeGreaterThan(0.01);
      p.tell({ deck: 0, type: 'effect', value: { key: 'fx1' } }); run(0.1);
      const at = a.at; p.fill(outs);
      expect(outs[0]![0]![64], kind).toBeCloseTo((Math.sin((at + 64) / 10) * 20000) / 32768, 1);
    }
  });

  it('plays reverse backwards, and slows to a stop', () => {
    const p = new Pair(RATE), outs = [0, 1].map(() => [new Float32Array(128), new Float32Array(128)]);
    const climb = Int16Array.from({ length: 60_000 }, (_, i) => i / 2); // so what you hear says where it is
    p.tell({ deck: 0, type: 'load', value: { left: climb, right: null, beat: 4000, first: 0 } });
    p.tell({ deck: 0, type: 'play' });
    const go = (n: number) => { for (let i = 0; i < n; i++) p.fill(outs); return outs[0]![0]![127]! * 65536; };
    const from = go(200);
    p.tell({ deck: 0, type: 'effect', value: { key: 'fx1', kind: 'reverse', long: 0 } });
    expect(go(50)).toBeCloseTo(from - 50 * 128, -2);
    p.tell({ deck: 0, type: 'effect', value: { key: 'fx1' } });
    expect(go(10)).toBeCloseTo(from + 60 * 128, -2);
    p.tell({ deck: 0, type: 'effect', value: { key: 'fx2', kind: 'brake', long: 2000 } });
    expect(Math.abs(go(150))).toBeLessThan(50);
  });

  it('keeps a drum beat on the beat of the record, whatever its speed, and starts straight away', () => {
    const { p, run, a } = pair([4000, 3600], [500, 0]), outs = [0, 1, 2].map(() => [new Float32Array(128), new Float32Array(128)]);
    p.tell({ deck: 0, type: 'kit', value: { kick: new Float32Array([1, 0]), hat: new Float32Array([0.01, 0]) } });
    p.tell({ deck: 0, type: 'play' }); p.tell({ deck: 0, type: 'tempo', value: 1.1 }); run(1);
    p.tell({ deck: 0, type: 'beat', value: { key: 'fx1', perBeat: 4, soft: 0.5, beatS: 0.5, pattern: { kick: 'x...x...x...o...' } } });
    const hits: { beat: number; level: number }[] = [];
    const listen = (s: number) => { for (let i = 0; i < (s * RATE) / 128; i++) { const from = a.at, v = a.v; p.fill(outs); outs[2]![0]!.forEach((x, k) => { if (x > 0.1) hits.push({ beat: (from + k * v - 500) / 4000, level: x }); }); } };
    listen(4);
    expect(hits.length).toBeGreaterThanOrEqual(8);
    for (const h of hits) expect(Math.abs(h.beat - Math.round(h.beat))).toBeLessThan(0.01);
    expect(hits.find((h) => Math.round(h.beat) % 4 === 3)!.level).toBeCloseTo(0.5);
    p.tell({ deck: 0, type: 'beat', value: { key: 'fx1' } }); hits.length = 0; listen(1);
    expect(hits).toEqual([]);
    // With nothing playing it keeps its own time.
    p.tell({ deck: 0, type: 'play' }); run(0.5);
    p.tell({ deck: 0, type: 'beat', value: { key: 'fx2', perBeat: 4, soft: 0.5, beatS: 0.5, pattern: { kick: 'x...' } } }); p.fill(outs);
    expect(outs[2]![0]![0]).toBeCloseTo(1);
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
  const where = (k: Partial<Where>): Where => ({ tempo: { held: false, at: 0.5 }, volume: { held: false, at: 1 }, treble: { held: false, at: 0 }, bass: { held: false, at: 0 }, filter: { held: false, at: 0 }, ...k });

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

describe('the music libraries', () => {
  const piece = (more: Partial<Piece> = {}): Piece => ({ title: 'Realizer', filename: 'Realizer.mp3', length: '00:05:10', genre: '6', bpm: '125', feel: 'Grooving, Bright', instruments: 'Synths, Drums', description: 'A dance break', ...more });

  it('only offers what suits a deck from Kevin MacLeod', () => {
    const bad: Partial<Piece>[] = [{ bpm: '' }, { bpm: '40' }, { length: '00:00:20' }, { length: '01:20:00' }, { genre: '10' }, { feel: 'Eerie, Dark' }, { title: 'Deep and Dirty' }];
    expect(fromKevin([piece(), ...bad.map(piece)], '').map((t) => t.title)).toEqual(['Realizer']);
    expect(fromKevin([piece({ genre: '11', title: 'Late' }), piece()], '').map((t) => [t.title, t.genre, t.bpm])).toEqual([['Realizer', 'Disco', 125], ['Late', 'Jazz', 125]]);
    expect(fromKevin([piece(), piece({ title: 'Other', instruments: 'Tuba' })], 'disco DRUMS').map((t) => t.title)).toEqual(['Realizer']);
    expect(fromKevin([piece({ description: 'Nearly jazz' }), piece({ genre: '11', title: 'Late' })], 'Jazz').map((t) => t.title)).toEqual(['Late', 'Realizer']);
  });

  it('knows which licences let you mix', () => {
    const cc = 'http://creativecommons.org/';
    expect([`${cc}licenses/by-nc-sa/3.0/us/`, `${cc}publicdomain/zero/1.0/`, `${cc}licenses/by/4.0/`].map(licenceName)).toEqual(['CC BY-NC-SA 3.0', 'CC0', 'CC BY 4.0']);
    expect([`${cc}licenses/by-nc-nd/4.0/`, `${cc}licenses/by-nd/2.5/`, 'https://example.com/', ''].map(licenceName)).toEqual([null, null, null, null]);
  });

  it('asks the Archive for words and nothing else', () => {
    const q = archiveQuery('  Drum & bass") OR collection:(x ');
    expect(q).toContain('subject:"drum bass or collection x"');
    expect(q).toContain('title:("drum" AND "bass" AND "or" AND "collection" AND "x")');
  });

  it('takes each track of a release once', () => {
    const item = { identifier: 'rel 1', creator: ['Label'], licenseurl: 'http://creativecommons.org/licenses/by/3.0/' }, ok = { length: '246.67', size: '9000000' };
    const got = fromArchive(item, [{ name: 'cd 1/01_One.mp3', source: 'original', title: 'One', artist: 'Her', ...ok }, { name: 'cd 1/01_One_64kb.mp3', source: 'derivative', ...ok },
      { name: '02_Two.mp3', source: 'original', ...ok, length: '4:06' }, { name: 'mix.mp3', source: 'original', ...ok, length: '58:00' }, { name: 'cover.jpg' }]);
    expect(got.map((t) => [t.title, t.artist, t.licence?.name])).toEqual([['One', 'Her', 'CC BY 3.0'], ['02 Two', 'Label', 'CC BY 3.0']]);
    expect(fromArchive(item, [{ name: 'a.flac', source: 'original', ...ok }, { name: 'a.mp3', source: 'derivative', ...ok }, { name: 'a_64kb.mp3', source: 'derivative', ...ok }]).map((t) => t.id)).toEqual(['archive:rel 1/a.mp3']);
  });
});

describe('passing on music', () => {
  const asked: string[] = [];
  const get = (path: string, init?: RequestInit) => passOnMusic(new Request(`https://example.com/music/incompetech/${path}`, init), path);
  beforeEach(() => { asked.length = 0; vi.stubGlobal('fetch', (u: string) => { asked.push(u); return Promise.resolve(new Response('x', { status: u.includes('Gone') ? 404 : 200, headers: { 'Set-Cookie': 'a=b' } })); }); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('only asks for his list and his tracks', async () => {
    expect((await get('pieces.json')).status).toBe(200);
    const song = await get("mp3-royaltyfree/Who%20Likes%20to%20Party.mp3");
    expect([song.status, song.headers.get('Content-Type'), song.headers.get('Set-Cookie')]).toEqual([200, 'audio/mpeg', null]);
    expect(asked).toEqual(['https://incompetech.com/music/royalty-free/pieces.json', 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Who%20Likes%20to%20Party.mp3']);
    asked.length = 0;
    for (const p of ['', 'index.html', 'mp3-royaltyfree/', 'mp3-royaltyfree/../../x.mp3', 'mp3-royaltyfree/..%2fx.mp3', 'mp3-royaltyfree/a/b.mp3', 'mp3-royaltyfree/..%5Cx.mp3', '//example.org/x.mp3']) expect((await get(p)).status, p).toBe(404);
    expect((await get('pieces.json', { method: 'POST' })).status).toBe(405);
    expect((await get('pieces.json', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
    expect(asked).toEqual([]);
    const gone = await get('mp3-royaltyfree/Gone.mp3');
    expect([gone.status, gone.headers.get('Cache-Control')]).toEqual([502, null]);
  });
});

describe('the effects', () => {
  it('has a sound for everything, none of them silent or too loud, and patterns that fit whole beats', () => {
    const kit = makeKit(22_050);
    for (const [name, wave] of Object.entries(kit)) {
      const top = wave.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(top, name).toBeGreaterThan(0.3); expect(top, name).toBeLessThanOrEqual(1);
      expect(Math.abs(wave.at(-1)!), name).toBeLessThan(0.01);
    }
    expect(new Set(EFFECTS.map((e) => e.id)).size).toBe(EFFECTS.length);
    expect(new Set(EFFECTS.map((e) => e.name)).size).toBe(EFFECTS.length);
    for (const e of EFFECTS) {
      if (e.group === 'beat') for (const l of Object.values(e.pattern)) { expect(l, e.name).toMatch(/^[xo.]+$/); expect(l.length % (e.perBeat * 2)).toBe(0); }
    }
    for (const id of CONFIG.deck.effects.first) expect(EFFECTS.some((e) => e.id === id)).toBe(true);
  });
});
