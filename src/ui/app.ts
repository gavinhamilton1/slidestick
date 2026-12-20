import { audio } from '../game/audio';
import { mountDuel } from './duel';
import { mountEmber } from './ember';
import { mountPieces } from './pieces';
import { mountPlay } from './play';
import { loadSettings } from './settings';
import { mountSetup } from './setup';
import { mountTitle } from './title';
import { mountTouchLab } from './touchLab';

const SCREENS: Record<string, (root: HTMLElement) => () => void> = {
  '#lab': mountTouchLab, '#setup': mountSetup, '#play': mountPlay,
  '#duel': mountDuel, '#ember': mountEmber, '#pieces': mountPieces,
};

/** Screens are chosen by the URL hash, so the Touch Lab can be opened directly. */
export function startApp(root: HTMLElement): void {
  let unmount = () => {};
  const show = () => {
    unmount();
    root.replaceChildren();
    unmount = (SCREENS[location.hash] ?? mountTitle)(root);
  };
  audio.muted = loadSettings().muted;
  for (const type of ['click', 'keydown', 'touchend']) {
    window.addEventListener(type, () => audio.unlock(), { capture: true, passive: true });
  }
  window.addEventListener('hashchange', show);
  show();
}
