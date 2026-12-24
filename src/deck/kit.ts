/** The drums, the cymbals and the other sounds, worked out from sums so that there is nothing to download. */
export const SOUNDS = ['kick', 'snare', 'clap', 'hat', 'open', 'tom', 'cowbell', 'crash', 'swell', 'horn', 'laser', 'siren', 'whoosh'] as const;
export type SoundName = (typeof SOUNDS)[number];
export type Kit = Record<SoundName, Float32Array<ArrayBuffer>>;

const TAU = Math.PI * 2;

export function makeKit(rate: number): Kit {
  let seed = 7;
  const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
  /** `at` is called for each sample in turn, with the time in seconds. */
  const make = (seconds: number, peak: number, at: (t: number) => number) => {
    const out = new Float32Array(Math.round(seconds * rate)), end = 0.004 * rate;
    let top = 0;
    for (let i = 0; i < out.length; i++) { out[i] = at(i / rate); top = Math.max(top, Math.abs(out[i]!)); }
    for (let i = 0; i < out.length; i++) out[i]! *= (peak / (top || 1)) * Math.min(1, (out.length - 1 - i) / end);
    return out;
  };
  /** Something whose pitch can change as it goes. */
  const tone = (shape: (turn: number) => number) => { let turn = 0; return (hz: number) => shape((turn += hz / rate) % 1); };
  const sine = (x: number) => Math.sin(TAU * x), square = (x: number) => (x < 0.5 ? 1 : -1), saw = (x: number) => 2 * x - 1;
  /** Takes away everything below a pitch, or above it. */
  const above = (hz: number) => { const k = Math.exp((-TAU * hz) / rate); let low = 0; return (v: number) => { low = v + (low - v) * k; return v - low; }; };
  const below = (hz: number) => { const k = Math.exp((-TAU * hz) / rate); let low = 0; return (v: number) => (low = v + (low - v) * k); };
  const fall = (t: number, s: number) => Math.exp(-t / s);
  /** Lots of pitches that don't belong together, which is what makes metal sound like metal. */
  const metal = (up: number) => { const all = [205, 304, 370, 523, 541, 800, 1137, 1379].map((hz) => ({ hz: hz * up, of: tone(square) })); return () => all.reduce((s, { hz, of }) => s + of(Math.min(hz, rate * 0.45)), 0) / all.length; };

  const hat = (seconds: number, s: number) => { const ring = metal(3.1), a = above(6500), b = above(6500); return make(seconds, 0.4, (t) => b(a(ring() + noise() * 0.5)) * fall(t, s)); };
  const crash = (() => {
    const ring = metal(2.3), a = above(2600), b = above(900), c = below(9000);
    return make(2.8, 0.75, (t) => c(b(a(ring() * 0.8 + noise() * 0.8))) * (0.35 * fall(t, 0.09) + 0.65 * fall(t, 0.95)));
  })();
  const swell = new Float32Array(Math.round(1.6 * rate));
  for (let i = 0; i < swell.length; i++) swell[i] = crash[swell.length - 1 - i]! * Math.min(1, i / (0.3 * rate), (swell.length - 1 - i) / (0.004 * rate));

  const boom = tone(sine), body = tone(sine), skin = tone(sine), cowA = tone(square), cowB = tone(square), cow = above(500);
  const snap = above(1200), hand = above(900), hand2 = below(4500), pew = tone(square), wail = tone(sine), horns = [1, 1.008, 1.5, 2.01].map((x) => ({ x, of: tone(saw) })), brass = below(3200);
  let lo = 0, band = 0; // of the whoosh, which opens up as it goes
  return {
    kick: make(0.4, 0.95, (t) => Math.tanh(1.8 * boom(46 + 130 * fall(t, 0.028))) * fall(t, 0.13) + noise() * 0.25 * fall(t, 0.003)),
    snare: make(0.3, 0.8, (t) => body(180 + 90 * fall(t, 0.02)) * 0.55 * fall(t, 0.07) + snap(noise()) * 0.8 * fall(t, 0.075)),
    // Four quick ones, because nobody's hands meet at exactly the same time.
    clap: make(0.32, 0.75, (t) => hand2(hand(noise())) * (t < 0.033 ? fall(t % 0.011, 0.004) : fall(t - 0.033, 0.07))),
    hat: hat(0.09, 0.018),
    open: hat(0.42, 0.13),
    tom: make(0.5, 0.85, (t) => skin(95 + 75 * fall(t, 0.05)) * fall(t, 0.15) + noise() * 0.12 * fall(t, 0.008)),
    cowbell: make(0.45, 0.55, (t) => cow(cowA(562) + cowB(845)) * (0.4 * fall(t, 0.02) + 0.6 * fall(t, 0.13))),
    crash,
    swell,
    // Two short ones and a long one
    horn: make(1.35, 0.6, (t) => {
      const from = t < 0.16 ? 0 : t < 0.34 ? 0.18 : 0.36, on = t - from, long = from === 0.36 ? 0.95 : 0.13;
      const hz = 440 * (1 - 0.09 * fall(on, 0.03)) * (from === 0.36 && on > 0.7 ? 1 - (on - 0.7) * 0.35 : 1);
      return brass(Math.tanh(horns.reduce((s, h) => s + h.of(hz * h.x), 0))) * Math.min(1, on / 0.008) * Math.min(1, Math.max(0, (long - on) / 0.03));
    }),
    laser: make(0.45, 0.5, (t) => pew(140 + 2600 * fall(t, 0.075)) * fall(t, 0.16)),
    siren: make(2.4, 0.5, (t) => Math.tanh(2 * wail(900 + 380 * Math.sin(TAU * t / 0.8))) * Math.min(1, t / 0.02, (2.4 - t) / 0.3)),
    whoosh: make(1.7, 0.6, (t) => {
      const up = t / 1.4, f = 2 * Math.sin(Math.PI * Math.min(0.16, (250 * 24 ** Math.min(1, up)) / rate));
      lo += f * band; band += f * (noise() - lo - 0.35 * band);
      return band * (up < 1 ? up * up : fall(t - 1.4, 0.07));
    }),
  };
}

/** What a big empty hall sends back, for one ear. */
export function makeHall(rate: number, seconds: number, seed: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.round(rate * seconds));
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    seed = (seed * 16807) % 2147483647;
    const t = i / out.length, dull = 0.25 + 0.6 * t; // the high notes go first
    low += ((seed / 2147483647) * 2 - 1 - low) * (1 - dull);
    out[i] = low * Math.exp(-6 * t) * Math.min(1, i / (0.012 * rate));
  }
  return out;
}
