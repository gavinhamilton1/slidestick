import { CONFIG } from '../config';
import { CATALOGUE, PASSED_ON, SONGS } from './kevin';
import { fetchBytes, type Track } from './music';

const M = CONFIG.deck.music;

/** Some tracks together, which have to be opened to see what they are. */
export interface Release {
  title: string; artist: string; genre?: string;
  licence: { name: string; link: string }; link: string;
  tracks(signal: AbortSignal): Promise<Track[]>;
}
export type Found = Track | Release;

/** Somewhere online to look for music. */
export interface Library {
  name: string;
  /** Anybody can upload to it, so a grown-up has to turn it on. */
  open: boolean;
  /** Things to look for, to save typing. */
  styles: readonly string[];
  /** What it is, for when there is nothing else to say. */
  about: string;
  search(words: string, signal: AbortSignal): Promise<Found[]>;
}

/** Titles that say they aren't for children. It can't catch everything. */
const RUDE = /explicit|\b(dirty|sex\w*|porn\w*|nude|naked|cum\w*ing|cocaine|weed|rape\w*|slut\w*|whore\w*|bitch\w*|bastard\w*|ass(hole)?|dick|cock|pussy|nsfw)\b|fuck|shit|cunt|nigg/i;
const get = async <T>(url: string, signal: AbortSignal): Promise<T> => {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${new URL(url, location.href).host} said ${r.status}`);
  return r.json() as Promise<T>;
};
const plain = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

// ---- Kevin MacLeod, who has shared his music for years. Hardly any of it has singing, and he says how fast each one is. ----

/** What we use of his list. */
export interface Piece { title: string; filename: string; length: string; genre: string; bpm: string; feel: string; instruments: string; description: string }
/** His genres that suit a deck, by the numbers he gives them, with the best ones first. */
const GENRES: Record<string, string> = { 6: 'Disco', 7: 'Electronic', 8: 'Funk', 16: 'Pop', 18: 'Reggae', 21: 'Reggae', 12: 'Latin', 11: 'Jazz', 19: 'Rock', 2: 'African' };
const ORDER = [...new Set(['6', '7', '8', ...Object.keys(GENRES)])];

export function fromKevin(pieces: readonly Piece[], words: string): Track[] {
  const wanted = plain(words).split(/\s+/).filter(Boolean);
  // The style that was asked for comes before anything that only mentions it.
  const place = (p: Piece) => (wanted.length && plain(GENRES[p.genre]!) === wanted.join(' ') ? -1 : ORDER.indexOf(p.genre));
  return pieces.filter((p) => {
    const bpm = Number(p.bpm), seconds = p.length.split(':').reduce((t, v) => t * 60 + Number(v), 0);
    const all = plain([p.title, GENRES[p.genre], p.feel, p.instruments, p.description].join(' '));
    return p.genre in GENRES && bpm >= M.slowest && bpm <= M.fastest && seconds >= M.shortestS && seconds <= M.longestS
      && !/eerie|unnerving/i.test(p.feel) && !RUDE.test(p.title) && wanted.every((w) => all.includes(w));
  }).sort((a, b) => place(a) - place(b)).map((p) => ({
    id: `kevin:${p.filename}`, title: p.title, artist: 'Kevin MacLeod', genre: GENRES[p.genre], bpm: Number(p.bpm),
    licence: { name: 'CC BY 4.0', link: 'https://creativecommons.org/licenses/by/4.0/' }, link: 'https://incompetech.com/music/royalty-free/music.html',
    open: () => fetchBytes(`${PASSED_ON}${SONGS}${encodeURIComponent(p.filename)}`),
  }));
}
let pieces: Piece[] | null = null;

// ---- Netlabels, which are small record labels that give their music away, on the Internet Archive ----

const ARCHIVE = 'https://archive.org';
type Many = string | string[] | undefined;
const one = (v: Many) => (Array.isArray(v) ? v[0] : v) ?? '';
export interface ArchiveItem { identifier: string; title?: Many; creator?: Many; licenseurl?: Many }
export interface ArchiveFile { name: string; title?: Many; artist?: Many; creator?: Many; length?: string; size?: string; source?: string }

/** "CC BY-SA 3.0" from its address, or null if it isn't one that lets you mix. */
export function licenceName(url: string): string | null {
  if (/publicdomain\/zero/.test(url)) return 'CC0';
  const m = /creativecommons\.org\/licenses\/([a-z-]+)\/([\d.]+)/.exec(url);
  return m && m[1]!.split('-').includes('by') && !m[1]!.split('-').includes('nd') ? `CC ${m[1]!.toUpperCase()} ${m[2]}` : null;
}

/** The tracks in a release, once each, and not the ones that are too long or too big. */
export function fromArchive(item: ArchiveItem, files: readonly ArchiveFile[]): Track[] {
  const mp3 = files.filter((f) => /\.mp3$/i.test(f.name)), originals = mp3.filter((f) => f.source === 'original');
  const good = originals.length ? originals : mp3.filter((f) => !/_64kb\.mp3$/i.test(f.name));
  return good.filter((f) => {
    const seconds = (f.length ?? '').split(':').reduce((t, v) => t * 60 + Number(v), 0);
    return seconds >= M.shortestS && seconds <= M.longestS && Number(f.size) <= M.biggestMb * 1e6 && !RUDE.test(`${f.name.replace(/_/g, ' ')} ${one(f.title)}`);
  }).map((f) => ({
    id: `archive:${item.identifier}/${f.name}`,
    title: one(f.title) || f.name.replace(/^.*\//, '').replace(/\.mp3$/i, '').replace(/_/g, ' '),
    artist: one(f.artist) || one(f.creator) || one(item.creator) || 'Unknown artist',
    licence: { name: licenceName(one(item.licenseurl))!, link: one(item.licenseurl) }, link: `${ARCHIVE}/details/${encodeURIComponent(item.identifier)}`,
    open: () => fetchBytes(`${ARCHIVE}/download/${encodeURIComponent(item.identifier)}/${f.name.split('/').map(encodeURIComponent).join('/')}`),
  }));
}

/** What to ask the Archive for. Its search has a language of its own, so only letters and numbers go in. */
export function archiveQuery(words: string): string {
  const w = words.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase(), each = w.split(' ').map((v) => `"${v}"`).join(' AND ');
  return 'collection:netlabels AND mediatype:audio AND licenseurl:*creativecommons* AND NOT licenseurl:*nd* AND format:MP3'
    + (w ? ` AND (subject:"${w}" OR title:(${each}) OR creator:(${each}))` : ' AND subject:(house OR techno OR electronic)');
}
async function searchArchive(words: string, signal: AbortSignal): Promise<Release[]> {
  const ask = new URLSearchParams({ q: archiveQuery(words), rows: String(M.results * 2), output: 'json', 'sort[]': 'downloads desc' });
  for (const f of ['identifier', 'title', 'creator', 'licenseurl']) ask.append('fl[]', f);
  const { response } = await get<{ response: { docs: ArchiveItem[] } }>(`${ARCHIVE}/advancedsearch.php?${ask}`, signal);
  return response.docs.filter((d) => licenceName(one(d.licenseurl)) && !RUDE.test(one(d.title))).slice(0, M.results).map((d) => ({
    title: one(d.title) || d.identifier, artist: one(d.creator) || 'Various artists',
    licence: { name: licenceName(one(d.licenseurl))!, link: one(d.licenseurl) }, link: `${ARCHIVE}/details/${encodeURIComponent(d.identifier)}`,
    tracks: async (s) => fromArchive(d, (await get<{ files?: ArchiveFile[] }>(`${ARCHIVE}/metadata/${encodeURIComponent(d.identifier)}`, s)).files ?? []),
  }));
}

// ---- Audius, where artists share their own music ----

const AUDIUS = 'https://api.audius.co/v1/tracks';

/** What we use of what Audius says about a track. */
export interface AudiusTrack {
  id: string; title: string; duration: number; permalink: string; genre?: string | null; bpm?: number | null;
  user: { name: string }; license?: string | null; parental_warning_type?: string | null;
  is_streamable?: boolean; is_downloadable?: boolean; is_stream_gated?: boolean; is_delete?: boolean; is_unlisted?: boolean; access?: { stream?: boolean };
}

/** Leaves out whatever can't be played here, isn't allowed to be mixed, or is marked as not for children. */
export function usable(t: AudiusTrack): boolean {
  const warning = (t.parental_warning_type ?? '').replace(/[^a-z]/gi, '').toLowerCase(), licence = t.license ?? '';
  return t.is_streamable !== false && !t.is_stream_gated && !t.is_delete && !t.is_unlisted && t.access?.stream !== false
    && t.duration >= M.shortestS && t.duration <= M.longestS
    && ['', 'notexplicit', 'noadviceavailable'].includes(warning) && !RUDE.test(t.title)
    && !/all rights reserved|no ?deriv|\bND\b/i.test(licence);
}

export function fromAudius(t: AudiusTrack): Track {
  return {
    id: t.is_downloadable ? `audius:${t.id}` : undefined, // the artist chooses whether it can be kept
    title: t.title, artist: t.user.name, genre: t.genre ?? undefined, link: `https://audius.co${t.permalink}`,
    licence: { name: t.license ? /CC [A-Z0-9-]+/.exec(t.license)?.[0] ?? t.license : 'Open Music License', link: `https://audius.co${t.permalink}` },
    open: () => fetchBytes(`${AUDIUS}/${encodeURIComponent(t.id)}/stream?app_name=Tapbits`),
  };
}

