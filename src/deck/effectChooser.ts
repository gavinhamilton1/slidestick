import { button, line, onTap, options } from '../ui/menuParts';
import { EFFECTS, GROUPS, SLOT_NAMES, SLOTS, type Effect, type Slot } from './effects';

let slot: Slot = 'fx1';

/** Fills `box` with everything that the two buttons can do. Tapping one gives it to the button, and lets you hear it. */
export function showEffects(box: HTMLElement, now: Record<Slot, Effect>, pick: (slot: Slot, e: Effect) => void, close: () => void): void {
  const heading = Object.assign(document.createElement('h1'), { textContent: 'Effects buttons' }), list = document.createElement('div');
  list.className = 'effects';
  const buttons = new Map<Effect, HTMLButtonElement>();
  const slots = () => options('Which button', SLOTS, (s) => `${SLOT_NAMES[s]}: ${now[s].name}`, () => slot, (s) => { slot = s; show(); });
  let where = slots();
  const show = () => {
    const fresh = slots(), focused = where.contains(document.activeElement);
    where.replaceWith(fresh);
    where = fresh;
    if (focused) fresh.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
    for (const [e, b] of buttons) b.setAttribute('aria-pressed', String(now[slot] === e));
  };
  for (const [group, title] of Object.entries(GROUPS)) {
    list.append(Object.assign(document.createElement('h2'), { textContent: title }));
    for (const e of EFFECTS) {
      if (e.group !== group) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.append(Object.assign(document.createElement('b'), { textContent: e.name }), Object.assign(document.createElement('span'), { textContent: e.about }));
      onTap(b, () => { pick(slot, e); show(); });
      buttons.set(e, b);
      list.append(b);
    }
  }
  box.replaceChildren(heading, where, line('Pick a button, then tap what you want it to do. The first ones need a record playing before you can hear them.'), list, button('Back to the deck', close));
  show();
}
