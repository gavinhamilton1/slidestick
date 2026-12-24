import type { Texture } from 'pixi.js';
import { other, ROSTER, SIDE_NAMES, type Side } from './pieces';
import { SET_NAMES, type SetName } from '../ui/squads';
import { FIGURES, type Champion, type FigureSet, type Shot } from './cast';
import type { Colour, Pictures } from './pictures';

/** Which figures each side has, and which colour it wears. The rules know nothing of either. */

export interface Ink { key: Colour; tint: number; bright: number; pale: number; deep: number }
const INKS: readonly [Ink, Ink] = [
  { key: 'teal', tint: 0x35b6c9, bright: 0x7ff0f5, pale: 0xd8fdff, deep: 0x2a4fd0 },
  { key: 'orange', tint: 0xf08a24, bright: 0xffb457, pale: 0xffedc8, deep: 0xc22a10 },
];
const SIDES = [0, 1] as const;

/** Side 0 is on the left or at the bottom. Against the computer, that is always you. */
export class Look {
  /** What the A squad and the B squad are. A is always teal and B is always orange. */
  readonly squads: [SetName, SetName] = ['medieval', 'robots'];
  /** Side 0 has the B squad and side 1 has the A squad. */
  swapped = false;

  constructor(private readonly pictures: Pictures) {}

  private colour(side: Side): Side { return this.swapped ? other(side) : side; }
  ink(side: Side): Ink { return INKS[this.colour(side)]; }
  name(side: Side): string { return SIDE_NAMES[this.colour(side)]; }
  private set(side: Side): SetName { return this.squads[this.colour(side)]; }
  setName(side: Side): string { return SET_NAMES[this.set(side)]; }
  figures(side: Side): FigureSet { return FIGURES[this.set(side)]; }
  /** Who a piece is, in the figures its side has. */
  champion(id: number): Champion {
    const { kind, side } = ROSTER[id]!;
    return this.figures(side).cast[kind];
  }
  out(side: Side): string { return this.figures(side).robot ? 'Out of power' : 'Out'; }
  rest(side: Side): string { return this.figures(side).robot ? 'Recharging' : 'Resting'; }

  /** A picture in the colour that a side is wearing. */
  texture(name: string, side: Side): Texture { return this.pictures.get(name, this.ink(side).key); }
  url(name: string, side: Side): string { return this.pictures.url(name, this.ink(side).key); }
  vault(side: Side): string { return this.figures(side).from === 'castle' ? 'vault-teal' : 'vault-orange'; }
  face(id: number): string { return this.url(`face-${this.champion(id).art}`, ROSTER[id]!.side); }

  /** Gets every picture that these figures need in these colours. */
  async load(): Promise<void> {
    await Promise.all(SIDES.flatMap((side) => {
      const cast = Object.values(this.figures(side).cast);
      const shots = cast.map(({ weapon }) => weapon.type).filter((t): t is Shot | 'fire' => t !== 'beam');
      return [...cast.map(({ art }) => art), ...shots, this.vault(side)].map((name) => this.pictures.need(name, this.ink(side).key));
    }));
  }
}
