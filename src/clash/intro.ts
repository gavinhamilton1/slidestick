import { CONFIG } from '../config';
import { other, teamOf, ROSTER, type Kind, type Side } from './pieces';
import { ABOUT, type Champion } from './cast';
import type { Look } from './look';
import type { Over } from './world';

/** The card that opens the game and shows how to play, made from the game's own pictures. */

const CARDS = CONFIG.clash.cards;
const picture = (look: Look) => (name: string, style: string, side: Side = 0) => `<img src="${look.url(name, side)}" alt="" draggable="false" style="${style}" />`;
const flip = 'transform:scaleX(-1)';

/** What the players are holding, which can be one of each. */
export type Hands = 'mouse' | 'figures' | 'fingers' | 'both';
const HOLD: Record<Hands, string> = {
  mouse: 'Choose a card, then press and hold one of your boxes until the ring is full.',
  figures: 'Both hold a piece in one of your boxes until your ring is full.',
  fingers: 'Tap one of your cards, then hold a finger in one of your boxes until the ring is full.',
  both: 'Hold a piece in one of your boxes until the ring is full. With fingers, tap a card and then hold a finger there.',
};

/** Both sides can have the same figures, and then one name is enough. */
const names = (a: string, b: string, the = '') => (a === b ? the + a : `${the}${a} and ${the}${b}`);

const steps = (look: Look, hands: Hands, img = picture(look), key = look.ink(0).key): { title: string; text: string; art: string }[] => {
  const [ours, theirs] = [look.figures(0).cast, look.figures(1).cast];
  /** One side's champion, looking at the other side. */
  const who = ({ art, face }: Champion, side: Side, style: string) => img(art, `${style}${face === (side === 0 ? 1 : -1) ? '' : `;${flip}`}`, side);
  const { type } = ours.dragon.weapon, ink = `#${look.ink(0).bright.toString(16)}`;
  // Lasers are drawn as they go, so they have no picture.
  const shot = type === 'beam' ? `<i style="left:36%;top:44%;width:34%;height:7%;border-radius:9px;background:#fff;box-shadow:0 0 5px 3px ${ink}"></i>` : img(type, `left:${type === 'fire' ? 38 : 44}%;top:26%;width:${type === 'fire' ? 38 : 28}%`);
  return [
  {
    title: 'Hold to charge',
    text: HOLD[hands],
    art: `${img(`slab-${key}-2`, 'left:27%;top:8%;height:88%')}<svg viewBox="0 0 100 100" style="left:23%;top:0;height:100%"><circle cx="50" cy="50" r="44" fill="none" stroke="#10123e" stroke-width="10"/><circle cx="50" cy="50" r="44" fill="none" stroke="${ink}" stroke-width="6" stroke-dasharray="200 300" transform="rotate(-90 50 50)" stroke-linecap="round"/></svg>${who(ours.knight, 0, 'left:35%;top:4%;height:84%')}`,
  },
  {
    title: 'Fire!',
    text: 'The champions take turns to fire. Each shot goes through the Time Crystal and out to one of the other side’s boxes, picked by luck.',
    art: `${who(ours.dragon, 0, 'left:-2%;bottom:2%;height:80%')}${shot}${who(theirs.dragon, 1, 'right:-2%;bottom:2%;height:84%')}`,
  },
  {
    title: 'Crystal shot!',
    text: 'A piece with a crystal on its card can go on the crystal once a battle. It fires at all three boxes with half the power, so it always hits! Its marker shows which box it’s playing from. A shot there hits it, for half the damage.',
    art: `${img('portal', 'left:6%;top:-14%;height:128%;opacity:.8')}${img('crystal', 'left:18%;top:4%;height:84%')}${who(ours.dragon, 0, 'left:10%;bottom:0;height:66%')}<svg viewBox="0 0 170 100" style="left:0;top:0;width:100%">${[14, 50, 86].map((y) => `<path d="M62 46L134 ${y}" stroke="${ink}" stroke-width="7" stroke-linecap="round" opacity=".55"/><path d="M62 46L134 ${y}" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`).join('')}</svg>${[1, 2, 3].map((n) => img(`slab-${look.ink(1).key}-${n}`, `right:2%;top:${(n - 1) * 33}%;height:34%`)).join('')}`,
  },
  {
    title: 'Fill your vault',
    text: `A hit takes your attack off their defence and puts energy in your vault.`,
    art: `${img('hit', 'left:26%;top:-6%;height:74%')}${img(`energy-${key}-3`, 'left:22%;bottom:4%;width:66%')}${img(look.vault(0), 'left:2%;bottom:0;height:44%')}`,
  },
  {
    title: 'Win the crystal',
    text: `The first to fill their vault with ${CONFIG.clash.vault} hits takes the Time Crystal. If both fill together, the next hit wins!`,
    art: `${img('portal', 'left:20%;top:-14%;height:128%;opacity:.8')}${img('crystal', 'left:36%;top:4%;height:84%')}${who(theirs.guard, 1, 'right:-2%;bottom:0;height:62%')}${who(ours.scout, 0, 'left:0;bottom:0;height:78%')}`,
  }];
};

const KINDS: readonly Kind[] = ['dragon', 'knight', 'scout', 'guard'];

export function introCard(look: Look, hands: Hands): HTMLElement[] {
  const how = document.createElement('ol');
  how.className = 'how';
  how.innerHTML = steps(look, hands).map(({ title, text, art }, i) =>
    `<li><div class="scene">${art}</div><h2>${i + 1}. ${title}</h2><p>${text}</p></li>`).join('');
  const cast = document.createElement('ul');
  cast.className = 'cast';
  cast.innerHTML = KINDS.map((kind) => {
    const pair = ([0, 1] as const).map((side) => teamOf(side).find((id) => ROSTER[id]!.kind === kind)!), [a, b] = pair.map((id) => look.champion(id).name);
    return `<li>
    <span>${pair.map((id, side) => `<img data-colour="${look.ink(side as Side).key}" src="${look.face(id)}" alt="" />`).join('')}</span>
    <div><h2>${names(a!, b!)}</h2><p>Attack <b>${CARDS[kind].attack}</b>, defence <b>${CARDS[kind].defence}</b>. ${ABOUT[kind]}</p></div></li>`;
  }).join('');
  const rest = document.createElement('p');
  rest.className = 'rest-note';
  const big = names(look.figures(0).cast.dragon.name, look.figures(1).cast.dragon.name, 'the ');
  rest.textContent = `Every piece rests for a round after it plays, but ${big} ${big.includes(' and ') ? 'need' : 'needs'} ${CONFIG.clash.rest.dragon}.`;
  return [how, cast, rest];
}

/** What to say at the end of a battle, and of the whole match. */
export function overText({ winner, why }: Over, look: Look, match: boolean, needed: number): { title: string; text: string } {
  if (winner === null) return { title: 'A draw!', text: `Both teams were knocked out at the same moment.` };
  const them = other(winner);
  return {
    title: `${look.name(winner)} wins${needed > 1 ? (match ? ' the match' : ' this battle') : ''}!`,
    text: why === 'crystal' ? `${look.name(winner)} filled the vault and took the Time Crystal home.`
      : `Everyone on ${look.name(them)} was knocked out.`,
  };
}
