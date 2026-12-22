import { CONFIG } from '../config';
import { ICON_PATHS, SIDE_COLOURS } from '../ember/render';
import { KIND_NAMES, type Kind } from '../showdown/world';
import type { InputKind } from './input';

/**
 * The card that opens Showdown and shows how to play. The pictures are drawn
 * here with the game's own symbols, and the numbers come from the config.
 */

const S = CONFIG.showdown;
const [TEAL, ORANGE] = SIDE_COLOURS;
const INK = '#10123e', LIME = '#d2f632', PINK = '#f5306f', GOLD = '#ffd166', BOX = '#1b2550';

const icon = (kind: Kind, x: number, y: number, size: number, colour: string, outline = 3) =>
  `<g transform="translate(${x} ${y}) scale(${size / 24})">
    <path d="${ICON_PATHS[kind]}" fill="${colour}" fill-rule="evenodd" stroke="${INK}" stroke-width="${outline}"
      stroke-linejoin="round" paint-order="stroke"/></g>`;

const box = (x: number, y: number, colour: string, lit = false) =>
  `<rect x="${x}" y="${y}" width="32" height="32" rx="7" fill="${lit ? '#2b3a78' : BOX}" stroke="${colour}"
    stroke-width="${lit ? 4 : 2}" opacity="${lit ? 1 : 0.6}"/>`;

const line = (d: string, colour: string, width: number, faint = false) => faint
  ? `<path d="${d}" fill="none" stroke="${colour}" stroke-width="2" stroke-linecap="round" opacity="0.4"/>`
  : `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width + 6}" stroke-linecap="round"/>
     <path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round"/>`;

const gem = (x: number, y: number, r: number, colour: string) =>
  `<g transform="translate(${x} ${y}) scale(${r})" stroke="${INK}" stroke-linejoin="round">
    <path d="M0 -1 L.75 -.25 L.45 1 H-.45 L-.75 -.25 Z" fill="${colour}" stroke-width=".22"/>
    <path d="M0 -.72 L.22 -.2 L0 .72 L-.22 -.2 Z" fill="#fff" stroke="none" opacity=".55"/></g>`;

