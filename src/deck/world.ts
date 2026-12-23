import { CONFIG } from '../config';
import { type Level, type Note } from './chart';
import type { PadName, SlideName, TurnName } from './reader';

const G = CONFIG.deck.game;
export type Grade = 'perfect' | 'good' | 'miss';
/** Where each control is: degrees turned, and 0 to 1 along a slider. */
export type Values = Record<TurnName | SlideName, number>;

export interface Playing extends Note {
  id: number;
  state: 'waiting' | 'active' | 'done';
  grade: Grade | null;
  /** How much of a move has been done, from 0 to 1. */
  progress: number;
}

/** Scores what the player does against the notes. Times are in seconds of music. */
export class DeckWorld {
  readonly notes: Playing[];
  score = 0;
  combo = 0;
  bestCombo = 0;
  counts: Record<Grade, number> = { perfect: 0, good: 0, miss: 0 };
  hype: number = G.hype.start;
  private earned = 0;
  private readonly most: number;
  private readonly from = new Map<number, number>();
  private readonly touched = new Set<number>();
  private readonly ticks = new Map<number, { moved: number; last: number; good: number; clock: number }>();

  constructor(
    notes: readonly Note[], private readonly level: Level, readonly beatS: number,
    private readonly onGrade: (n: Playing, g: Grade) => void = () => {},
  ) {
    this.notes = notes.map((n, id) => ({ ...n, id, state: 'waiting', grade: null, progress: 0 }));
    this.most = this.notes.reduce((s, n) => s + this.worth(n).perfect, 0);
  }

  get over(): boolean { return this.notes.every((n) => n.state === 'done'); }
  /** The share of the points there were, before any were multiplied. */
  get accuracy(): number { return this.most ? this.earned / this.most : 0; }
  get stars(): number { return G.stars.filter((s) => this.accuracy >= s).length; }
  get multiplier(): number { return Math.min(G.comboMax, 1 + Math.floor(this.combo / G.comboStep)); }

  private worth(n: Note) { return n.kind === 'tap' ? G.points.tap : G.points.move; }
  startS(n: Note): number { return n.at * this.beatS; }
  endS(n: Note): number { return (n.at + n.length) * this.beatS; }

  /** A drum pad was hit. Hitting one when there is nothing to hit costs nothing. */
  pad(name: PadName, time: number): Grade | null {
    const { goodS, perfectS } = G.levels[this.level];
    const near = this.notes.filter((n) => n.kind === 'tap' && n.control === name && n.state === 'waiting' && Math.abs(this.startS(n) - time) <= goodS)
      .sort((a, b) => Math.abs(this.startS(a) - time) - Math.abs(this.startS(b) - time))[0];
    if (!near) return null;
    const grade = Math.abs(this.startS(near) - time) <= perfectS ? 'perfect' : 'good';
    this.finish(near, grade);
    return grade;
  }

  /** A slider was touched for the first time, so until now nobody knew where it was. */
  found(control: SlideName, level: number): void {
    for (const n of this.notes) if (n.state === 'active' && n.control === control) this.from.set(n.id, level);
  }

  update(time: number, v: Values, held: Partial<Record<TurnName | SlideName, boolean>>): void {
    for (const n of this.notes) {
      if (n.state === 'done') continue;
      const start = this.startS(n);
      if (start - G.earlyS > time) break; // they are in order
      if (n.kind === 'tap') {
        if (time > start + G.levels[this.level].goodS) this.finish(n, 'miss');
        continue;
      }
      const now = v[n.control as keyof Values];
      if (n.state === 'waiting') {
        n.state = 'active';
        this.from.set(n.id, now);
        if (n.kind === 'scratch') this.ticks.set(n.id, { moved: 0, last: now, good: 0, clock: -1 });
      }
      if (held[n.control as keyof Values]) this.touched.add(n.id);
      if (n.kind === 'scratch') this.scratch(n, now, time);
      else if (this.touched.has(n.id)) {
        const base = this.from.get(n.id)!, moved = n.dir * (now - base);
        const need = n.kind === 'turn' ? G.turnDeg : Math.min(G.slideNeed, n.dir > 0 ? 1 - base : base);
        n.progress = Math.max(n.progress, need < 0.05 ? 1 : Math.min(1, Math.max(0, moved / need)));
      }
      if (time > this.endS(n) + G.lateS) {
        const { perfect, good } = n.kind === 'scratch' ? G.grades.scratch : G.grades.move;
        this.finish(n, n.progress >= perfect ? 'perfect' : n.progress >= good ? 'good' : 'miss');
      }
    }
  }

  private scratch(n: Playing, now: number, time: number): void {
    const t = this.ticks.get(n.id)!, tick = G.scratch.tickBeats * this.beatS, total = n.length / G.scratch.tickBeats;
    t.moved += Math.abs(now - t.last);
    t.last = now;
    const k = Math.floor((time - this.startS(n)) / tick);
    if (k !== t.clock) {
      if (t.moved >= G.scratch.tickDeg && time - this.startS(n) > 0) t.good++;
      t.moved = 0;
      t.clock = k;
    }
    n.progress = Math.min(1, t.good / total);
  }

  private finish(n: Playing, grade: Grade): void {
    n.state = 'done';
    n.grade = grade;
    this.counts[grade]++;
    if (grade === 'miss') {
      this.combo = 0;
      this.hype = Math.max(0, this.hype - G.hype.miss);
    } else {
      const points = this.worth(n)[grade];
      this.earned += points;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.score += points * this.multiplier;
      this.hype = Math.min(1, this.hype + G.hype.hit);
    }
    this.onGrade(n, grade);
  }
}
