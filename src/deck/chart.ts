import { CONFIG } from '../config';
import type { ControlName, SlideName, TurnName } from './reader';
import { mixBar, SONGS, totalBars, type DeckSet } from './songs';

const G = CONFIG.deck.game;
export type Level = keyof typeof G.levels;
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard'];

/** Something to do, in beats from the start of the music. */
export interface Note {
  kind: 'tap' | 'scratch' | 'turn' | 'slide';
  control: ControlName;
  at: number;
  /** In beats, and 0 for a tap. */
  length: number;
  /** Clockwise, to B and up are 1. */
  dir: 1 | -1 | 0;
}

type Move = 'scratch' | 'volume' | 'cross' | 'filter' | 'gain';
const MOVES: Record<Level, readonly Move[]> = {
  easy: ['scratch'],
  medium: ['scratch', 'volume', 'scratch', 'cross'],
  hard: ['scratch', 'filter', 'volume', 'gain', 'scratch', 'cross'],
};

/** The notes for a set. They follow the music: taps go where it hits hardest, and moves fill the end of each phrase. */
export function makeChart(set: DeckSet, level: Level): Note[] {
  const { perBar, step } = G.levels[level], mix = mixBar(set), end = totalBars(set) - G.outroBars, middle = mix + G.mixBars / 2;
  const notes: Note[] = [], busy = new Set<number>();
  const move = (bar: number, note: Omit<Note, 'at' | 'length'>) => {
    notes.push({ ...note, at: bar * 4, length: G.moveBeats });
    busy.add(bar);
  };
  let turn = 0, dir: 1 | -1 = 1;
  for (let bar = 4; bar < end; bar += 4) {
    const last = bar + 3;
    if (bar <= middle && middle < bar + 4) { // hand over to the second track
      if (level !== 'easy') move(middle, { kind: 'slide', control: 'cross', dir: 1 });
      continue;
    }
    const what = MOVES[level][turn++ % MOVES[level].length]!;
    const pair = (control: SlideName, first: 1 | -1) => {
      move(last - 1, { kind: 'slide', control, dir: first });
      move(last, { kind: 'slide', control, dir: first === 1 ? -1 : 1 });
    };
    if (what === 'scratch') move(last, { kind: 'scratch', control: 'platter', dir: 0 });
    else if (what === 'volume') pair('volume', -1);
    else if (what === 'cross') pair('cross', bar < middle ? 1 : -1); // to the other track and back
    else { move(last, { kind: 'turn', control: what satisfies TurnName, dir }); dir = dir === 1 ? -1 : 1; }
  }

  const strength = (bar: number, i: number): [number, number] => {
    const first = bar < middle, song = SONGS[set.songs[first ? 0 : 1]], k = (first ? bar : bar - mix) * 16 + i;
    return [Number(song.low[k] ?? 0), Number(song.high[k] ?? 0)];
  };
  for (let bar = 0; bar < end; bar++) {
    if (busy.has(bar)) {
      // On hard, the other hand keeps the beat going during a scratch.
      if (level === 'hard' && notes.some((n) => n.kind === 'scratch' && n.at === bar * 4)) {
        for (const i of [0, 2]) notes.push({ kind: 'tap', control: 'pad1', at: bar * 4 + i, length: 0, dir: 0 });
      }
      continue;
    }
    // Every other bar of a phrase has the same pattern, so that it can be learnt.
    const phrase = bar - (bar % 4), twins = [phrase + (bar % 2), phrase + (bar % 2) + 2].filter((b) => b < end);
    const spots = [];
    for (let i = 0; i < 16; i += step) {
      const low = twins.reduce((s, b) => s + strength(b, i)[0], 0) / twins.length, high = twins.reduce((s, b) => s + strength(b, i)[1], 0) / twins.length;
      const place = i === 0 ? 5 : i === 8 ? 3.5 : i % 4 === 0 ? 2.5 : i % 2 === 0 ? 0.5 : -2;
      spots.push({ i, low, high, score: Math.max(low, high) + place });
    }
    const wanted = perBar + (level !== 'hard' && bar % 4 === 1 && bar > 4 ? 1 : 0);
    const chosen = spots.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, wanted).sort((a, b) => a.i - b.i);
    let before: { i: number; control: ControlName } | null = null;
    for (const { i, low, high } of chosen) {
      // The kick is on the left and the snare on the right, as on a drum kit.
      let control: ControlName = i % 8 === 0 ? 'pad1' : i % 8 === 4 ? 'pad2' : low >= high ? 'pad1' : 'pad2';
      if (before && before.i === i - 1 && before.control === control) control = control === 'pad1' ? 'pad2' : 'pad1';
      before = { i, control };
      notes.push({ kind: 'tap', control, at: bar * 4 + i / 4, length: 0, dir: 0 });
    }
  }
  return notes.sort((a, b) => a.at - b.at);
}
