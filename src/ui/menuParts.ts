import { CONFIG } from '../config';
import { load } from './storage';

const TAP_PX = CONFIG.pause.tapPx;

/** The pieces that the match menus are made from. */

/** A saved choice, or the default if it is missing or no longer offered. */
export function choice<T>(key: string, options: readonly T[], fallback: T): T {
  return load(key, (v): v is T => options.includes(v as T)) ?? fallback;
}

/**
 * Runs something when a button is tapped, clicked or chosen with the keyboard.
 *
 * Browsers only make a click out of a tap when nothing else is touching the
 * screen, and in these games the other hand is often holding a piece. So this
 * listens to the touch itself.
 */
export function onTap(b: HTMLElement, run: () => void): void {
  const from = new Map<number, { x: number; y: number }>();
  b.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) from.set(t.identifier, { x: t.clientX, y: t.clientY });
  }, { passive: true });
  b.addEventListener('touchcancel', () => from.clear());
  b.addEventListener('touchend', (e) => {
    for (const t of e.changedTouches) {
      const at = from.get(t.identifier);
      from.delete(t.identifier);
      if (!at || !e.cancelable || Math.hypot(t.clientX - at.x, t.clientY - at.y) > TAP_PX) continue; // scrolling, or a change of mind
      e.preventDefault(); // or a click would follow it
      if (!b.matches(':disabled')) run();
    }
  });
  b.addEventListener('click', run);
}

/** The button in the corner that stops a game. The Escape key does the same. */
export function pauseButton(run: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pause';
  b.title = 'Pause';
  b.setAttribute('aria-label', 'Pause');
  onTap(b, run);
  return b;
}

export function button(text: string, run: () => void, primary = false): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  if (primary) b.className = 'primary';
  onTap(b, run);
  return b;
}

export function line(text: string): HTMLParagraphElement {
  const p = document.createElement('p');
  p.textContent = text;
  return p;
}

export function options<T extends string | number>(
  title: string, values: readonly T[], label: (v: T) => string, get: () => T, set: (v: T) => void,
): HTMLFieldSetElement {
  const box = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = title;
  const buttons = values.map((v) => {
    const b = button(label(v), () => { set(v); refresh(); });
    return { v, b };
  });
  const refresh = () => {
    for (const { v, b } of buttons) b.setAttribute('aria-pressed', String(v === get()));
  };
  refresh();
  const row = document.createElement('div');
  row.className = 'row';
  row.append(...buttons.map(({ b }) => b));
  box.append(legend, row);
  return box;
}
