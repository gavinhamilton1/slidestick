/** Installing the games as an app, which opens full screen and works without the internet. */

/** Chrome's offer to install. It isn't in the standard types. */
interface InstallPrompt extends Event { prompt(): Promise<unknown> }

let offer: InstallPrompt | null = null;
let changed = () => {};

const installed = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
  || (navigator as { standalone?: boolean }).standalone === true;
/** An iPad says it is a Mac, but Macs have no touchscreen. */
const apple = () => /iPad|iPhone/.test(navigator.userAgent)
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 0);

/** Saves the site on the device. `root` is the way from this page to the top of the site. */
export function saveForOffline(root: string): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  // The games work without it, so it doesn't matter if the browser says no.
  navigator.serviceWorker.register(new URL(`${root}sw.js`, location.href)).catch(() => {});
}

/** Call this before the browser has had time to make its offer. */
export function listenForInstall(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we have a button of our own
    offer = e as InstallPrompt;
    changed();
  });
  addEventListener('appinstalled', () => { offer = null; changed(); });
}

/** Keeps the install button, or how to do it on an iPad, up to date in here. */
export function showInstall(el: HTMLElement): void {
  changed = () => {
    el.replaceChildren();
    if (installed()) return;
    if (offer) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Install full screen app';
      b.addEventListener('click', () => {
        const asked = offer;
        offer = null; // it can only be used once, and Chrome makes another if they change their mind
        changed();
        void asked?.prompt();
      });
      el.append(b);
    } else if (apple()) {
      const p = document.createElement('p');
      p.textContent = 'To play without the browser round the game, tap Share and then Add to Home Screen.';
      el.append(p);
    }
  };
  changed();
}
