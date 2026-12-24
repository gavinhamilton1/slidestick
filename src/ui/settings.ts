import { CONFIG } from '../config';
import { audio } from '../game/audio';
import { button, onTap } from './menuParts';
import { isNonNegative, load, save } from './storage';

const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';

export interface Settings { muted: boolean; reducedMotion: boolean }

/** Motion follows the system until the player chooses for themselves. */
export function loadSettings(): Settings {
  return {
    muted: load('muted', isBoolean) ?? false,
    reducedMotion: load('reducedMotion', isBoolean)
      ?? matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
}

/** Two buttons, shared by the title screen and the pause menu. */
export function settingsButtons(onChange: (s: Settings) => void = () => {}): HTMLButtonElement[] {
  const make = (key: keyof Settings, label: (on: boolean) => string) => {
    const b = document.createElement('button');
    b.type = 'button';
    const show = () => { b.textContent = label(loadSettings()[key]); };
    onTap(b, () => {
      save(key, !loadSettings()[key]);
      const now = loadSettings();
      audio.muted = now.muted;
      show();
      onChange(now);
    });
    show();
    return b;
  };
  return [
    make('muted', (on) => `Sound: ${on ? 'off' : 'on'}`),
    make('reducedMotion', (on) => `Reduced motion: ${on ? 'on' : 'off'}`),
  ];
}

export type Controls = 'slidestick' | 'fingers' | 'mouse';
const isControls = (v: unknown): v is Controls => v === 'slidestick' || v === 'fingers' || v === 'mouse';

/** What the player chose on a touchscreen. Without one there is only the mouse. */
export const loadControls = (): Controls => load('controls', isControls) ?? 'slidestick';
export const saveControls = (c: Controls): void => save('controls', c);

/** For when a game is waiting for the wrong one. It opens the game again. */
export function otherControls(): HTMLButtonElement {
  const next = loadControls() === 'fingers' ? 'slidestick' : 'fingers';
  return button(next === 'fingers' ? 'Use my fingers' : 'Use a Slidestick', () => {
    saveControls(next);
    dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

/** Beat Deck can look in the music libraries that anybody can upload to, once a grown-up has turned them on. */
export const loadOpenLibraries = (): boolean => load('deck.libraries', isBoolean) ?? false;
export const saveOpenLibraries = (on: boolean): void => save('deck.libraries', on);

export const loadBest = (): number => load('best', isNonNegative) ?? 0;
export const saveBest = (score: number): void => save('best', score);
/** How many levels of Rocket Blaster have been beaten. */
export const loadBeaten = (): number => load('rocketBeaten', isNonNegative) ?? 0;
export const saveBeaten = (levels: number): void => save('rocketBeaten', levels);
/** How far apart the pads must leave to count as a lift, as set in the Touch Lab. */
export const loadLiftGap = (): number => load('spreadMs', isNonNegative) ?? CONFIG.piece.tracker.liftGapMs;
export const saveLiftGap = (ms: number): void => save('spreadMs', ms);
