/*
 * Lets the games open without the internet. The build fills in the version and the files.
 *
 * Each version saves its own complete set of files and never changes them. Pages come from the
 * internet when they can, so a new version shows up straight away, and from the saved set when they can't.
 */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const PREFIX = 'slidestick-';
const NAME = PREFIX + VERSION;
const WAIT_MS = 3000; // for a page on a bad connection, before using the saved one

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== NAME) await caches.delete(name);
    await self.clients.claim();
  })());
});

async function saved(request) {
  return (await caches.open(NAME)).match(request, { ignoreSearch: true });
}

async function page(request) {
  const online = fetch(request);
  online.catch(() => {}); // it may fail after we have stopped waiting
  try {
    const reply = await Promise.race([online, new Promise((_, no) => setTimeout(no, WAIT_MS))]);
    if (reply.status < 500) return reply;
  } catch { /* use the saved one */ }
  return (await saved(request)) ?? online;
}

self.addEventListener('fetch', (event) => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  // Files here have their contents in their names, so a saved one is never out of date.
  else if (url.pathname.includes('/assets/')) event.respondWith(saved(request).then((r) => r ?? fetch(request)));
  else if (FILES.some((f) => new URL(f, location.href).pathname === url.pathname)) {
    event.respondWith(fetch(request).catch(async () => (await saved(request)) ?? Response.error()));
  }
});
