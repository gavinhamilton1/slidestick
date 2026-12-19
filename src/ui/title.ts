import { v4 } from '../piece';
import { inputKind, loadScale } from './input';
import { isSetupDone, loadBest, loadControls, saveControls, settingsButtons } from './settings';
import { CARE, SAFETY_PAGE } from './care';
import { FINGER_HELP } from './fingerGuide';
import { openSetup } from './setup';

export function mountTitle(root: HTMLElement): () => void {
  const best = loadBest();
  const kind = inputKind();
  root.innerHTML = `
    <main class="title">
      <h1><a href="../">Slidestick</a></h1>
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
      </div>
      <nav class="controls" hidden>
        <button data-controls="slidestick">Slidestick</button>
        <button data-controls="fingers">Fingers</button>
      </nav>
      <p data-help></p>
      <nav>
        <button data-go="setup">Setup</button>
        <button data-go="lab">Touch Lab</button>
      </nav>
      <nav data-settings></nav>
    </main>`;
  root.querySelector('[data-settings]')!.append(...settingsButtons());

  // A mouse and keyboard have their own controls, so there is nothing to choose.
  root.querySelector<HTMLElement>('.controls')!.hidden = kind !== 'touch';
  const help = root.querySelector<HTMLElement>('[data-help]')!;
  const apple = /iPad|Macintosh/.test(navigator.userAgent);
  const choices = [...root.querySelectorAll<HTMLElement>('[data-controls]')];
  const showControls = () => {
    const now = loadControls(kind);
    for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.controls === now));
    // Nothing touches the glass with a mouse and keyboard.
    help.hidden = kind !== 'touch';
    if (now === 'fingers') {
      help.textContent = FINGER_HELP
        + (apple ? ' Turn off Four & Five Finger Gestures in your iPad settings first.' : '');
    } else {
      const more = document.createElement('a');
      more.href = SAFETY_PAGE;
      more.textContent = 'Safety notes';
      help.replaceChildren(`${CARE} `, more);
    }
  };
  for (const b of choices) {
    b.addEventListener('click', () => {
      saveControls(b.dataset.controls === 'fingers' ? 'fingers' : 'slidestick');
      showControls();
    });
  }
  showControls();

  for (const b of root.querySelectorAll<HTMLElement>('[data-go]')) {
    b.addEventListener('click', () => {
      const go = b.dataset.go!;
      if (go !== 'setup' && loadControls(kind) === 'fingers') location.hash = `#${go}`;
      else if (go === 'setup' || (go === 'play' && !isSetupDone(kind))) openSetup('#play');
      // The duel has its own controls on a keyboard, but touch needs a calibrated screen.
      else if (go === 'duel' && kind === 'touch' && !loadScale(kind, v4).calibrated) openSetup('#duel');
      else location.hash = `#${go}`;
    });
  }
  return () => {};
}
