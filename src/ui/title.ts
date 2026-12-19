import { inputKind } from './input';
import { isSetupDone, loadBest, settingsButtons } from './settings';

export function mountTitle(root: HTMLElement): () => void {
  const best = loadBest();
  root.innerHTML = `
    <main class="title">
      <h1>Rocket Blaster</h1>
      <p>${best > 0 ? `Best score ${best.toLocaleString('en')}` : 'Clear the asteroid belt and destroy the mining station.'}</p>
      <button class="primary" data-go="play">Play</button>
      <nav>
        <button data-go="setup">Setup</button>
        <button data-go="lab">Touch Lab</button>
      </nav>
      <nav data-settings></nav>
    </main>`;
  root.querySelector('[data-settings]')!.append(...settingsButtons());
  for (const b of root.querySelectorAll<HTMLElement>('[data-go]')) {
    b.addEventListener('click', () => {
      const go = b.dataset.go!;
      location.hash = go === 'play' && !isSetupDone(inputKind()) ? '#setup' : `#${go}`;
    });
  }
  return () => {};
}
