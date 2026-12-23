import { CONFIG } from '../config';
import type { Note } from './chart';
import type { Mixer } from './mixer';
import type { PadName } from './reader';
import scratchUrl from './scratch.worklet.js?url&no-inline';
import { beatS, clickS, FILES, leadS, mixBar, totalBars, type DeckSet, type SongId } from './songs';

const G = CONFIG.deck.game, S = G.sound;

/** Every browser adds its own silence when it opens a track, so find the click to see where the music starts. */
export function musicStart(data: Float32Array, rate: number): number {
  const end = Math.min(data.length, Math.round((leadS - 0.02) * rate) + Math.round(0.1 * rate));
  let best = 0;
  for (let i = 0; i < end; i++) if (Math.abs(data[i]!) > Math.abs(data[best]!) && i < (clickS + 0.12) * rate) best = i;
  if (Math.abs(data[best]!) < 0.1) return leadS;
  return best / rate - clickS + leadS;
}

interface Track { buffer: AudioBuffer; start: number }

/** Everything there is to hear, and the clock that the game goes by. */
export class DeckSound {
  private readonly ctx: AudioContext;
  private readonly master: GainNode;
  private readonly music: GainNode; // turned down under a scratch
  private readonly volume: GainNode;
  private readonly gain: GainNode;
  private readonly muffle: BiquadFilterNode;
  private readonly low: BiquadFilterNode;
  private readonly high: BiquadFilterNode;
  private readonly sides: [GainNode, GainNode];
  private readonly analyser: AnalyserNode;
  private readonly bins: Uint8Array<ArrayBuffer>;
  private readonly tracks = new Map<SongId, Promise<Track>>();
  private readonly noise: AudioBuffer;
  private playing: AudioScheduledSourceNode[] = [];
  private scratcher: AudioWorkletNode | null = null;
  private zero = 0; // when the music starts, on the sound's own clock
  private ahead = 0; // the sound's clock less the screen's, smoothed
  private set: DeckSet | null = null;
  private now: [Track, Track] | null = null;
  private grabbed = false;
  /** Extra seconds between a sound being made and being heard, from the sound check. */
  delay = 0;

  /** Make this in a tap or a key press, or the browser keeps it quiet. */
  constructor(muted: boolean) {
    // Without this an iPad follows its silent switch.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const gain = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const filter = (type: BiquadFilterType, hz: number) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = hz; return n; };
    this.master = gain(muted ? 0 : S.master);
    this.music = gain(); this.volume = gain(); this.gain = gain();
    this.muffle = filter('lowpass', S.openHz); this.low = filter('lowpass', S.openHz); this.high = filter('highpass', S.shutHz);
    this.sides = [gain(1), gain(0)];
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.bins = new Uint8Array(this.analyser.frequencyBinCount);
    for (const s of this.sides) s.connect(this.muffle);
    this.muffle.connect(this.low).connect(this.high).connect(this.gain).connect(this.volume).connect(this.music).connect(this.analyser).connect(this.master);
    this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // The game still works if this doesn't, only without the sound of the scratch.
    ctx.audioWorklet?.addModule(scratchUrl).then(() => {
      this.scratcher = new AudioWorkletNode(ctx, 'scratch', { numberOfInputs: 0 });
      this.scratcher.connect(this.volume);
    }).catch(() => {});
  }

  get running(): boolean { return this.ctx.state === 'running'; }
  set muted(m: boolean) { this.master.gain.setTargetAtTime(m ? 0 : S.master, this.ctx.currentTime, 0.02); }

  private open(id: SongId): Promise<Track> {
    let t = this.tracks.get(id);
    if (!t) {
      t = fetch(FILES[id]).then((r) => {
        if (!r.ok) throw new Error(`${FILES[id]} said ${r.status}`);
        return r.arrayBuffer();
      }).then((b) => this.ctx.decodeAudioData(b)).then((buffer) => ({ buffer, start: musicStart(buffer.getChannelData(0), buffer.sampleRate) }));
      this.tracks.set(id, t);
      t.catch(() => this.tracks.delete(id)); // so that it can be tried again
    }
    return t;
  }

