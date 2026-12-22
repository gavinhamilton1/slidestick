import { CONFIG } from '../config';
import { other, type Kind } from '../showdown/world';
import { CAST } from './cast';
import type { Look } from './look';
import type { Over } from './world';

/** The card that opens the game and shows how to play, made from the game's own pictures. */

const CARDS = CONFIG.showdown.cards;
const picture = (look: Look) => (name: string, style: string) => `<img src="${look.url(name)}" alt="" draggable="false" style="${style}" />`;

/** What the players are holding, which can be one of each. */
export type Hands = 'mouse' | 'figures' | 'fingers' | 'both';
const HOLD: Record<Hands, string> = {
  mouse: 'Choose a card, then press and hold one of your boxes until the ring is full.',
  figures: 'Both hold a piece in one of your boxes until your ring is full.',
  fingers: 'Tap one of your cards, then hold a finger in one of your boxes until the ring is full.',
  both: 'Hold a piece in one of your boxes until the ring is full. With fingers, tap a card and then hold a finger there.',
};

const steps = (look: Look, hands: Hands, img = picture(look), key = look.ink(0).key): { title: string; text: string; art: string }[] => [
  {
    title: 'Hold to charge',
    text: HOLD[hands],
    art: `${img(`slab-${key}-2`, 'left:27%;top:8%;height:88%')}<svg viewBox="0 0 100 100" style="left:23%;top:0;height:100%"><circle cx="50" cy="50" r="44" fill="none" stroke="#10123e" stroke-width="10"/><circle cx="50" cy="50" r="44" fill="none" stroke="${look.swapped ? '#ffb457' : '#7ff0f5'}" stroke-width="6" stroke-dasharray="200 300" transform="rotate(-90 50 50)" stroke-linecap="round"/></svg>${img('hero', 'left:35%;top:4%;height:84%')}`,
  },
  {
    title: 'Fire!',
    text: 'The champions take turns to fire. Each shot goes through the Time Crystal and out to one of the other side’s boxes, picked by luck.',
    art: `${img('dragon', 'left:-2%;bottom:2%;height:80%')}${img('fire', 'left:38%;top:26%;width:38%')}${img('drone', 'right:-2%;bottom:2%;height:84%;transform:scaleX(-1)')}`,
  },
  {
    title: 'Fill your vault',
    text: `A hit takes your attack off their defence and puts energy in your vault.`,
    art: `${img('hit', 'left:26%;top:-6%;height:74%')}${img(`energy-${key}-3`, 'left:22%;bottom:4%;width:66%')}${img('vault-teal', 'left:2%;bottom:0;height:44%')}`,
  },
  {
    title: 'Win the crystal',
    text: `The first to fill their vault with ${CONFIG.clash.vault} hits takes the Time Crystal. If both fill together, the next hit wins!`,
    art: `${img('portal', 'left:20%;top:-14%;height:128%;opacity:.8')}${img('crystal', 'left:36%;top:4%;height:84%')}${img('blocker', 'right:-2%;bottom:0;height:62%')}${img('scout', 'left:0;bottom:0;height:78%')}`,
  },
];

const KINDS: readonly [Kind, number, number][] = [['dragon', 0, 6], ['hero', 2, 7], ['scout', 3, 4], ['guard', 1, 5]];

export function introCard(look: Look, hands: Hands): HTMLElement[] {
  const how = document.createElement('ol');
  how.className = 'how';
  how.innerHTML = steps(look, hands).map(({ title, text, art }, i) =>
    `<li><div class="scene">${art}</div><h2>${i + 1}. ${title}</h2><p>${text}</p></li>`).join('');
  const cast = document.createElement('ul');
  cast.className = 'cast';
  cast.innerHTML = KINDS.map(([kind, teal, orange]) => `<li>
    <span>${[teal, orange].map((id) => `<img data-colour="${look.ink(id < 4 ? 0 : 1).key}" src="${look.url(`face-${CAST[id]!.art}`)}" alt="" />`).join('')}</span>
    <div><h2>${CAST[teal]!.name} and ${CAST[orange]!.name}</h2><p>Attack <b>${CARDS[kind].attack}</b>, defence <b>${CARDS[kind].defence}</b>. ${CAST[teal]!.about}</p></div></li>`).join('');
  const rest = document.createElement('p');
  rest.className = 'rest-note';
  rest.textContent = `Every piece rests for a round after it plays, but the Dragon and the Drone need ${CONFIG.clash.rest.dragon}.`;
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
