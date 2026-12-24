import type { Happening } from './world';

/** The marching drums and everything that happens, all worked out rather than recorded. */
export class CampSound {
  private readonly ctx = new AudioContext();
  private readonly out = this.ctx.createGain();
  private readonly noise: AudioBuffer;
  private next = 0;
  private beat = 0;

  constructor() {
    this.out.gain.value = 0.5;
    this.out.connect(this.ctx.destination);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  set muted(m: boolean) { this.out.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02); }
  resume(): void { void this.ctx.resume().catch(() => {}); this.next = 0; }
  pause(): void { void this.ctx.suspend().catch(() => {}); }

  /** Keeps the drums going, a little ahead of time. `pace` is 1 at the start and goes up with the speed. */
  march(pace: number): void {
    const t = this.ctx.currentTime, step = 60 / (112 * (1 + (pace - 1) * 0.35)) / 4;
    if (this.next < t) this.next = t + 0.05;
    while (this.next < t + 0.15) {
      const i = this.beat++ % 32, loud = 'X..xX.xxX..xX.x.X..xX.xxX.xxXxXx'[i];
      if (loud !== '.') this.hiss(this.next, loud === 'X' ? 0.2 : 0.08, 0.07, 'bandpass', 2300);
      if (i % 8 === 0) this.tone(this.next, 95, 45, 0.5, 0.2, 'sine');
      this.next += step;
    }
  }

  play(what: Happening): void {
    const t = this.ctx.currentTime;
    if (what === 'jump') this.tone(t, 260, 560, 0.14, 0.16, 'triangle');
    else if (what === 'bounce') { this.tone(t, 180, 900, 0.3, 0.35, 'triangle'); this.tone(t + 0.08, 240, 1100, 0.15, 0.3, 'sine'); }
    else if (what === 'land') this.hiss(t, 0.22, 0.09, 'lowpass', 500);
    else if (what === 'duck') this.hiss(t, 0.2, 0.3, 'bandpass', 900);
    else if (what === 'tag') { this.tone(t, 1175, 1175, 0.13, 0.08, 'triangle'); this.tone(t + 0.06, 1568, 1568, 0.13, 0.16, 'triangle'); }
    else if (what === 'knock') { this.hiss(t, 0.8, 0.3, 'lowpass', 900); this.tone(t, 170, 60, 0.5, 0.3, 'square'); }
    else if (what === 'chance' || what === 'flag') [523, 659, 784].forEach((hz, i) => this.tone(t + i * 0.09, hz, hz, 0.2, 0.2, 'triangle'));
    else if (what === 'out') [392, 330, 262].forEach((hz, i) => this.tone(t + 0.25 + i * 0.2, hz, hz, 0.25, 0.32, 'triangle'));
  }

  private tone(at: number, from: number, to: number, loud: number, long: number, type: OscillatorType): void {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + long);
    g.gain.setValueAtTime(loud, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + long);
    o.connect(g).connect(this.out);
    o.start(at); o.stop(at + long + 0.02);
  }

  private hiss(at: number, loud: number, long: number, type: BiquadFilterType, hz: number): void {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = type; f.frequency.value = hz;
    g.gain.setValueAtTime(loud, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + long);
    s.connect(f).connect(g).connect(this.out);
    s.start(at, Math.random() * 0.5, long + 0.02);
  }
}
