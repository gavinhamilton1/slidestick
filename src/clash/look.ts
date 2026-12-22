import type { Texture } from 'pixi.js';
import { other, SIDE_NAMES, type Side } from '../showdown/world';
import type { Pictures } from './pictures';

/** Which end each side sits at and which colour it wears. The rules know nothing of either. */

export interface Ink { key: 'teal' | 'orange'; tint: number; bright: number; pale: number; deep: number }
const INKS: readonly [Ink, Ink] = [
  { key: 'teal', tint: 0x35b6c9, bright: 0x7ff0f5, pale: 0xd8fdff, deep: 0x2a4fd0 },
  { key: 'orange', tint: 0xf08a24, bright: 0xffb457, pale: 0xffedc8, deep: 0xc22a10 },
];

export class Look {
  /** The side on the left, or at the bottom. Against the computer, that is always you. */
  home: Side = 0;
  /** The medieval side in orange and the robots in teal. */
  swapped = false;

  constructor(private readonly pictures: Pictures) {}

  private colour(side: Side): Side { return this.swapped ? other(side) : side; }
  ink(side: Side): Ink { return INKS[this.colour(side)]; }
  name(side: Side): string { return SIDE_NAMES[this.colour(side)]; }
  /** 0 is on the left or at the bottom, and 1 is opposite. */
  seat(side: Side): Side { return side === this.home ? 0 : 1; }
  /** Works both ways round. */
  sideAt(seat: Side): Side { return this.seat(seat); }

  /** A picture in the colours being worn. */
  texture(name: string): Texture { return this.pictures.get(name, this.swapped); }
  url(name: string): string { return this.pictures.url(name, this.swapped); }
}
