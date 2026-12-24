import './catalogue.css';
import logo from '../../site/img/logo.webp';
import camp from '../../site/img/poster-boot-camp.webp';
import deck from '../../site/img/poster-beat-deck.webp';
import clash from '../../site/img/poster-portal-clash.webp';
import duel from '../../site/img/poster-puck-duel.webp';
import rocket from '../../site/img/poster-rocket-blaster.webp';
import street from '../../site/img/poster-street-shift.webp';
import { CARE, SAFETY_PAGE } from './care';
import { FINGER_HELP } from './fingerGuide';
import { canTouch, hasMouse } from './input';
import { options } from './menuParts';
import { showInstall } from './pwa';
import { loadSquad, saveSquad, SET_NAMES, SETS, SQUAD_NAMES, SQUADS } from './squads';
import { loadOpenLibraries, loadBest, loadControls, saveOpenLibraries, saveControls, settingsButtons, type Controls } from './settings';

const TEETH = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="-2.6" y="-11" width="5.2" height="6" rx="1.2" transform="rotate(${a})"/>`).join('');
const GEAR = `<svg viewBox="-12 -12 24 24" aria-hidden="true"><g fill="currentColor">${TEETH}</g><circle r="5.6" fill="none" stroke="currentColor" stroke-width="4.4"/></svg>`;

const card = (name: string, poster: string, href: string, players: string, extra = '') => `
  <li><a href="${href}" aria-label="Play ${name}">
    <img src="${poster}" width="720" height="960" alt="" />
    <span><b>${players}</b>${extra}</span>
  </a></li>`;

/** The games to choose from, with everything else behind the gear. */
export function mountTitle(root: HTMLElement): () => void {
  const best = loadBest(), touch = canTouch();
  root.innerHTML = `
    <main class="catalogue">
      <header>
        <h1><a href="../"><img src="${logo}" width="720" height="371" alt="Tapbits" /></a></h1>
        <button type="button" class="gear" aria-label="Settings" title="Settings">${GEAR}</button>
      </header>
      <ul class="posters">
        ${card('Rocket Blaster', rocket, '#play', '1 player', best > 0 ? `Best score ${best.toLocaleString('en')}` : '')}
        ${card('Puck Duel', duel, '#duel', '1 or 2 players')}
        ${location.protocol === 'file:' ? '' /* they are pages of their own, which need a web address */
    : card('Portal Clash', clash, './clash/', '1 or 2 players') + card('Beat Deck', deck, './deck/', '1 player') + card('Street Shift', street, './drive/', '1 player') + card('Boot Camp', camp, './camp/', '1 player')}
      </ul>
      <dialog class="settings" aria-labelledby="settings-title">
        <header>
          <h2 id="settings-title">Settings</h2>
          <button type="button" class="close" aria-label="Close">✕</button>
        </header>
        <fieldset ${touch ? '' : 'hidden'}>
          <legend>Play with</legend>
          <div class="row">
            <button type="button" data-controls="slidestick">Slidebit</button>
            <button type="button" data-controls="fingers">Fingers</button>
            ${hasMouse() ? '<button type="button" data-controls="mouse">Mouse</button>' : ''}
          </div>
        </fieldset>
        <p data-help></p>
        <div data-squads></div>
        <p>Squadbits are figures that twist onto A and B bases, and this tells the games which figures are on yours.</p>
        <div class="row" data-settings></div>
        <div data-libraries></div>
        <p>This is one for a grown-up. It adds Audius and the netlabels on the Internet Archive to the music in Beat Deck, so what you type goes to audius.co or archive.org and the music comes from there. I leave out tracks that say they are explicit, but not all of them do.</p>
        <a class="button" href="#pieces">Piece identifier</a>
        <div data-install></div>
      </dialog>
    </main>`;
  const dialog = root.querySelector('dialog')!;
  root.querySelector('.gear')!.addEventListener('click', () => dialog.showModal());
  dialog.querySelector('.close')!.addEventListener('click', () => dialog.close());
  // Anywhere outside the box counts as the dialog itself.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.querySelector('[data-settings]')!.append(...settingsButtons());
  dialog.querySelector('[data-squads]')!.append(...SQUADS.map((squad) =>
    options(SQUAD_NAMES[squad], SETS, (v) => SET_NAMES[v], () => loadSquad(squad), (v) => saveSquad(squad, v))));
  dialog.querySelector('[data-libraries]')!.append(options('More online music for Beat Deck', ['off', 'on'], (v) => (v === 'on' ? 'On' : 'Off'), () => (loadOpenLibraries() ? 'on' : 'off'), (v) => saveOpenLibraries(v === 'on')));
  showInstall(dialog.querySelector<HTMLElement>('[data-install]')!);

  const help = dialog.querySelector<HTMLElement>('[data-help]')!;
  const choices = dialog.querySelectorAll<HTMLElement>('[data-controls]');
  function showControls(): void {
    // Without a touchscreen there is only the mouse, so there is nothing to choose.
    const now = touch ? loadControls() : 'mouse';
    for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.controls === now));
    const gestures = /iPad|Macintosh/.test(navigator.userAgent)
      ? ' Turn off Four & Five Finger Gestures in your iPad settings too, or it can take your touches for one.' : '';
    if (now === 'mouse') {
      help.textContent = `Play with your mouse and keyboard.${touch ? '' : ' To use a Slidebit or your fingers, open this page on a tablet.'}`;
    } else if (now === 'fingers') {
      help.textContent = FINGER_HELP + gestures;
    } else {
      const more = document.createElement('a');
      more.href = SAFETY_PAGE;
      more.textContent = 'Safety notes';
      help.replaceChildren(`${CARE}${gestures} `, more);
    }
  }
  for (const b of choices) {
    b.addEventListener('click', () => {
      saveControls(b.dataset.controls as Controls);
      showControls();
    });
  }
  showControls();
  return () => {};
}
