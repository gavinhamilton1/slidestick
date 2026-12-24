import { CONFIG } from '../config';
import type { Ask, Told } from './analyse.worker';
import AnalyseWorker from './analyse.worker?worker';
import type { Analysis } from './beats';
import type { Effect, Slot } from './effects';
import { makeHall, makeKit } from './kit';
import { knob, type Settings } from './mixer';
import type { Loaded, DeckState } from './player.worklet';
import playerUrl from './player.worklet.js?url&no-inline';

const S = CONFIG.deck.sound, E = CONFIG.deck.effects;
/** What the player calls each of the ones that it does. */
const KINDS = { stutter: 'repeat', roll: 'repeat', reverse: 'reverse', brake: 'brake', chop: 'chop', wobble: 'wobble', jet: 'jet', phone: 'phone', crush: 'crush' } as const;

/** A track that is ready to play. */
export interface LoadedRecord extends Omit<Analysis, 'first'> {
  /** Samples a second, and how many there are. */
  rate: number;
  length: number;
  /** Samples from one beat to the next, or 0 if there isn't a steady beat, and where the first is. */
  beat: number;
  first: number;
}

const IDLE: DeckState = { at: 0, v: 0, playing: false, preview: false, rate: 1, cue: 0, sync: false };

interface Strip { trim: GainNode; treble: BiquadFilterNode; bass: BiquadFilterNode; low: BiquadFilterNode; high: BiquadFilterNode; volume: GainNode; side: GainNode; echo: GainNode; delay: DelayNode; hall: GainNode }

/** Everything there is to hear: the two decks, the mixer that they go through, and where each has got to. */
export class DeckSound {
  readonly records: [LoadedRecord | null, LoadedRecord | null] = [null, null];
  private readonly ctx: AudioContext;
  private readonly master: GainNode;
  private readonly analyser: AnalyserNode;
  private readonly bins: Uint8Array<ArrayBuffer>;
  private readonly drums: GainNode;
  private readonly strips: readonly [Strip, Strip];
  private node: AudioWorkletNode | null = null;
  private told: { t: number; decks: DeckState[] } = { t: 0, decks: [IDLE, IDLE] };
  private ahead = NaN; // the sound's clock less the screen's, smoothed
  /** Resolves once it can play. */
  readonly ready: Promise<void>;

  /** Make this in a tap or a key press, or the browser keeps it quiet. */
  constructor(muted: boolean) {
    // Without this an iPad follows its silent switch.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const gain = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const filter = (type: BiquadFilterType, hz: number) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = hz; return n; };
    this.master = gain(muted ? 0 : S.master);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.bins = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.connect(this.master).connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    const { seconds, level } = E.record.hall, hall = ctx.createConvolver(), walls = ctx.createBuffer(2, Math.round(seconds * ctx.sampleRate), ctx.sampleRate);
    for (const ear of [0, 1]) walls.copyToChannel(makeHall(ctx.sampleRate, seconds, 11 + ear), ear);
    hall.buffer = walls;
    hall.connect(gain(level)).connect(this.analyser);
    this.drums = gain(E.drums);
    this.drums.connect(this.analyser);
    const strip = (): Strip => {
      const s = { trim: gain(), treble: filter('highshelf', S.trebleHz), bass: filter('lowshelf', S.bassHz), low: filter('lowpass', S.openHz), high: filter('highpass', S.shutHz), volume: gain(), side: gain(), echo: gain(0), delay: ctx.createDelay(2), hall: gain(0) };
      s.trim.connect(s.treble).connect(s.bass).connect(s.low).connect(s.high).connect(s.volume).connect(s.side).connect(this.analyser);
      // These come after the crossfader, so they carry on when you slide away from the record.
      const again = gain(E.record.echo.again);
      s.side.connect(s.echo).connect(s.delay).connect(gain(E.record.echo.level)).connect(this.analyser);
      s.delay.connect(again).connect(s.delay);
      s.side.connect(s.hall).connect(hall);
      return s;
    };
    this.strips = [strip(), strip()];
    this.ready = this.start();
    this.ready.catch(() => {}); // whoever waits for it says so
  }

  private async start(): Promise<void> {
    if (!this.ctx.audioWorklet) throw new Error('This browser only plays the decks from a secure web address.');
    await this.ctx.audioWorklet.addModule(playerUrl);
    this.node = new AudioWorkletNode(this.ctx, 'decks', { numberOfInputs: 0, numberOfOutputs: 3, outputChannelCount: [2, 2, 1] });
    this.node.port.onmessage = ({ data }) => { this.told = data; };
    this.strips.forEach((s, i) => this.node!.connect(s.trim, i));
    this.node.connect(this.drums, 2);
    const kit = makeKit(this.ctx.sampleRate);
    this.node.port.postMessage({ deck: 0, type: 'kit', value: kit }, Object.values(kit).map((k) => k.buffer));
  }

  get running(): boolean { return this.ctx.state === 'running'; }
  set muted(m: boolean) { this.master.gain.setTargetAtTime(m ? 0 : S.master, this.ctx.currentTime, 0.02); }
  async pause(): Promise<void> { await this.ctx.suspend().catch(() => {}); }
  async resume(): Promise<void> { this.ahead = NaN; await this.ctx.resume().catch(() => {}); }

  tell(deck: 0 | 1, type: string, value?: unknown): void { this.node?.port.postMessage({ deck, type, value }); }

