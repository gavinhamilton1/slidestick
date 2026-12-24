import { CONFIG } from '../config';
import type { Track } from './music';

/**
 * The music that is kept on this device, so that it only has to be downloaded once and works
 * without the internet. It never goes anywhere else.
 */

const MOST = CONFIG.deck.music.keepMb * 1e6;
/** Everything about a track but its sound, which is big, so it is only read when it is wanted. */
interface About extends Omit<Track, 'open'> { id: string; size: number; at: number }

const done = <T>(r: IDBRequest<T>) => new Promise<T>((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
const finished = (t: IDBTransaction) => new Promise<void>((yes, no) => { t.oncomplete = () => yes(); t.onabort = t.onerror = () => no(t.error); });

let opening: Promise<IDBDatabase> | null = null;
function database(): Promise<IDBDatabase> {
  return (opening ??= new Promise((yes, no) => {
    const r = indexedDB.open('beat-deck', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('about', { keyPath: 'id' }); r.result.createObjectStore('sound'); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; yes(r.result); };
    r.onerror = () => { opening = null; no(r.error); };
  }));
}

async function sound(id: string): Promise<ArrayBuffer> {
  const bytes = await done<ArrayBuffer | undefined>((await database()).transaction('sound').objectStore('sound').get(id));
  if (!bytes) throw new Error('That track is not on this device any more.');
  return bytes;
}

/** What is kept, with the newest first. */
export async function keptMusic(): Promise<Track[]> {
  const all = await done<About[]>((await database()).transaction('about').objectStore('about').getAll());
  return all.sort((a, b) => b.at - a.at).map(({ size: _size, at: _at, ...about }) => ({ ...about, open: () => sound(about.id) }));
}

/** Keeps a track. If there is too much, then the ones that were played longest ago make room. */
export async function keep({ open: _open, ...about }: Track & { id: string }, bytes: ArrayBuffer): Promise<void> {
  if (bytes.byteLength > MOST) return;
  const t = (await database()).transaction(['about', 'sound'], 'readwrite'), list = t.objectStore('about'), sounds = t.objectStore('sound'), over = finished(t);
  over.catch(() => {}); // it is waited for below
  const others = (await done<About[]>(list.getAll())).filter((a) => a.id !== about.id).sort((a, b) => a.at - b.at);
  let size = others.reduce((s, a) => s + a.size, bytes.byteLength);
  for (const a of others) {
    if (size <= MOST) break;
    list.delete(a.id); sounds.delete(a.id); size -= a.size;
  }
  list.put({ ...about, size: bytes.byteLength, at: Date.now() } satisfies About);
  sounds.put(bytes, about.id);
  await over;
}

export async function forget(id: string): Promise<void> {
  const t = (await database()).transaction(['about', 'sound'], 'readwrite'), over = finished(t);
  t.objectStore('about').delete(id); t.objectStore('sound').delete(id);
  await over;
}
