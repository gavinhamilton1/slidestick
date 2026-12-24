import { CONFIG } from '../config';

const M = CONFIG.deck.mix;

/** What a deck's own controls are set to. The sliders go from 0 to 1 and the knobs from -1 to 1. */
export interface Settings { tempo: number; volume: number; treble: number; bass: number; filter: number }
export type Setting = keyof Settings;
export const KNOBS = ['treble', 'bass', 'filter'] as const satisfies readonly Setting[];
export const fresh = (): Settings => ({ tempo: 0.5, volume: 1, treble: 0, bass: 0, filter: 0 });

/** Where a control is, in degrees for a knob or from 0 to 1 for a slider, and whether it's being held. */
export type Where = Record<Setting, { held: boolean; at: number }>;

/**
 * One set of controls works both decks, so when you change deck they are nearly always in the wrong place.
 * Each setting moves with its control from wherever the setting was, and never jumps to where the control is.
 */
export class Mixer {
  readonly decks: [Settings, Settings] = [fresh(), fresh()];
  active: 0 | 1 = 0;
  private readonly grips = new Map<Setting, { at: number; value: number }>();

  choose(deck: 0 | 1): void { this.active = deck; this.grips.clear(); }
  reset(deck: 0 | 1): void { this.decks[deck] = fresh(); if (deck === this.active) this.grips.clear(); }

  /** Moves the settings, and says which ones changed. */
  update(where: Where): Setting[] {
    const now = this.decks[this.active], changed: Setting[] = [];
    for (const k of Object.keys(where) as Setting[]) {
      const { held, at } = where[k];
      if (!held) { this.grips.delete(k); continue; }
      const grip = this.grips.get(k) ?? { at, value: now[k] };
      this.grips.set(k, grip);
      const by = at - grip.at;
      let v: number;
      if ((KNOBS as readonly Setting[]).includes(k)) {
        v = Math.max(-1, Math.min(1, grip.value + by / M.knobDeg));
        // Turning back works straight away, however far past the end it went.
        if (Math.abs(grip.value + by / M.knobDeg) > 1) { grip.at = at; grip.value = v; }
      } else {
        // All of the slider that is left covers all of the setting that is left.
        const room = by >= 0 ? 1 - grip.at : grip.at, left = by >= 0 ? 1 - grip.value : grip.value;
        v = room < 0.01 ? grip.value : grip.value + (left * by) / room;
      }
      if (Math.abs(v - now[k]) > 1e-4) { now[k] = v; changed.push(k); }
    }
    return changed;
  }
}

/** Close to the middle counts as the middle, or nobody would ever get back to it. */
export const knob = (v: number): number => (Math.abs(v) < M.snap.knob ? 0 : v);
export const tempoRate = (v: number): number => 1 + (Math.abs(v - 0.5) < M.snap.tempo ? 0 : (v - 0.5) * 2 * M.tempoRange);