  /** Starts an effect for one of the buttons, and gives back what stops it. */
  effect(key: Slot, deck: 0 | 1, e: Effect): () => void {
    if (e.group === 'sound') { this.tell(deck, 'hit', e.sound); return () => {}; } // it plays to the end
    if (e.group === 'beat') {
      this.tell(deck, 'beat', { key, perBeat: e.perBeat, pattern: e.pattern, soft: E.soft, beatS: E.beatS });
      return () => this.tell(deck, 'beat', { key });
    }
    const r = this.records[deck], set = E.record[e.does];
    if (!r) return () => {};
    if (e.does === 'echo' || e.does === 'hall') {
      const s = this.strips[deck], open = (on: number) => s[e.does as 'echo' | 'hall'].gain.setTargetAtTime(on, this.ctx.currentTime, 0.005);
      if (e.does === 'echo') s.delay.delayTime.setValueAtTime(r.beat ? (set.beats * r.beat) / r.rate / this.told.decks[deck]!.rate : set.beats * E.beatS, this.ctx.currentTime);
      open(1);
      return () => open(0); // and what is already in there fades away
    }
    this.tell(deck, 'effect', { ...set, key, kind: KINDS[e.does], long: set.beats * (r.beat || E.beatS * r.rate) });
    return () => this.tell(deck, 'effect', { key });
  }

  /** Opens a track and puts it on a deck. `skipS` is cut off the start. */
  async load(deck: 0 | 1, bytes: ArrayBuffer, bpm?: number, skipS = 0, stillWanted = () => true): Promise<boolean> {
    await this.ready;
    let buffer: AudioBuffer | null = await this.ctx.decodeAudioData(bytes);
    if (!stillWanted()) return false;
    const rate = buffer.sampleRate, skip = Math.round(skipS * rate);
    if (buffer.duration > CONFIG.deck.music.longestS) throw new Error('That track is too long for the deck.');
    const left = buffer.getChannelData(0).slice(skip), right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1).slice(skip) : null;
    buffer = null; // whole tracks are big, so don't keep two of it
    const told = await study({ left, right, rate, bpm });
    if (!stillWanted()) return false;
    const { left16, right16, low, high, perS, gain, first } = told, beat = told.bpm ? (60 / told.bpm) * rate : 0;
    this.records[deck] = { rate, length: left16.length, beat, first, bpm: told.bpm, low, high, perS, gain };
    this.strips[deck].trim.gain.value = gain;
    const value: Loaded = { left: left16, right: right16, beat, first };
    this.node!.port.postMessage({ deck, type: 'load', value }, [left16.buffer, ...(right16 ? [right16.buffer] : [])]);
    this.told.decks[deck] = { ...IDLE, at: beat ? first : 0, cue: beat ? first : 0 };
    return true;
  }

  /** What a deck is doing, at the moment that somebody is hearing. `at` is from performance.now(). */
  state(deck: 0 | 1, at: number): DeckState {
    const s = this.told.decks[deck]!, r = this.records[deck];
    if (!r) return IDLE;
    const since = Math.max(-0.5, Math.min(0.5, this.clock(at) - this.told.t));
    return { ...s, at: Math.max(0, Math.min(r.length - 1, s.at + s.v * r.rate * since)) };
  }

  private clock(at: number): number {
    const { currentTime, outputLatency = 0, baseLatency = 0 } = this.ctx;
    if (!this.running) return this.told.t; // so that nothing moves
    // The sound's clock moves in steps, so this follows the screen's and only leans towards it.
    const gap = currentTime - performance.now() / 1000;
    this.ahead = Math.abs(gap - this.ahead) < S.jumpS ? this.ahead + (gap - this.ahead) * S.lean : gap;
    return at / 1000 + this.ahead - (outputLatency || baseLatency);
  }

  /** What the controls do to the music, once a frame. `cross` is from 0 for A to 1 for B. */
  mix(decks: readonly [Settings, Settings], cross: number): void {
    const t = this.ctx.currentTime, set = (p: AudioParam, v: number, s = 0.02) => p.setTargetAtTime(v, t, s);
    this.strips.forEach((s, i) => {
      const d = decks[i]!, treble = knob(d.treble), bass = knob(d.bass), filter = knob(d.filter);
      set(s.treble.gain, treble * (treble < 0 ? -S.trebleCutDb : S.trebleBoostDb));
      set(s.bass.gain, bass * (bass < 0 ? -S.bassCutDb : S.bassBoostDb));
      set(s.low.frequency, S.openHz * (S.lowHz / S.openHz) ** Math.max(0, -filter));
      set(s.high.frequency, S.shutHz * (S.highHz / S.shutHz) ** Math.max(0, filter));
      set(s.volume.gain, d.volume ** 1.5);
      set(s.side.gain, side(i ? 1 - cross : cross));
    });
  }

  /** How loud each part of the music is from low to high, from 0 to 1. */
  levels(count: number): number[] {
    this.analyser.getByteFrequencyData(this.bins);
    return Array.from({ length: count }, (_, i) => this.bins[Math.floor((i / count) ** 1.6 * this.bins.length * 0.7)]! / 255);
  }
}

/** How loud a track is when the crossfader is this far away from it. In the middle you hear all of both. */
export const side = (away: number): number => Math.cos(Math.max(0, Math.min(1, away * 2 - 1)) * (Math.PI / 2));

/** Looks through a track away from the screen, which would stop while it did. */
function study(ask: Ask): Promise<Told> {
  return new Promise((done, fail) => {
    const w = new AnalyseWorker();
    w.onmessage = ({ data }: MessageEvent<Told>) => { w.terminate(); done(data); };
    w.onerror = (e) => { w.terminate(); fail(new Error(e.message)); };
    w.postMessage(ask, [ask.left.buffer, ...(ask.right ? [ask.right.buffer] : [])]);
  });
}
