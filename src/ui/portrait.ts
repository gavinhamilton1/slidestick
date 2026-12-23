import { CONFIG } from '../config';
import { canTouch, hasMouse } from './input';

const P = CONFIG.portrait;

/** How wide to make an upright play area in a window, in px. */
export function portraitWidth(w: number, h: number): number {
  // An unfolded phone is almost square, so its toolbars can make it look sideways.
  return w > h * P.squareRatio ? Math.round(h * P.aspect) : Math.min(w, h);
}

export interface Portrait {
  /** A tablet is being held sideways, so the game should wait. */
  sideways(): boolean;
  /** Fit the stage to the window. Call this before measuring anything on it. */
  fit(): void;
  dispose(): void;
}

type Lockable = ScreenOrientation & { lock?: (to: string) => Promise<void> };

/**
 * Keeps a game upright. A computer gets a tall play area in the middle of the
 * window. A tablet uses its whole screen, and asks to be turned if it is held
 * sideways, because most browsers don't let a page lock it.
 */
export function keepPortrait(stage: HTMLElement, quit = () => { location.hash = ''; }): Portrait {
  const cover = document.createElement('div');
  cover.className = 'turn';
  cover.hidden = true;
  cover.innerHTML = '<div class="device"></div><p>Turn your screen upright</p><button type="button">Quit</button>';
  cover.querySelector('button')!.addEventListener('click', quit);
  stage.append(cover);
  stage.classList.add('portrait');

  const tablet = canTouch() && !hasMouse();
  const isSideways = () => tablet && window.innerWidth > window.innerHeight * P.squareRatio;
  const fit = () => {
    const box = stage.parentElement!;
    stage.style.width = `${portraitWidth(box.clientWidth, box.clientHeight)}px`;
    cover.hidden = !isSideways();
  };
  fit();

  // Works for the installed app on some Android devices, and nowhere else.
  const orientation = screen.orientation as Lockable | undefined;
  orientation?.lock?.('portrait')?.catch(() => {});

  return {
    sideways: isSideways,
    fit,
    dispose: () => { try { orientation?.unlock(); } catch { /* it was never locked */ } },
  };
}
