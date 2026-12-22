import type { Texture } from 'pixi.js';
import { ROSTER, type Kind, type Side } from '../showdown/world';
import type { Shapes } from './pictures';
import { Blocker, Dragon, Drone, Guard, Hero, Rover, Runner, Scout, type Puppet } from './puppet';

/** Who is who on the screen. The rules only know the four jobs. */

export type Weapon =
  | { type: 'fire' }
  | { type: 'beam'; width: number } // next to the Drone's
  | { type: 'arrow' | 'bolt'; count: number; size: number }; // size is next to a box

export interface Champion {
  name: string;
  /** Its picture, and face- in front for its portrait. */
  art: string;
  make: (texture: Texture, shapes: Shapes) => Puppet;
  size: number; // next to the Dragon
  weapon: Weapon;
  about: string;
}

const TEAL: Record<Kind, Champion> = {
  dragon: { name: 'Dragon', art: 'dragon', make: (t) => new Dragon(t), size: 1, weapon: { type: 'fire' }, about: 'Hits the hardest, but needs a longer rest.' },
  hero: { name: 'Hero', art: 'hero', make: (t) => new Hero(t), size: 1.02, weapon: { type: 'arrow', count: 1, size: 1.35 }, about: 'Good at attack and defence.' },
  scout: { name: 'Scout', art: 'scout', make: (t) => new Scout(t), size: 0.96, weapon: { type: 'arrow', count: 3, size: 0.8 }, about: 'If it survives, it blocks one of their boxes next round.' },
  guard: { name: 'Guard', art: 'guard', make: (t) => new Guard(t), size: 0.84, weapon: { type: 'arrow', count: 1, size: 0.8 }, about: 'The hardest to knock out.' },
};
const ORANGE: Record<Kind, Champion> = {
  dragon: { name: 'Drone', art: 'drone', make: (t, s) => new Drone(t, s), size: 1, weapon: { type: 'beam', width: 1 }, about: TEAL.dragon.about },
  hero: { name: 'Runner', art: 'runner', make: (t) => new Runner(t), size: 1.02, weapon: { type: 'bolt', count: 3, size: 0.95 }, about: TEAL.hero.about },
  scout: { name: 'Rover', art: 'rover', make: (t) => new Rover(t), size: 0.8, weapon: { type: 'bolt', count: 2, size: 0.8 }, about: TEAL.scout.about },
  guard: { name: 'Blocker', art: 'blocker', make: (t) => new Blocker(t), size: 0.86, weapon: { type: 'beam', width: 0.55 }, about: TEAL.guard.about },
};

/** By piece, in the order of the printed bases. */
export const CAST: readonly Champion[] = ROSTER.map(({ kind, side }) => (side === 0 ? TEAL : ORANGE)[kind]);
export const ERAS = ['Medieval', 'Robots'] as const;
export const outText = (id: number): string => (ROSTER[id]!.side === 0 ? 'Out of the battle!' : 'Out of power!');
/** Champions rest and robots recharge. */
export const restText = (side: Side): string => (side === 0 ? 'Resting' : 'Recharging');
