export interface DeckState { at: number; v: number; playing: boolean; preview: boolean; rate: number; cue: number; sync: boolean }
export interface Loaded { left: Int16Array; right: Int16Array | null; beat: number; first: number }
export class Deck {
  at: number; cue: number; playing: boolean; preview: boolean; rate: number; sync: boolean; beat: number; first: number; held: boolean; v: number;
  state(): DeckState;
}
export class Pair {
  constructor(sampleRate: number);
  readonly decks: readonly [Deck, Deck];
  readonly drums: { voices: unknown[]; hit(name: string, level?: number): void };
  tell(message: { deck: 0 | 1; type: string; value?: unknown }): void;
  fill(outs: Float32Array[][]): void;
}
