import { PROFILES, v4 } from '../piece';
import { inputKind, loadScale } from './input';
import { isSetupDone, loadBest, loadControls, loadGameProfile, saveControls, saveGameProfile, settingsButtons } from './settings';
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
        <button data-controls="v4">Slidestick v4</button>
        <button data-controls="v3">Slidestick v3</button>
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
    const fingers = loadControls(kind) === 'fingers';
    const now = fingers ? 'fingers' : loadGameProfile().id;
    for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.controls === now));
    // Nothing touches the glass with a mouse and keyboard.
    help.hidden = kind !== 'touch';
    // Puck Duel needs the button and a piece that can tell front from back.
    root.querySelector<HTMLButtonElement>('[data-go=duel]')!.disabled = kind === 'touch' && now === 'v3';
    if (fingers) {
      help.textContent = FINGER_HELP
        + (apple ? ' Turn off Four & Five Finger Gestures in your iPad settings first.' : '');
    } else {
      const more = document.createElement('a');
      more.href = SAFETY_PAGE;
      more.textContent = 'Safety notes';
      const v3Note = now === 'v3' ? 'v3 has no button, so it cannot shoot or play Puck Duel. ' : '';
      help.replaceChildren(`${v3Note}${CARE} `, more);
    }
  };
  for (const b of choices) {
    b.addEventListener('click', () => {
      const id = b.dataset.controls!;
      saveControls(id === 'fingers' ? 'fingers' : 'slidestick');
      if (id !== 'fingers') saveGameProfile(PROFILES[id]!);
      showControls();
    });
  }
  showControls();

  for (const b of root.querySelectorAll<HTMLElement>('[data-go]')) {
    b.addEventListener('click', () => {
      const go = b.dataset.go!;
      if (go !== 'setup' && loadControls(kind) === 'fingers') location.hash = `#${go}`;
      // Each piece has its own measurement, so a newly chosen one needs setup too.
      else if (go === 'setup' || (go === 'play' && (!isSetupDone(kind)
        || (kind === 'touch' && !loadScale(kind, loadGameProfile()).calibrated)))) openSetup('#play');
      // The duel has its own controls on a keyboard, but touch needs a calibrated screen.
      else if (go === 'duel' && kind === 'touch' && !loadScale(kind, v4).calibrated) openSetup('#duel');
      else location.hash = `#${go}`;
    });
  }
  return () => {};
}
