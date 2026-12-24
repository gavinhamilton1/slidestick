import { CONFIG } from '../config';
import { load, save } from '../ui/storage';
import type { SoundName } from './kit';

const E = CONFIG.deck.effects;

export const GROUPS = { record: 'Change the record', beat: 'Drum beats', sound: 'Cymbals and other sounds' } as const;
/** x is a hit, o is a softer one and . is a gap. They go round for as long as the button is held. */
export type Pattern = Partial<Record<SoundName, string>>;
export type Effect = { id: string; name: string; about: string } & (
  | { group: 'record'; does: keyof typeof E.record }
  | { group: 'beat'; perBeat: number; pattern: Pattern }
  | { group: 'sound'; sound: SoundName });

const record = (does: keyof typeof E.record, name: string, about: string): Effect => ({ id: does, name, about, group: 'record', does });
const beat = (id: string, name: string, about: string, pattern: Pattern, perBeat = 4): Effect => ({ id, name, about, group: 'beat', perBeat, pattern });
const sound = (name: string, about: string, of: SoundName): Effect => ({ id: `hit-${of}`, name, about, group: 'sound', sound: of });

/** Everything that the two effects buttons can do. */
export const EFFECTS: readonly Effect[] = [
  record('echo', 'Echo', 'Repeats that fade away'),
  record('hall', 'Big hall', 'Like an empty stadium'),
  record('stutter', 'Stutter', 'Repeats half a beat'),
  record('roll', 'Fast stutter', 'Repeats a tiny piece'),
  record('reverse', 'Reverse', 'Plays it backwards'),
  record('brake', 'Slow stop', 'Winds down to nothing'),
  record('chop', 'Chop', 'On, off, on, off'),
  record('wobble', 'Wobble', 'Wub wub wub'),
  record('jet', 'Jet', 'Sweeps like a jet plane'),
  record('phone', 'Phone', 'A bad phone line'),
  record('crush', 'Old game', 'Crunchy and blocky'),
  beat('house', 'House beat', 'A kick on every beat', { kick: 'x...x...x...x...', clap: '....x.......x...', open: '..x...x...x...x.', hat: 'o..oo..oo..oo..o' }),
  beat('hiphop', 'Hip hop beat', 'Slow and heavy', { kick: 'x.....x..xx.....', snare: '....x.......x..o', hat: 'x.o.x.o.x.o.x.oo' }),
  beat('dnb', 'Drum & bass', 'Broken up and busy', { kick: 'x.........x.....', snare: '....x..o.o..x..o', hat: 'x.x.x.x.x.x.x.x.' }),
  beat('rock', 'Rock beat', 'Kick, snare and hats', { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' }),
  beat('toms', 'Jungle toms', 'Lots of low drums', { tom: 'x..x..x.x..x.xx.', kick: 'x.......x.......', cowbell: '....o..o....o...' }),
  beat('hats', 'Hi-hats', 'Just the ticking', { hat: 'xooxxooxxooxxoox', open: '..x...x...x...x.' }),
  beat('claps', 'Clapping', 'On every other beat', { clap: '....x.......x...' }),
  beat('drumroll', 'Drum roll', 'Hold it to build up', { snare: 'xoooxoooxoooxooo' }, 8),
  sound('Cymbal crash', 'A big splash', 'crash'),
  sound('Cymbal swell', 'A crash backwards', 'swell'),
  sound('Hi-hat', 'One open tick', 'open'),
  sound('Kick drum', 'One low thump', 'kick'),
  sound('Snare drum', 'One sharp crack', 'snare'),
  sound('Clap', 'One clap', 'clap'),
  sound('Cowbell', 'More of it', 'cowbell'),
  sound('Air horn', 'For the big moments', 'horn'),
  sound('Laser', 'Pew', 'laser'),
  sound('Siren', 'Up and down', 'siren'),
  sound('Whoosh', 'Builds up to a drop', 'whoosh'),
];

export const SLOTS = ['fx1', 'fx2'] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_NAMES: Record<Slot, string> = { fx1: 'Left button', fx2: 'Right button' };
const find = (id: string) => EFFECTS.find((e) => e.id === id);
const areEffects = (v: unknown): v is [string, string] => Array.isArray(v) && v.length === 2 && v.every((id) => typeof id === 'string' && find(id) !== undefined);

/** What each button does, as it was left. */
export function loadEffects(): Record<Slot, Effect> {
  const [a, b] = load('deck.effects', areEffects) ?? (E.first as [string, string]);
  return { fx1: find(a)!, fx2: find(b)! };
}
export const saveEffects = (now: Record<Slot, Effect>): void => save('deck.effects', SLOTS.map((s) => now[s].id));
