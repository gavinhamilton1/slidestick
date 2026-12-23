import { slidestick } from '../piece';
import { canTouch, hasMouse, inputKind, loadScale } from './input';
import { isSetupDone, loadBest, loadControls, saveControls, settingsButtons, type Controls } from './settings';
import { CARE, SAFETY_PAGE } from './care';
import { FINGER_HELP } from './fingerGuide';
import { showInstall } from './pwa';
import { openSetup } from './setup';

export function mountTitle(root: HTMLElement): () => void {
  const best = loadBest();
  const kind = inputKind();
  root.innerHTML = `
    <main class="title">
      <h1><a href="../">Tapbits</a></h1>
      <div class="games">
        <section>
          <h2>Rocket Blaster</h2>
          <p>One player. ${best > 0 ? `Best score ${best.toLocaleString('en')}` : 'Clear the asteroid belt and destroy the station.'}</p>
          <button class="primary" data-go="play" aria-label="Play Rocket Blaster">Play</button>
        </section>
        <section>
          <h2>Puck Duel</h2>
          <p>Two players. Your Slidestick is the goal and the shooter.</p>
          <button class="primary" data-go="duel" aria-label="Play Puck Duel">Play</button>
        </section>
        ${location.protocol === 'file:' ? '' /* it is a page of its own, which needs a web address */ : `<section>
          <h2>Portal Clash</h2>
          <p>One or two players. Charge your champions, fill your vault and take the Time Crystal home.</p>
          <a class="button primary" href="./clash/" aria-label="Play Portal Clash">Play</a>
        </section>`}
      </div>
      <nav class="controls" hidden>
        <button data-controls="slidestick">Slidestick</button>
        <button data-controls="fingers">Fingers</button>
        ${hasMouse() ? '<button data-controls="mouse">Mouse</button>' : ''}
      </nav>
      <p data-help></p>
      <nav>
        <button data-go="setup">Setup</button>
        <button data-go="lab">Touch Lab</button>
        <button data-go="pieces">Piece identifier</button>
      </nav>
      <nav data-settings></nav>
      <div data-install></div>
    </main>`;
  root.querySelector('[data-settings]')!.append(...settingsButtons());
  showInstall(root.querySelector<HTMLElement>('[data-install]')!);

  // Without a touchscreen there is only the mouse, so there is nothing to choose.
  root.querySelector<HTMLElement>('.controls')!.hidden = !canTouch();
  const help = root.querySelector<HTMLElement>('[data-help]')!;
  const now = kind === 'sim' ? 'mouse' : loadControls();
  for (const b of root.querySelectorAll<HTMLElement>('[data-controls]')) {
    b.setAttribute('aria-pressed', String(b.dataset.controls === now));
    b.addEventListener('click', () => {
      saveControls(b.dataset.controls as Controls);
      mountTitle(root);
    });
  }
  if (now === 'mouse') {
    help.textContent = 'Play with your mouse and keyboard.'
      + (canTouch() ? '' : ' To use a Slidestick or your fingers, open this page on a tablet.');
  } else if (now === 'fingers') {
    const apple = /iPad|Macintosh/.test(navigator.userAgent);
    help.textContent = FINGER_HELP
      + (apple ? ' Turn off Four & Five Finger Gestures in your iPad settings first.' : '');
  } else {
    const more = document.createElement('a');
    more.href = SAFETY_PAGE;
    more.textContent = 'Safety notes';
    help.replaceChildren(`${CARE} `, more);
  }

  for (const b of root.querySelectorAll<HTMLElement>('[data-go]')) {
    b.addEventListener('click', () => {
      const go = b.dataset.go!;
      // With a Slidestick the screen has to be measured before the first game.
      const ready = kind === 'sim' ? isSetupDone(kind) || go !== 'play'
        : now === 'fingers' || loadScale(kind, slidestick).calibrated;
      if (go === 'setup' || (go !== 'lab' && go !== 'pieces' && !ready)) openSetup(go === 'setup' ? '#play' : `#${go}`);
      else location.hash = `#${go}`;
    });
  }
  return () => {};
}