const burst = (x: number, y: number, r: number, colour: string) => {
  const points = Array.from({ length: 20 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2, k = i % 2 ? r * 0.66 : r;
    return `${(x + Math.cos(a) * k).toFixed(1)},${(y + Math.sin(a) * k).toFixed(1)}`;
  });
  return `<polygon points="${points.join(' ')}" fill="${colour}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
};

const ROWS = [6, 44, 82];
const boxes = (teal: number, orange: number) => ROWS.map((y, i) =>
  box(10, y, TEAL, i === teal) + box(158, y, ORANGE, i === orange)).join('');
const picture = (inside: string) => `<svg viewBox="0 0 200 120" aria-hidden="true">${inside}</svg>`;

/** A hand's worth of finger, pressing down on a piece. */
const finger = (x: number, y: number, flip: boolean) =>
  `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1) rotate(-38)">
    <rect x="-8" y="0" width="16" height="44" rx="8" fill="#ffd9b8" stroke="${INK}" stroke-width="4"/>
    <path d="M-3.5 5 Q0 2.5 3.5 5 V10 H-3.5 Z" fill="#fff" opacity=".75"/></g>`;

const PICTURES = [
  picture(boxes(1, 0) + icon('dragon', 26, 60, 24, TEAL) + icon('hero', 174, 22, 24, ORANGE)
    + finger(40, 66, false) + finger(160, 28, true)),
  picture(line('M44 22 C90 22 100 100 156 98', TEAL, 4, true) + line('M44 98 C90 98 110 60 156 60', TEAL, 4, true)
    + line('M156 60 C110 20 90 40 44 22', ORANGE, 4, true) + line('M156 22 C120 100 80 110 44 98', ORANGE, 5)
    + line('M44 60 C80 -10 105 95 150 26', TEAL, 6)
    + boxes(1, 0) + icon('dragon', 26, 60, 24, TEAL) + icon('hero', 174, 22, 24, ORANGE)),
  picture(burst(152, 44, 38, PINK) + icon('hero', 152, 44, 36, ORANGE)
    + `<text x="100" y="42" text-anchor="middle" class="big">−${S.cards.dragon.attack}</text>`
    + icon('dragon', 46, 44, 44, TEAL)
    + Array.from({ length: S.steps }, (_, i) => `<circle cx="${24 + i * 32}" cy="100" r="${i === 1 ? 10 : 6}"
        fill="${i === 1 ? TEAL : '#4a5794'}" stroke="${INK}" stroke-width="3"/>`).join('')
    + line('M28 88 Q40 72 52 86', LIME, 4) + gem(182, 98, 14, ORANGE)),
  picture(`<g stroke="${GOLD}" stroke-width="5" stroke-linecap="round" opacity=".8">
      <path d="M144 8 V-2 M106 26 L98 18 M182 26 L190 18 M98 62 H88 M190 62 H200"/></g>`
    + gem(144, 58, 44, ORANGE) + icon('guard', 122, 76, 52, '#ffb066') + icon('dragon', 48, 62, 58, TEAL)),
];

const STEPS: readonly { title: string; text: (kind: InputKind) => string }[] = [
  {
    title: 'Hold out a piece',
    text: (kind) => (kind === 'touch'
      ? 'Both players hold a printed piece in one of their boxes at the same time, or tap a card and hold a finger there.'
      : 'Choose a piece from your cards, then click one of your boxes. Nothing starts until both players have picked.'),
  },
  {
    title: 'Watch the lines',
    text: () => 'Every box sends a line to a random box on the other side. If yours ends on their piece, you hit it.',
  },
  {
    title: 'Hit to move up',
    text: () => 'Your attack comes off their defence, and at 0 they are out. Each hit also takes your piece a step towards their crystal.',
  },
  {
    title: 'Take the crystal',
    text: () => `After ${S.steps} steps your piece fights their Guard, and beating it wins the game. Knocking out the whole team wins too.`,
  },
];

const TEAM: readonly { kind: Kind; text: string }[] = [
  { kind: 'dragon', text: 'Hits the hardest.' },
  { kind: 'hero', text: 'Good at attack and defence.' },
  { kind: 'scout', text: 'Makes your next line hit, but can’t go two rounds running.' },
  { kind: 'guard', text: 'Stays home until everyone else is out.' },
];

function make(tag: string, className: string, html: string): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.innerHTML = html;
  return el;
}

/** The title, with the two sides squaring up. */
export function introBanner(): HTMLElement {
  const streak = (x: number, y: number, length: number, colour: string) =>
    `<path d="M${x} ${y} l${length} -5 v10 Z" fill="${colour}"/>`;
  const art = (kind: Kind, colour: string, streaks: string) =>
    `<svg viewBox="0 0 150 100" aria-hidden="true">${streaks}${icon(kind, 100, 50, 82, colour, 4)}</svg>`;
  return make('div', 'banner', `
    ${art('dragon', TEAL, streak(0, 28, 62, LIME) + streak(12, 50, 60, PINK) + streak(2, 74, 74, LIME))}
    <div><h1>Showdown</h1><p>Race to take the other side’s crystal</p></div>
    ${art('hero', ORANGE, streak(6, 28, 76, LIME) + streak(0, 50, 84, PINK) + streak(14, 74, 70, LIME))}`);
}

/** How to play, in four pictures. */
export function introSteps(kind: InputKind): HTMLElement {
  return make('ol', 'steps', STEPS.map((s, i) => `<li>${PICTURES[i]}<h2>${i + 1}. ${s.title}</h2><p>${s.text(kind)}</p></li>`).join(''));
}

/** Who is on each team and what they are good for. */
export function introTeam(): HTMLElement {
  return make('ul', 'fighters', TEAM.map(({ kind, text }) => `<li>
    <svg viewBox="-16 -15 32 30" aria-hidden="true">${icon(kind, 0, 0, 24, LIME)}</svg>
    <div><h2>${KIND_NAMES[kind]}</h2><p class="stats"><span>Attack <b>${S.cards[kind].attack}</b></span> <span>Defence <b>${S.cards[kind].defence}</b></span></p>
    <p>${text}</p></div></li>`).join(''));
}