  async load(set: DeckSet): Promise<void> {
    // Two tracks at a time are plenty for a tablet's memory.
    for (const id of this.tracks.keys()) if (!set.songs.includes(id)) this.tracks.delete(id);
    this.now = await Promise.all([this.open(set.songs[0]), this.open(set.songs[1])]);
    this.set = set;
  }

  /** Starts the set `inS` seconds from now, or part of the way through it. */
  start(notes: readonly Note[], inS: number, fromBar = 0): void {
    this.stop();
    const set = this.set!, beat = beatS(set), bar = beat * 4, mix = mixBar(set) * bar, end = totalBars(set) * bar, ctx = this.ctx;
    const zero = (this.zero = ctx.currentTime + inS - fromBar * bar), from = fromBar * bar;
    /** Part of a track, where `at` and `until` are in the set and `inTrack` is where in the track to start. */
    const part = (side: 0 | 1, at: number, until: number, inTrack: number) => {
      const a = Math.max(at, from), t = this.now![side];
      if (a >= until) return;
      const src = ctx.createBufferSource();
      src.buffer = t.buffer;
      src.connect(this.sides[side]);
      src.start(zero + a, t.start + inTrack + a - at, until - a);
      this.playing.push(src);
    };
    part(0, 0, mix + G.mixBars * bar, 0);
    part(1, mix, end, 0);
    // A quick go on the crossfader needs something to be playing on the other side.
    const middle = mix + (G.mixBars / 2) * bar;
    for (const n of notes) {
      const at = n.at * beat;
      if (n.control !== 'cross' || at === middle || (n.dir > 0) !== at < middle) continue;
      part(at < middle ? 1 : 0, at, at + 2 * bar + G.lateS, S.guestBar * bar);
    }
    for (let i = 1; i <= G.countInBeats; i++) this.click(zero + from - i * beat, i === G.countInBeats);
    const t = ctx.currentTime;
    for (const [p, v] of [[this.muffle.frequency, S.openHz], [this.music.gain, 1], [this.master.gain, null]] as const) {
      if (v !== null) { p.cancelScheduledValues(t); p.setValueAtTime(v, t); }
    }
    this.ahead = NaN;
  }

  stop(): void {
    for (const s of this.playing) { try { s.stop(); } catch { /* it hadn't started */ } s.disconnect(); }
    this.playing = [];
    this.scratcher?.parameters.get('speed')!.setValueAtTime(0, this.ctx.currentTime);
  }

  async pause(): Promise<void> { await this.ctx.suspend().catch(() => {}); }
  async resume(): Promise<void> { this.ahead = NaN; await this.ctx.resume().catch(() => {}); }

  /** How far through the set somebody is hearing at this moment, in seconds. `at` is from performance.now(). */
  time(at: number): number { return this.clock(at) - this.zero; }

  private clock(at: number): number {
    const { currentTime, outputLatency = 0, baseLatency = 0 } = this.ctx;
    // The sound's clock moves in steps, so this follows the screen's and only leans towards it.
    const gap = currentTime - performance.now() / 1000;
    if (this.running) this.ahead = Math.abs(gap - this.ahead) < S.jumpS ? this.ahead + (gap - this.ahead) * S.lean : gap;
    const shown = this.running ? at / 1000 + this.ahead : currentTime;
    return shown - (outputLatency || baseLatency) - this.delay;
  }

