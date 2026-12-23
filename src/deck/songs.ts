import ascend from '../../assets/deck/ascend.m4a';
import flyingTemple from '../../assets/deck/flying-temple.m4a';
import lostUtopia from '../../assets/deck/lost-utopia.m4a';
import startingOver from '../../assets/deck/starting-over.m4a';
import { CONFIG } from '../config';
import made from './songs.json'; // by scripts/deck-music.py

export type SongId = keyof typeof made.songs;
export interface Song {
  name: string;
  bpm: number;
  bars: number;
  /** How hard each 16th hits, from 0 to 9, low down and high up. */
  low: string;
  high: string;
}
export const SONGS: Record<SongId, Song> = made.songs;
export const FILES: Record<SongId, string> = {
  'lost-utopia': lostUtopia, 'flying-temple': flyingTemple, 'starting-over': startingOver, ascend,
};
/** Where the click is in every file, and where the music starts. */
export const { clickS, leadS } = made;

/** Two tracks at the same speed, one mixed into the other. */
export interface DeckSet { id: string; name: string; songs: readonly [SongId, SongId] }
export const SETS: readonly DeckSet[] = [
  { id: 'temple', name: 'Lost Temple', songs: ['lost-utopia', 'flying-temple'] },
  { id: 'rise', name: 'Rise Up', songs: ['starting-over', 'ascend'] },
];

const G = CONFIG.deck.game;
export const beatS = (set: DeckSet): number => 60 / SONGS[set.songs[0]].bpm;
/** The bar where the second track comes in. */
export const mixBar = (set: DeckSet): number => SONGS[set.songs[0]].bars - G.mixBars;
export const totalBars = (set: DeckSet): number => mixBar(set) + SONGS[set.songs[1]].bars;