/** Looks for music on Audius, or for what is popular if there is nothing to look for. */
async function searchAudius(words: string, signal: AbortSignal): Promise<Track[]> {
  const q = words.trim(), limit = M.results * 2; // because some get left out
  const r = await fetch(q ? `${AUDIUS}/search?${new URLSearchParams({ query: q, limit: String(limit), app_name: 'Tapbits' })}` : `${AUDIUS}/trending?limit=${limit}&app_name=Tapbits`, { signal });
  if (!r.ok) throw new Error(`Audius said ${r.status}`);
  const { data } = (await r.json()) as { data?: AudiusTrack[] };
  return (data ?? []).filter(usable).slice(0, M.results).map(fromAudius);
}

export const LIBRARIES: readonly Library[] = [
  {
    name: 'Kevin MacLeod', open: false, styles: ['Electronic', 'Disco', 'Funk', 'Pop', 'Reggae', 'Latin', 'Jazz', 'Rock'],
    about: 'Music by Kevin MacLeod, who lets anybody use it.',
    search: async (words, signal) => fromKevin((pieces ??= await get<Piece[]>(PASSED_ON + CATALOGUE, signal)), words),
  },
  {
    name: 'Netlabels', open: true, styles: ['House', 'Techno', 'Drum and bass', 'Hip hop', 'Funk', 'Dub', 'Ambient'],
    about: 'Small record labels that give their music away, on the Internet Archive.',
    search: searchArchive,
  },
  {
    name: 'Audius', open: true, styles: ['House', 'Techno', 'Drum and bass', 'Hip hop', 'Funk', 'Disco'],
    about: 'Artists sharing their own music.',
    search: searchAudius,
  },
];
