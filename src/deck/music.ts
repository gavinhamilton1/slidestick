import ascend from '../../assets/deck/ascend.m4a';
import flyingTemple from '../../assets/deck/flying-temple.m4a';
import lostUtopia from '../../assets/deck/lost-utopia.m4a';
import startingOver from '../../assets/deck/starting-over.m4a';
import anotherStepBack from '../../assets/deck/box/another-step-back.m4a';
import blackDiamond from '../../assets/deck/box/black-diamond.m4a';
import brightGlitch from '../../assets/deck/box/bright-glitch.m4a';
import discoConTutti from '../../assets/deck/box/disco-con-tutti.m4a';
import everyoneIsSoAlive from '../../assets/deck/box/everyone-is-so-alive.m4a';
import funkyHouse from '../../assets/deck/box/funky-house.m4a';
import gettingItDone from '../../assets/deck/box/getting-it-done.m4a';
import gotFunk from '../../assets/deck/box/got-funk.m4a';
import highTechnologic from '../../assets/deck/box/high-technologic.m4a';
import laserpack from '../../assets/deck/box/laserpack.m4a';
import monarchOfTheStreet from '../../assets/deck/box/monarch-of-the-street.m4a';
import pyroFlow from '../../assets/deck/box/pyro-flow.m4a';
import ravingEnergy from '../../assets/deck/box/raving-energy.m4a';
import realizer from '../../assets/deck/box/realizer.m4a';
import vengeanceElectro from '../../assets/deck/box/vengeance-electro.m4a';
import whoLikesToParty from '../../assets/deck/box/who-likes-to-party.m4a';
import { CONFIG } from '../config';

const M = CONFIG.deck.music;

/** Something to put on a deck. */
export interface Track {
  title: string;
  artist: string;
  /** What we are allowed to do with it, and where it came from. */
  licence?: { name: string; link: string };
  link?: string;
  genre?: string;
  /** How fast it is, if we already know. */
  bpm?: number;
  /** Seconds to leave off the start. */
  skipS?: number;
  open(): Promise<ArrayBuffer>;
}

async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status === 429 ? 'Too many tracks at once. Wait a moment and try again.' : `The music did not load (${r.status}).`);
  return r.arrayBuffer();
}

const CC0 = { name: 'CC0', link: 'https://creativecommons.org/publicdomain/zero/1.0/' };
const CC_BY = { name: 'CC BY 4.0', link: 'https://creativecommons.org/licenses/by/4.0/' };
const OGA = 'https://opengameart.org/content/', IA = 'https://archive.org/details/LoyaltyFreakMusic';
const track = (title: string, artist: string, genre: string, bpm: number, licence: Track['licence'], link: string, url: string, skipS?: number): Track =>
  ({ title, artist, genre, bpm, licence, link, skipS, open: () => fetchBytes(url) });
// Each has a click before the music, left over from when they were part of a game.
const pack = (title: string, bpm: number, url: string) => track(title, 'Tricks & Traps', 'Electronic', bpm, CC0, `${OGA}free-rhythm-game-music-pack-1`, url, 0.22);
const kevin = (title: string, genre: string, bpm: number, url: string) => track(title, 'Kevin MacLeod', genre, bpm, CC_BY, 'https://incompetech.com/music/royalty-free/music.html', url);
const far = (title: string, genre: string, bpm: number, licence: Track['licence'], page: string, url: string) => track(title, 'Of Far Different Nature', genre, bpm, licence, OGA + page, url);
const loyalty = (title: string, genre: string, bpm: number, page: string, url: string) => track(title, 'Loyalty Freak Music', genre, bpm, CC0, IA + page, url);
const ROBOT = 'ROBOTDANCE2017113032423755';

