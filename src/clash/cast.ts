import type { Texture } from 'pixi.js';
import type { Kind } from '../showdown/world';
import type { Shapes } from './pictures';
import { Blocker, Dragon, Drone, Dwarf, Guard, Hero, Jet, Phoenix, Ranger, Rover, Runner, Scout, Soldier, Sorcerer, Tank, Witch, type Puppet } from './puppet';

/** Who is who on the screen. The rules only know the four jobs. */

/** Something that flies through the crystal, by the name of its picture. */
export type Shot = 'arrow' | 'bolt' | 'spell' | 'star' | 'hammer' | 'missile' | 'shell' | 'tracer' | 'flare';
export type Weapon =
  | { type: 'fire' }
  | { type: 'beam'; width: number } // next to the Drone's
  | { type: Shot; count: number; size: number }; // size is next to a box

/** How each shot flies. `grip` is the part of its picture that follows the path, and `spin` is in turns. */
export const SHOTS: Record<Shot, { grip: number; spin: number; ease: number }> = {
  arrow: { grip: 0.86, spin: 0, ease: 1.6 },
  bolt: { grip: 0.86, spin: 0, ease: 1.15 },
  spell: { grip: 0.82, spin: 0, ease: 1.4 },
  star: { grip: 0.5, spin: 1.5, ease: 1.3 },
  hammer: { grip: 0.5, spin: 3, ease: 1.2 },
  missile: { grip: 0.9, spin: 0, ease: 2 },
  shell: { grip: 0.9, spin: 0, ease: 1.1 },
  tracer: { grip: 0.88, spin: 0, ease: 1 },
  flare: { grip: 0.79, spin: 0, ease: 1.5 },
};

export interface Champion {
  name: string;
  /** Its picture, and face- in front for its portrait. */
  art: string;
  make: (texture: Texture, shapes: Shapes) => Puppet;
  /** Which way it looks in its picture: 1 is right and -1 is left. */
  face: 1 | -1;
  size: number; // next to the Dragon
  weapon: Weapon;
}

export const SETS = ['medieval', 'robots', 'magic', 'military'] as const;
export type SetName = (typeof SETS)[number];

export interface FigureSet {
  name: string;
  /** Robots recharge and run out of power. Everybody else rests and is out. */
  robot: boolean;
  /** Which half of the battlefield they come from, with its own kind of vault and sounds. */
  from: 'castle' | 'factory';
  cast: Record<Kind, Champion>;
}

/** What each job is for, whoever has it. */
export const ABOUT: Record<Kind, string> = {
  dragon: 'Hits the hardest, but needs a longer rest.',
  hero: 'Good at attack and defence.',
  scout: 'If it survives, it blocks one of their boxes next round.',
  guard: 'The hardest to knock out.',
};

export const FIGURES: Record<SetName, FigureSet> = {
  medieval: {
    name: 'Medieval', robot: false, from: 'castle',
    cast: {
      dragon: { name: 'Dragon', art: 'dragon', make: (t) => new Dragon(t), face: 1, size: 1, weapon: { type: 'fire' } },
      hero: { name: 'Hero', art: 'hero', make: (t) => new Hero(t), face: 1, size: 1.02, weapon: { type: 'arrow', count: 1, size: 1.35 } },
      scout: { name: 'Scout', art: 'scout', make: (t) => new Scout(t), face: 1, size: 0.96, weapon: { type: 'arrow', count: 3, size: 0.8 } },
      guard: { name: 'Guard', art: 'guard', make: (t) => new Guard(t), face: 1, size: 0.84, weapon: { type: 'arrow', count: 1, size: 0.8 } },
    },
  },
  robots: {
    name: 'Robots', robot: true, from: 'factory',
    cast: {
      dragon: { name: 'Drone', art: 'drone', make: (t, s) => new Drone(t, s), face: 1, size: 1, weapon: { type: 'beam', width: 1 } },
      hero: { name: 'Runner', art: 'runner', make: (t) => new Runner(t), face: -1, size: 1.02, weapon: { type: 'bolt', count: 3, size: 0.95 } },
      scout: { name: 'Rover', art: 'rover', make: (t) => new Rover(t), face: -1, size: 0.8, weapon: { type: 'bolt', count: 2, size: 0.8 } },
      guard: { name: 'Blocker', art: 'blocker', make: (t) => new Blocker(t), face: -1, size: 0.86, weapon: { type: 'beam', width: 0.55 } },
    },
  },
  magic: {
    name: 'Magic', robot: false, from: 'castle',
    cast: {
      dragon: { name: 'Phoenix', art: 'phoenix', make: (t) => new Phoenix(t), face: 1, size: 1.08, weapon: { type: 'fire' } },
      hero: { name: 'Sorcerer', art: 'sorcerer', make: (t) => new Sorcerer(t), face: 1, size: 1.1, weapon: { type: 'spell', count: 1, size: 1.4 } },
      scout: { name: 'Witch', art: 'witch', make: (t) => new Witch(t), face: 1, size: 1.04, weapon: { type: 'star', count: 3, size: 0.42 } },
      guard: { name: 'Dwarf', art: 'dwarf', make: (t) => new Dwarf(t), face: 1, size: 0.9, weapon: { type: 'hammer', count: 1, size: 0.62 } },
    },
  },
  military: {
    name: 'Military', robot: false, from: 'factory',
    cast: {
      dragon: { name: 'Jet', art: 'jet', make: (t) => new Jet(t), face: 1, size: 1.1, weapon: { type: 'missile', count: 2, size: 1.1 } },
      hero: { name: 'Ranger', art: 'ranger', make: (t) => new Ranger(t), face: 1, size: 1.02, weapon: { type: 'tracer', count: 4, size: 1.05 } },
      scout: { name: 'Soldier', art: 'soldier', make: (t) => new Soldier(t), face: 1, size: 1.02, weapon: { type: 'flare', count: 2, size: 0.85 } },
      guard: { name: 'Tank', art: 'tank', make: (t) => new Tank(t), face: 1, size: 0.88, weapon: { type: 'shell', count: 1, size: 1.1 } },
    },
  },
};
