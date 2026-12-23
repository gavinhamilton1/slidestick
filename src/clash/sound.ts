import { CONFIG } from '../config';
import type { Shot } from './cast';

/** Portal Clash's sounds, all synthesised. Silent until the first tap or key. */
export class ClashSound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private hums: { osc: OscillatorNode; gain: GainNode; filter: BiquadFilterNode }[] = [];
  private muted_ = false;
  /** Machines have a harder sound than magic and people. By side. */
  private hard: readonly [boolean, boolean] = [false, true];

  voices(hard: readonly [boolean, boolean]): void {
    this.hard = hard;
    this.hums.forEach((h, side) => { h.osc.type = hard[side] ? 'sawtooth' : 'triangle'; });
  }

  set muted(value: boolean) {
    this.muted_ = value;
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(value ? 0 : 0.4, this.ctx.currentTime, 0.02);
  }

  /** Must be called from a tap or key press. */
  unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext();
      this.out = ctx.createGain();
      this.out.gain.value = this.muted_ ? 0 : 0.4;
      this.out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      // One rising hum for each side.
      this.hums = this.hard.map((hard) => {
        const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
        osc.type = hard ? 'sawtooth' : 'triangle';
        filter.type = 'lowpass';
        gain.gain.value = 0;
        osc.connect(filter).connect(gain).connect(this.out!);
        osc.start();
        return { osc, gain, filter };
      });
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  dispose(): void {
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  /** How charged each side is, from 0 to 1. */
  charge(levels: readonly [number, number]): void {
    const { ctx } = this;
    if (!ctx) return;
    this.hums.forEach((h, side) => {
      const v = levels[side]!, hard = this.hard[side]!, base = hard ? 82 : 110;
      h.osc.frequency.setTargetAtTime(base * 2 ** (v * 2), ctx.currentTime, 0.03);
      h.filter.frequency.setTargetAtTime(200 + v * 1800, ctx.currentTime, 0.03);
      h.gain.gain.setTargetAtTime(v > 0 ? (hard ? 0.13 : 0.3) * (0.25 + v * 0.75) : 0, ctx.currentTime, 0.04);
    });
  }

  ready(): void { this.tone('sine', 880, 1320, 0.25, 0.4); this.tone('triangle', 1320, 1760, 0.3, 0.2, 0.06); }
  roar(): void {
    this.hiss('bandpass', 300, 900, 1, 0.9);
    this.tone('sawtooth', 130, 60, 0.7, 0.3);
    this.tone('sawtooth', 97, 48, 0.8, 0.3);
  }
  laser(): void {
    this.tone('sawtooth', 1900, 180, 0.5, 0.28);
    this.tone('square', 950, 90, 0.45, 0.14);
    this.hiss('highpass', 3000, 1200, 0.4, 0.25);
  }
  private arrow(n: number): void {
    this.tone('sine', 700 + n * 120, 1900 + n * 200, 0.3, 0.3);
    this.hiss('bandpass', 1200, 4200, 0.35, 0.35);
  }
  private bolt(n: number): void {
    this.tone('square', 620 - n * 40, 150, 0.2, 0.16);
    this.tone('sawtooth', 1240, 240, 0.16, 0.14);
  }
  /** The nth of a volley. */
  shot(type: Shot, n: number): void {
    switch (type) {
      case 'arrow': return this.arrow(n);
      case 'bolt': return this.bolt(n);
      case 'spell':
        [1, 1.5, 2].forEach((k, i) => this.tone('sine', 330 * k, 990 * k, 0.6, 0.22, i * 0.05));
        this.hiss('bandpass', 600, 3600, 0.6, 0.3);
        break;
      case 'star':
        [0, 0.05, 0.1].forEach((at, i) => this.tone('triangle', 1050 + n * 150 + i * 260, 1600 + n * 150 + i * 260, 0.2, 0.2, at));
        break;
      case 'hammer':
        [0, 0.17, 0.34, 0.51].forEach((at) => this.tone('sine', 190, 330, 0.14, 0.4, at));
        this.hiss('bandpass', 350, 900, 0.65, 0.4);
        break;
      case 'missile':
        this.hiss('bandpass', 500, 2600, 0.65, 0.7);
        this.tone('sawtooth', 110 + n * 20, 290, 0.6, 0.14);
        break;
      case 'shell':
        this.tone('sine', 170, 40, 0.45, 0.9);
        this.hiss('lowpass', 1500, 150, 0.4, 0.9);
        break;
      case 'tracer':
        this.hiss('bandpass', 2400, 700, 0.12, 0.5);
        this.tone('square', 420, 140, 0.09, 0.12);
        break;
      case 'flare':
        this.tone('sine', 500 + n * 90, 1500 + n * 120, 0.5, 0.2);
        this.hiss('highpass', 2500, 5000, 0.5, 0.2);
    }
  }
  appear(side: number): void {
    if (this.hard[side]) this.tone('square', 180, 420, 0.18, 0.08);
    else this.tone('sine', 420, 940, 0.3, 0.2);
  }
  scouted(): void { [0, 0.09, 0.18].forEach((at) => this.tone('square', 1250, 1250, 0.05, 0.12, at)); }
  fall(robot: boolean): void {
    if (robot) this.tone('sawtooth', 420, 35, 1, 0.3);
    else [784, 988, 1175, 1568].forEach((f, i) => this.tone('sine', f, f * 1.02, 0.6, 0.18, i * 0.1));
  }
  tied(): void {
    [0, 0.28, 0.56].forEach((at) => { this.tone('sawtooth', 196, 196, 0.24, 0.25, at); this.tone('sawtooth', 294, 294, 0.24, 0.2, at); });
    this.tone('sine', 65, 38, 1.2, 0.8);
  }
  boom(big: boolean): void {
    this.hiss('lowpass', big ? 1800 : 700, 80, big ? 0.9 : 0.4, big ? 1.2 : 0.6);
    this.tone('sine', big ? 150 : 110, 32, big ? 0.8 : 0.35, big ? 1 : 0.5);
  }
  energy(n: number): void {
    const hz = 523 * 2 ** (n / CONFIG.clash.vault); // up an octave by the time it's full
    [1, 1.25, 1.5, 2].forEach((k, i) => this.tone('triangle', hz * k, hz * k, 0.35, 0.3, i * 0.06));
  }
  /** The crystal coming forward. */
  rise(length: number): void {
    [1, 1.5, 2].forEach((k, i) => this.tone('sine', 131 * k, 523 * k, length, 0.25, i * 0.08));
    this.hiss('bandpass', 400, 5000, length, 0.2);
  }
  won(): void {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.4, i * 0.13));
    // A last chord to finish on, held while they cheer.
    [523, 659, 784, 1047].forEach((f) => this.tone('triangle', f, f, 1.4, 0.22, 0.95));
  }

  private fade(length: number, gain: number, delay: number): { node: GainNode; at: number } | null {
    const { ctx, out } = this;
    if (!ctx || !out || ctx.state !== 'running' || this.muted_) return null;
    const node = ctx.createGain(), at = ctx.currentTime + delay;
    node.gain.setValueAtTime(0.001, at);
    node.gain.exponentialRampToValueAtTime(gain, at + 0.012);
    node.gain.exponentialRampToValueAtTime(0.001, at + length);
    node.connect(out);
    return { node, at };
  }

  private tone(type: OscillatorType, from: number, to: number, length: number, gain: number, delay = 0): void {
    const f = this.fade(length, gain, delay);
    if (!f) return;
    const osc = this.ctx!.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, f.at);
    osc.frequency.exponentialRampToValueAtTime(to, f.at + length);
    osc.connect(f.node);
    osc.start(f.at);
    osc.stop(f.at + length);
  }

  private hiss(type: BiquadFilterType, from: number, to: number, length: number, gain: number): void {
    const f = this.fade(length, gain, 0);
    if (!f) return;
    const src = this.ctx!.createBufferSource(), filter = this.ctx!.createBiquadFilter();
    src.buffer = this.noise;
    filter.type = type;
    filter.frequency.setValueAtTime(from, f.at);
    filter.frequency.exponentialRampToValueAtTime(to, f.at + length);
    src.connect(filter).connect(f.node);
    src.start(f.at, Math.random() * 0.8, length);
  }
}
