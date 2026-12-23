import { audio } from '../game/audio';
import { mountDeckTest } from './deckTest';
import { mountDuel } from './duel';
import { mountLinkTest } from './linkTest';
import { mountPieces } from './pieces';
import { mountPlay } from './play';
import { loadSettings } from './settings';
import { mountTitle } from './title';
import { mountTouchLab } from './touchLab';

const SCREENS: Record<string, (root: HTMLElement) => () => void> = {
  '#lab': mountTouchLab, '#play': mountPlay,
  '#duel': mountDuel, '#pieces': mountPieces,
  '#deck': mountDeckTest,
  '#link': mountLinkTest, // or #link=CODE to join straight away
};

/** Screens are chosen by the URL hash, so the Touch Lab can be opened directly. */
export function startApp(root: HTMLElement): void {
  let unmount = () => {};
  const show = () => {
    unmount();
    root.replaceChildren();
    unmount = (SCREENS[location.hash.split('=')[0]!] ?? mountTitle)(root);
  };
  audio.muted = loadSettings().muted;
  for (const type of ['click', 'keydown', 'touchend']) {
    window.addEventListener(type, () => audio.unlock(), { capture: true, passive: true });
  }
  window.addEventListener('hashchange', show);
  show();
}