  /** What the controls do to the music, once a frame. */
  mix(m: Mixer, heldPlatter: boolean): void {
    const t = this.ctx.currentTime, set = (p: AudioParam, v: number, s = 0.02) => p.setTargetAtTime(v, t, s);
    set(this.sides[0].gain, Math.cos((m.mix * Math.PI) / 2));
    set(this.sides[1].gain, Math.sin((m.mix * Math.PI) / 2));
    set(this.volume.gain, m.volume);
    set(this.gain.gain, 10 ** ((m.gain * S.gainDb) / 20));
    set(this.low.frequency, S.openHz * (S.lowHz / S.openHz) ** Math.max(0, -m.filter));
    set(this.high.frequency, S.shutHz * (S.highHz / S.shutHz) ** Math.max(0, m.filter));
    if (heldPlatter && !this.grabbed) this.grab(m.mix);
    this.grabbed = heldPlatter;
    set(this.music.gain, heldPlatter && Math.abs(m.scratch) > 0.1 ? S.underScratch : 1, 0.05);
    if (this.scratcher) set(this.scratcher.parameters.get('speed')!, heldPlatter ? Math.max(-6, Math.min(6, m.scratch)) : 0, 0.012);
  }

  /** Gives the platter the bit of the track that is playing. */
  private grab(mix: number): void {
    if (!this.scratcher || !this.now || !this.set) return;
    const side = mix > 0.5 ? 1 : 0, { buffer, start } = this.now[side], t = this.ctx.currentTime - this.zero - (side ? mixBar(this.set) * 4 * beatS(this.set) : 0);
    const half = Math.round(S.scratchS * buffer.sampleRate), mid = Math.round((start + Math.max(0, t)) * buffer.sampleRate);
    const from = Math.max(0, Math.min(buffer.length - half * 2, mid - half));
    this.scratcher.port.postMessage(buffer.getChannelData(0).slice(from, from + half * 2));
  }

  /** The music goes dull after a miss, until the next hit. */
  missed(yes: boolean): void { this.muffle.frequency.setTargetAtTime(yes ? S.muffleHz : S.openHz, this.ctx.currentTime, yes ? 0.05 : 0.02); }

  /** How loud each part of the music is from low to high, from 0 to 1. */
  levels(count: number): number[] {
    this.analyser.getByteFrequencyData(this.bins);
    return Array.from({ length: count }, (_, i) => this.bins[Math.floor((i / count) ** 1.6 * this.bins.length * 0.7)]! / 255);
  }

  /** A kick on the left pad and a snare on the right. */
  drum(name: PadName): void {
    const kick = name === 'pad1', length = kick ? 0.3 : 0.18, out = this.fade(this.ctx.currentTime, length, kick ? S.kick : S.snare);
    this.tone(out, this.ctx.currentTime, length, kick ? 160 : 320, kick ? 45 : 180);
    if (kick) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.connect(out);
    src.start();
  }

  click(at: number, high = false): void { this.tone(this.fade(at, 0.06, S.click), at, 0.06, high ? 1500 : 1000, high ? 1500 : 1000); }

  cheer(): void { [523, 659, 784, 1047].forEach((hz, i) => { const t = this.ctx.currentTime + i * 0.09; this.tone(this.fade(t, 0.3, 0.25), t, 0.3, hz, hz); }); }

  /** The clicks for the sound check, and how far a tap was from the nearest one. */
  check(count: number, everyS: number): { off(at: number): number; done(at: number): boolean } {
    this.stop();
    this.ahead = NaN;
    const first = this.ctx.currentTime + 0.6;
    for (let i = 0; i < count; i++) this.click(first + i * everyS, i % 4 === 0);
    return {
      off: (at) => { const t = this.clock(at) - first; return t - Math.max(0, Math.min(count - 1, Math.round((t - 0.1) / everyS))) * everyS; },
      done: (at) => this.clock(at) - first > count * everyS,
    };
  }

  private fade(at: number, length: number, level: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + length);
    g.connect(this.master);
    return g;
  }

  private tone(out: AudioNode, at: number, length: number, from: number, to: number): void {
    const osc = this.ctx.createOscillator();
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + Math.min(0.1, length));
    osc.connect(out);
    osc.start(at);
    osc.stop(at + length);
    this.playing.push(osc);
    osc.onended = () => { this.playing = this.playing.filter((s) => s !== osc); };
  }
}