/** The tracks that come with it. Only the first four are saved for when there is no internet. */
export const RECORD_BOX: readonly Track[] = [
  pack('Lost Utopia', 127.5, lostUtopia),
  pack('Flying Temple', 127.5, flyingTemple),
  pack('Starting Over', 127, startingOver),
  pack('Ascend', 127, ascend),
  far('Funky House', 'House', 128, CC0, 'funky-house', funkyHouse),
  kevin('Realizer', 'House', 125, realizer),
  kevin('Who Likes to Party', 'Disco', 117, whoLikesToParty),
  kevin('Disco con Tutti', 'Disco', 115, discoConTutti),
  loyalty('Everyone is so alive', 'Electronic', 160, ROBOT, everyoneIsSoAlive),
  kevin('Laserpack', 'Techno', 128, laserpack),
  kevin('Raving Energy', 'Techno', 122, ravingEnergy),
  kevin('Getting it Done', 'Electro', 135, gettingItDone),
  far('Vengeance Electro', 'Electro', 128, CC0, 'vengeance-electro', vengeanceElectro),
  loyalty('High Technologic Beat Explosion', 'Techno', 140, ROBOT, highTechnologic),
  far('Another Step Back', 'Drum and bass', 169, CC_BY, 'another-step-back', anotherStepBack),
  track('Black Diamond', 'Joth', 'Drum and bass', 143, CC0, `${OGA}black-diamond`, blackDiamond),
  track('Bright glitch theme', 'obscure music', 'Drum and bass', 160, CC0, `${OGA}bright-glitch-dnb-theme-piano`, brightGlitch),
  kevin('Pyro Flow', 'Hip hop', 84, pyroFlow),
  kevin('Got Funk', 'Funk', 98, gotFunk),
  loyalty('Monarch of the street', 'Hip hop', 99, 'TOCHILLANDSTAYAWAKE20170923132621469', monarchOfTheStreet),
];

/** One of your own. It is only ever read on this device. */
export function fromFile(file: File): Track {
  const name = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim(), at = name.indexOf(' - ');
  return {
    title: at > 0 ? name.slice(at + 3) : name,
    artist: at > 0 ? name.slice(0, at).replace(/^\d+[. ]+(?=\D)/, '') : 'Your music',
    open: () => (file.size > M.biggestMb * 1e6 ? Promise.reject(new Error('That file is too big for the deck.')) : file.arrayBuffer()),
  };
}

const AUDIUS = 'https://api.audius.co/v1/tracks';

/** What we use of what Audius says about a track. */
export interface AudiusTrack {
  id: string; title: string; duration: number; permalink: string; genre?: string | null; bpm?: number | null;
  user: { name: string }; license?: string | null; parental_warning_type?: string | null;
  is_streamable?: boolean; is_stream_gated?: boolean; is_delete?: boolean; is_unlisted?: boolean; access?: { stream?: boolean };
}

/** Leaves out whatever can't be played here, isn't allowed to be mixed, or is marked as not for children. */
export function usable(t: AudiusTrack): boolean {
  const warning = (t.parental_warning_type ?? '').replace(/[^a-z]/gi, '').toLowerCase(), licence = t.license ?? '';
  return t.is_streamable !== false && !t.is_stream_gated && !t.is_delete && !t.is_unlisted && t.access?.stream !== false
    && t.duration > 20 && t.duration <= M.longestS
    && ['', 'notexplicit', 'noadviceavailable'].includes(warning) && !/explicit|\bdirty\b/i.test(t.title)
    && !/all rights reserved|no ?deriv|\bND\b/i.test(licence);
}

export function fromAudius(t: AudiusTrack): Track {
  return {
    title: t.title, artist: t.user.name, genre: t.genre ?? undefined, link: `https://audius.co${t.permalink}`,
    licence: { name: t.license ? /CC [A-Z0-9-]+/.exec(t.license)?.[0] ?? t.license : 'Open Music License', link: `https://audius.co${t.permalink}` },
    open: () => fetchBytes(`${AUDIUS}/${encodeURIComponent(t.id)}/stream?app_name=Tapbits`),
  };
}

/** Looks for music on Audius, or for what is popular if there is nothing to look for. */
export async function searchAudius(words: string, signal?: AbortSignal): Promise<Track[]> {
  const q = words.trim(), limit = M.results * 2; // because some get left out
  const r = await fetch(q ? `${AUDIUS}/search?${new URLSearchParams({ query: q, limit: String(limit), app_name: 'Tapbits' })}` : `${AUDIUS}/trending?limit=${limit}&app_name=Tapbits`, { signal });
  if (!r.ok) throw new Error(`Audius said ${r.status}`);
  const { data } = (await r.json()) as { data?: AudiusTrack[] };
  return (data ?? []).filter(usable).slice(0, M.results).map(fromAudius);
}
