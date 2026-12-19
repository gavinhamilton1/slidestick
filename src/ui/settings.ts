import { audio } from '../game/audio';
import { PROFILES, v4, type PieceProfile } from '../piece';
import { isNonNegative, isString, load, save } from './storage';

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

export type Controls = 'slidestick' | 'fingers';
const isControls = (v: unknown): v is Controls => v === 'slidestick' || v === 'fingers';

/** On a touchscreen you can play with a Slidestick or a bare hand. */
export const loadControls = (kind: string): Controls =>
  (kind === 'touch' ? load('controls', isControls) : null) ?? 'slidestick';
export const saveControls = (c: Controls): void => save('controls', c);

/** The game needs a trigger, so it defaults to v4. The Touch Lab keeps its own choice. */
export function loadGameProfile(): PieceProfile {
  return PROFILES[load('gameProfile', isString) ?? ''] ?? v4;
}
export const saveGameProfile = (p: PieceProfile): void => save('gameProfile', p.id);

export const isSetupDone = (kind: string): boolean => load(`setupDone.${kind}`, isBoolean) ?? false;
export const markSetupDone = (kind: string): void => save(`setupDone.${kind}`, true);

export const loadBest = (): number => load('best', isNonNegative) ?? 0;
export const saveBest = (score: number): void => save('best', score);
export const loadLiftGap = (fallback: number): number => load('liftGapMs', isNonNegative) ?? fallback;
