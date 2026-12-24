import type { GameEventType, GameSound } from './world';

/** All sound, synthesised. Browsers keep it silent until the first tap or key. */
class GameAudio {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted_ = false;

  get muted(): boolean { return this.muted_; }

  set muted(value: boolean) {
    this.muted_ = value;
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(value ? 0 : 0.35, this.ctx.currentTime, 0.01);
  }

  /** Must be called from a tap or key press. */
  unlock(): void {
    if (!this.ctx) {
      if (typeof AudioContext === 'undefined') return;
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted_ ? 0 : 0.35;
      this.out.connect(this.ctx.createDynamicsCompressor()).connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  play(type: GameEventType, size = 1, kind?: GameSound): void {
    switch (type) {
      case 'fire':
        // Deeper and fuller with every power up.
        this.tone('square', 880 - size * 45, 220 - size * 14, 0.09 + size * 0.008, 0.25);
        if (size >= 2) this.tone('sawtooth', 420, 90, 0.1, 0.03 * size);
        if (size >= 3) this.hiss(1500, 0.14, 0.12);
        break;
      case 'pickup': this.notes(kind === 'shield' ? [523, 784] : [659, 880, 1109, 1319], 0.06, 0.35); break;
      case 'powerDown': this.notes([440, 294], 0.09, 0.25); break;
      case 'cloak': this.tone('sine', 900, 200, 0.3, 0.12); break;
      case 'uncloak': this.tone('sine', 200, 1000, 0.25, 0.16); break;
      case 'bossOpen': this.tone('triangle', 160, 520, 0.45, 0.4); break;
      case 'bossClose': this.tone('triangle', 420, 90, 0.35, 0.4); break;
      case 'beamCharge': this.tone('sawtooth', 110, 880, 1.45, 0.14); break;
      case 'beam': this.hiss(2600, 0.6, 0.8); this.tone('sawtooth', 220, 70, 0.6, 0.5); break;
      case 'target': this.notes([988, 988, 988], 0.12, 0.3); break;
      case 'strike': this.hiss(500, 0.6, 1); this.tone('sine', 140, 35, 0.5, 0.8); break;
      case 'overheat': this.hiss(5000, 0.7, 0.3); this.tone('square', 300, 120, 0.3, 0.2); break;
      case 'cooled': this.tone('sine', 500, 900, 0.12, 0.2); break;
      case 'enemyFire': this.tone('sawtooth', 240, 120, 0.12, 0.08); break;
      case 'hit': this.tone('triangle', 320, 160, 0.08, 0.5); break;
      case 'shotDestroyed': this.tone('triangle', 700, 300, 0.08, 0.35); break;
      case 'blocked':
        this.tone('sine', 1900, 1700, 0.18, 0.3);
        this.tone('sine', 2750, 2500, 0.12, 0.2);
        break;
      case 'kill':
        this.hiss(size > 8 ? 600 : 1200, 0.15 + size * 0.015, 0.7);
        this.tone('sine', 160, 45, 0.15 + size * 0.015, 0.7);
        break;
      case 'damage':
        this.hiss(400, 0.35, 1);
        this.tone('sawtooth', 200, 50, 0.35, 0.6);
        break;
      case 'warning': this.tone('square', 520, 520, 0.07, 0.12); this.tone('square', 520, 520, 0.07, 0.12, 0.14); break;
      case 'shield': this.notes([523, 784], 0.08, 0.35); break;
      case 'bossPhase': this.tone('sawtooth', 90, 360, 0.7, 0.5); this.hiss(900, 0.5, 0.6); break;
      case 'won': this.notes([523, 659, 784, 1047, 784, 1047], 0.13, 0.4); break;
      case 'lost': this.notes([392, 330, 262, 196], 0.18, 0.4); break;
      default:
    }
  }

  private notes(hz: number[], each: number, gain: number): void {
    hz.forEach((f, i) => this.tone('triangle', f, f, each * 1.8, gain, i * each));
  }

  private envelope(length: number, gain: number, delay: number): { node: GainNode; at: number } | null {
    if (!this.ctx || !this.out || this.ctx.state !== 'running' || this.muted_) return null;
    const at = this.ctx.currentTime + delay;
    const node = this.ctx.createGain();
    node.gain.setValueAtTime(gain, at);
    node.gain.exponentialRampToValueAtTime(0.001, at + length);
    node.connect(this.out);
    return { node, at };
  }

  private tone(
    type: OscillatorType, from: number, to: number, length: number, gain: number, delay = 0,
  ): void {
    const env = this.envelope(length, gain, delay);
    if (!env) return;
    const osc = this.ctx!.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, env.at);
    osc.frequency.exponentialRampToValueAtTime(to, env.at + length);
    osc.connect(env.node);
    osc.start(env.at);
    osc.stop(env.at + length);
  }

  private hiss(cutoff: number, length: number, gain: number): void {
    const env = this.envelope(length, gain, 0);
    if (!env) return;
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx!.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    src.connect(filter).connect(env.node);
    src.start(env.at, Math.random() * 0.4, length);
  }
}

export const audio = new GameAudio();
