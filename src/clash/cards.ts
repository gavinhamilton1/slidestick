import { CONFIG } from '../config';
import { guardOf, other, ROSTER, teamOf, type Side } from '../showdown/world';
import { CAST, ERAS } from './cast';
import type { Look } from './look';
import { pictureUrl } from './pictures';
import type { ClashWorld, Reason } from './world';

const STATES: Record<Exclude<Reason, null>, string> = {
  out: 'Out', resting: 'Resting', home: 'On guard', fight: 'Watching',
};

/** One side's four pieces, to choose from and to see how they're doing. */
export class TeamCards {
  readonly el = document.createElement('div');
  private readonly note = document.createElement('p');
  private readonly won = document.createElement('span');
  private readonly cards: { id: number; el: HTMLButtonElement; state: HTMLElement; bar: HTMLElement; left: HTMLElement }[];

  constructor(private readonly side: Side, private readonly look: Look, onPick: (id: number) => void) {
    this.el.className = 'team';
    this.el.dataset.side = String(side);
    const head = document.createElement('header');
    head.innerHTML = `<strong></strong><span>${ERAS[side]}</span>`;
    this.won.className = 'won';
    head.append(this.won, this.note);
    const row = document.createElement('div');
    row.className = 'cards';
    this.cards = teamOf(side).map((id) => {
      const { name } = CAST[id]!, el = document.createElement('button');
      el.type = 'button';
      el.className = 'card';
      el.innerHTML = `<span class="face"><img alt="" draggable="false" /><img class="rest" src="${pictureUrl('resting')}" alt="" draggable="false" /></span>
        <span class="about"><strong>${name}</strong><span class="stats">Attack <b></b></span><em></em><span class="life" title="Defence"><i><i></i></i><b></b></span></span>`;
      const [attack, left] = el.querySelectorAll<HTMLElement>('b');
      attack!.textContent = String(CONFIG.showdown.cards[ROSTER[id]!.kind].attack);
      // Someone else's hand may be down already, and then a tap never becomes a click.
      el.addEventListener('pointerdown', () => onPick(id));
      el.addEventListener('click', (e) => { if (e.detail === 0) onPick(id); }); // from the keyboard
      row.append(el);
      return { id, el, state: el.querySelector('em')!, bar: el.querySelector<HTMLElement>('i i')!, left: left! };
    });
    this.el.append(head, row);
  }

  /** Puts on the side's colour, and goes to its end of the table. */
  dress(): void {
    this.el.dataset.colour = this.look.ink(this.side).key;
    this.el.dataset.seat = String(this.look.seat(this.side));
    this.el.querySelector('strong')!.textContent = this.look.name(this.side);
    for (const { id, el } of this.cards) el.querySelector('img')!.src = this.look.url(`face-${CAST[id]!.art}`);
  }

  /** How many battles this side has won, out of how many it needs. */
  score(won: number, needed: number): void {
    this.won.hidden = needed < 2;
    this.won.innerHTML = Array.from({ length: needed }, (_, i) => `<i data-won="${i < won}"></i>`).join('');
    this.won.setAttribute('role', 'img');
    this.won.setAttribute('aria-label', `${won} of ${needed} battles won`);
  }

  update(world: ClashWorld, chosen: number | null, computer: boolean): void {
    const { sure, fight, energy, over } = world.state;
    const note = over ? '' : fight === this.side ? `Beat the ${CAST[guardOf(other(this.side))]!.name}!` : fight !== null ? `Defend! Vault ${energy[this.side]} of ${CONFIG.clash.vault}` : sure[this.side] ? 'Locked On!' : `Vault ${energy[this.side]} of ${CONFIG.clash.vault}`;
    if (this.note.textContent !== note) this.note.textContent = note;
    this.note.dataset.hot = String(sure[this.side] || fight !== null);
    for (const { id, el, state, bar, left } of this.cards) {
      const why = world.whyNot(id), piece = world.state.pieces[id]!;
      const now = why ?? (chosen === id && !computer ? 'chosen' : 'ready');
      if (el.dataset.state !== now) {
        el.dataset.state = now;
        el.setAttribute('aria-pressed', String(now === 'chosen'));
        state.textContent = why ? (why === 'out' && this.side === 1 ? 'Out of power' : STATES[why]) : '';
      }
      const text = String(piece.defence);
      if (left.textContent !== text) {
        left.textContent = text;
        bar.style.width = `${(100 * piece.defence) / piece.max}%`;
        bar.dataset.low = String(piece.defence <= piece.max / 2);
      }
    }
  }
}
