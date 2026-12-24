/** The engine, the tyres and the bumps, all worked out rather than recorded. */
export class DriveSound {
  private readonly ctx = new AudioContext();
  private readonly out = this.ctx.createGain();
  private readonly engine = this.ctx.createGain();
  private readonly tone = this.ctx.createBiquadFilter();
  private readonly notes: OscillatorNode[];
  private readonly tyres = this.ctx.createGain();
  private readonly noise: AudioBuffer;
  private on = true;

  constructor() {
    const { ctx } = this;
    this.out.gain.value = 0.5;
    this.out.connect(ctx.destination);
    this.tone.type = 'lowpass';
    this.tone.connect(this.engine).connect(this.out);
    this.engine.gain.value = 0;
    this.notes = (['sawtooth', 'square', 'sawtooth'] as const).map((type, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.detune.value = [0, -1200, 9][i]!;
      g.gain.value = [0.4, 0.35, 0.25][i]!;
      o.connect(g).connect(this.tone);
      o.start();
      return o;
    });
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const hiss = ctx.createBufferSource(), band = ctx.createBiquadFilter();
    hiss.buffer = this.noise;
    hiss.loop = true;
    band.type = 'bandpass'; band.frequency.value = 1150; band.Q.value = 5;
    this.tyres.gain.value = 0;
    hiss.connect(band).connect(this.tyres).connect(this.out);
    hiss.start();
  }

  set muted(m: boolean) { this.on = !m; this.out.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02); }
  resume(): void { void this.ctx.resume().catch(() => {}); }
  pause(): void { void this.ctx.suspend().catch(() => {}); }

  /** `revs` is 1 at top speed, and `slip` is how much the tyres are sliding, from 0 to 1. The engine misses more and more with `damage`, and stops at 1. */
  update(revs: number, throttle: number, slip: number, damage = 0): void {
    const t = this.ctx.currentTime, hz = 42 + 105 * Math.min(1.25, revs);
    for (const o of this.notes) o.frequency.setTargetAtTime(hz, t, 0.05);
    this.tone.frequency.setTargetAtTime(260 + 900 * throttle + 700 * revs, t, 0.05);
    const missing = damage > 0.4 && Math.random() < (damage - 0.4) * 0.35;
    this.engine.gain.setTargetAtTime(damage >= 1 ? 0 : missing ? 0.03 : 0.13 + 0.13 * throttle, t, missing ? 0.01 : 0.08);
    this.tyres.gain.setTargetAtTime(slip * 0.9, t, 0.04);
  }

  crash(hard: number): void {
    if (!this.on) return;
    const { ctx } = this, t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(90, t + 0.3);
    g.gain.setValueAtTime(Math.min(1.2, 0.2 + hard / 12), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 0.5, 0.45);
  }

  /** Three notes, for a job that is done. */
  chime(): void {
    const t = this.ctx.currentTime;
    [523, 659, 784].forEach((hz, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), at = t + i * 0.13;
      o.type = 'triangle';
      o.frequency.value = hz;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.5, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      o.connect(g).connect(this.out);
      o.start(at); o.stop(at + 0.55);
    });
  }
}
