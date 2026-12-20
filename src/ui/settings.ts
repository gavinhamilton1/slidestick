import { CONFIG } from '../config';
import { audio } from '../game/audio';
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
    b.addEventListener('click', () => {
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

export const isSetupDone = (kind: string): boolean => load(`setupDone.${kind}`, isBoolean) ?? false;
export const markSetupDone = (kind: string): void => save(`setupDone.${kind}`, true);

export const loadBest = (): number => load('best', isNonNegative) ?? 0;
export const saveBest = (score: number): void => save('best', score);
/** How far apart the pads must leave to count as a lift, as set in the Touch Lab. */
export const loadLiftGap = (): number => load('spreadMs', isNonNegative) ?? CONFIG.piece.tracker.liftGapMs;
export const saveLiftGap = (ms: number): void => save('spreadMs', ms);
