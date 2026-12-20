import { load } from './storage';

/** The pieces that the match menus are made from. */

/** A saved choice, or the default if it is missing or no longer offered. */
export function choice<T>(key: string, options: readonly T[], fallback: T): T {
  return load(key, (v): v is T => options.includes(v as T)) ?? fallback;
}

export function button(text: string, run: () => void, primary = false): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  if (primary) b.className = 'primary';
  b.addEventListener('click', run);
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
