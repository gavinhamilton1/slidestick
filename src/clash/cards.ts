import { CONFIG } from '../config';
import { other, ROSTER, teamOf, type Side } from '../showdown/world';
import type { Look } from './look';
import { pictureUrl } from './pictures';
import type { ClashWorld } from './world';

/** One side's four pieces, to choose from and to see how they're doing. */
export class TeamCards {
  readonly el = document.createElement('div');
  private readonly set = document.createElement('span');
  private readonly note = document.createElement('p');
  private readonly won = document.createElement('span');
  private readonly cards: { id: number; el: HTMLButtonElement; state: HTMLElement; rest: HTMLElement; bar: HTMLElement; left: HTMLElement; gem: HTMLElement }[];

  constructor(private readonly side: Side, private readonly look: Look, onPick: (id: number) => void) {
    this.el.className = 'team';
    this.el.dataset.side = String(side);
    const head = document.createElement('header');
    head.innerHTML = '<strong></strong>';
    this.won.className = 'won';
    head.append(this.set, this.won, this.note);
    const row = document.createElement('div');
    row.className = 'cards';
    this.cards = teamOf(side).map((id) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'card';
      el.innerHTML = `<span class="face"><img alt="" draggable="false" /><img class="rest" src="${pictureUrl('resting')}" alt="" draggable="false" /><span class="left"></span><i class="gem" hidden></i></span>
        <span class="about"><strong></strong><span class="stats">Attack <b></b></span><em></em><span class="life" title="Defence"><i><i></i></i><b></b></span></span>`;
      const [attack, left] = el.querySelectorAll<HTMLElement>('b');
      attack!.textContent = String(CONFIG.showdown.cards[ROSTER[id]!.kind].attack);
      // Someone else's hand may be down already, and then a tap never becomes a click.
      el.addEventListener('pointerdown', () => onPick(id));
      el.addEventListener('click', (e) => { if (e.detail === 0) onPick(id); }); // from the keyboard
      row.append(el);
      return { id, el, state: el.querySelector('em')!, rest: el.querySelector<HTMLElement>('.left')!, bar: el.querySelector<HTMLElement>('i i')!, left: left!, gem: el.querySelector<HTMLElement>('.gem')! };
    });
    this.el.append(head, row);
  }

  /** Shows the side's figures in its colour. */
  dress(): void {
    this.el.dataset.colour = this.look.ink(this.side).key;
    this.el.querySelector('strong')!.textContent = this.look.name(this.side);
    this.set.textContent = this.look.figures(this.side).name;
    for (const { id, el } of this.cards) {
      el.querySelector('img')!.src = this.look.face(id);
      el.querySelector('strong')!.textContent = this.look.champion(id).name;
    }
  }

  /** How many battles this side has won, out of how many it needs. */
  score(won: number, needed: number): void {
    this.won.hidden = needed < 2;
    this.won.innerHTML = Array.from({ length: needed }, (_, i) => `<i data-won="${i < won}"></i>`).join('');
    this.won.setAttribute('role', 'img');
    this.won.setAttribute('aria-label', `${won} of ${needed} battles won`);
  }

  /** Shows that this side has to tap one of its cards next. */
  ask(on: boolean, still: boolean): void {
    const now = on ? (still ? 'still' : 'pulse') : '';
    if (this.el.dataset.ask !== now) this.el.dataset.ask = now;
  }

  update(world: ClashWorld, chosen: number | null, computer: boolean): void {
    const { blocked, energy, over, rest } = world.state, { vault } = CONFIG.clash, scouted = blocked[other(this.side)] !== null;
    const note = over ? '' : energy.every((n) => n >= vault) ? 'Next hit wins!' : scouted ? 'Scouted!' : `Vault ${energy[this.side]} of ${vault}`;
    if (this.note.textContent !== note) this.note.textContent = note;
    this.note.dataset.hot = String(scouted || energy[this.side] >= vault - 1);
    for (const { id, el, state, rest: count, bar, left, gem } of this.cards) {
      const why = world.whyNot(id), piece = world.state.pieces[id]!;
      const now = why ?? (chosen === id && !computer ? 'chosen' : 'ready');
      if (el.dataset.state !== now) {
        el.dataset.state = now;
        el.setAttribute('aria-pressed', String(now === 'chosen'));
      }
      const says = why === 'out' ? this.look.out(this.side) : why ? this.look.rest(this.side) : '';
      if (state.textContent !== says) state.textContent = says;
      const rounds = why === 'resting' ? String(rest[id]) : '';
      if (count.textContent !== rounds) { count.textContent = rounds; count.title = `${rounds} more to go`; }
      // A crystal shows who still has a crystal shot.
      const shot = world.hasCrystal(id);
      if (gem.hidden === shot) { gem.hidden = !shot; gem.title = 'Can use the crystal once'; }
      const text = String(piece.defence);
      if (left.textContent !== text) {
        left.textContent = text;
        bar.style.width = `${(100 * piece.defence) / piece.max}%`;
        bar.dataset.low = String(piece.defence <= piece.max / 2);
      }
    }
  }
}
