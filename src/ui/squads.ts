import { choice } from './menuParts';
import { save } from './storage';

/** Which figures stand on the A bases and which on the B bases. The screen only sees the base, so every game asks here. */

export const SETS = ['medieval', 'robots', 'magic', 'military'] as const;
export type SetName = (typeof SETS)[number];
export const SET_NAMES: Record<SetName, string> = { medieval: 'Medieval', robots: 'Robots', magic: 'Magic', military: 'Military' };

/** 0 is the A squad and 1 is the B squad. */
export type Squad = 0 | 1;
export const SQUADS = [0, 1] as const;
export const SQUAD_NAMES = ['A squad', 'B squad'] as const;

const START = ['medieval', 'robots'] as const;
const key = (squad: Squad) => `squad.${squad === 0 ? 'a' : 'b'}`;
export const loadSquad = (squad: Squad): SetName => choice<SetName>(key(squad), SETS, START[squad]);
export const saveSquad = (squad: Squad, set: SetName): void => save(key(squad), set);
