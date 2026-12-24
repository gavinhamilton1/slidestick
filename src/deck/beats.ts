import { CONFIG } from '../config';

const B = CONFIG.deck.beats;

export interface Analysis {
  /** Beats a minute, or null if there is no steady beat. */
  bpm: number | null;
  /** Where the first beat is, in samples. */
  first: number;
  /** How loud it is, low down and high up, from 0 to 255. There are `perS` of each every second. */
  low: Uint8Array;
  high: Uint8Array;
  perS: number;
  /** What to multiply it by, so that every track is about as loud. */
  gain: number;
}

/** How strongly something repeats at `hz`, and where in the cycle it does, from 0 to 1. */
function pull(x: Float32Array, perS: number, hz: number, from = 0, to = x.length): { size: number; phase: number } {
  const a = (2 * Math.PI * hz) / perS, cs = Math.cos(a), sn = Math.sin(a);
  let c = Math.cos(a * from), s = Math.sin(a * from), re = 0, im = 0;
  for (let i = from; i < to; i++) {
    re += x[i]! * c; im += x[i]! * s;
    const next = c * cs - s * sn;
    s = s * cs + c * sn; c = next;
  }
  return { size: Math.hypot(re, im) / (to - from), phase: (Math.atan2(im, re) / (2 * Math.PI) + 1) % 1 };
}

/** Works out the speed of a track, where its beats are and what it looks like. */
export function analyse(left: Float32Array, right: Float32Array | null, rate: number, hint?: number): Analysis {
  const hop = Math.round(rate / B.perS), perS = rate / hop, n = Math.floor(left.length / hop);
  const lows = new Float32Array(n), highs = new Float32Array(n), k = 1 - Math.exp((-2 * Math.PI * B.lowHz) / rate);
  let one = 0, two = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    let lo = 0, hi = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) {
      const v = right ? (left[j]! + right[j]!) / 2 : left[j]!;
      one += (v - one) * k; two += (one - two) * k;
      lo = Math.max(lo, Math.abs(two)); hi = Math.max(hi, Math.abs(v - two));
      sum += v * v;
    }
    lows[i] = lo; highs[i] = hi;
  }
  const loud = Math.sqrt(sum / Math.max(1, n * hop)), gain = loud > 1e-4 ? Math.min(B.maxGain, Math.max(B.minGain, B.loud / loud)) : 1;
  const picture = (x: Float32Array) => { let top = 1e-4; for (const v of x) top = Math.max(top, v); return Uint8Array.from(x, (v) => Math.round((v / top) * 255)); };
  const done = { low: picture(lows), high: picture(highs), perS, gain };

  // How much louder it suddenly gets, which is what a beat is.
  const hit = new Float32Array(n), kick = new Float32Array(n), log = (v: number) => Math.log1p(v * 60);
  for (let i = 2; i < n; i++) hit[i] = (kick[i] = Math.max(0, log(lows[i]!) - log(lows[i - 2]!))) * 1.5 + Math.max(0, log(highs[i]!) - log(highs[i - 2]!));
  const mean = hit.reduce((a, v) => a + v, 0) / Math.max(1, n);
  if (n < perS * B.shortestS || mean < 1e-3) return { bpm: null, first: 0, ...done };
  for (let i = 0; i < n; i++) hit[i] = hit[i]! - mean;

  // Roughly how fast, from short pieces, so that a break in the middle doesn't matter
  const piece = Math.min(n, Math.round(perS * B.pieceS)), jump = Math.max(piece, Math.floor(n / B.pieces));
  let bpm = 0, best = 0;
  const [from, to] = hint ? [hint * 0.97, hint * 1.03] : [B.slowest, B.fastest];
  for (let b = from; b <= to; b += 0.5) {
    let size = 0;
    for (let i = 0; i + piece <= n; i += jump) size += pull(hit, perS, b / 60, i, i + piece).size + 0.5 * pull(hit, perS, b / 30, i, i + piece).size;
    size *= Math.exp(-0.5 * (Math.log2(b / B.usual) / B.spread) ** 2);
    if (size > best) { best = size; bpm = b; }
  }
  // then exactly, over longer and longer stretches of it. Beats split in two and four show it more sharply.
  const size = (b: number, a = 0, z = n) => [1, 2, 4].reduce((t, k) => t + pull(hit, perS, (b * k) / 60, a, z).size, 0);
  for (let span = Math.min(n, piece * 2); ; span = Math.min(n, span * 3)) {
    const a = Math.floor((n - span) / 2), step = (B.fine * 60 * perS) / span, mid = bpm;
    let top = 0;
    for (let i = -B.steps; i <= B.steps; i++) { const b = mid + i * step, v = size(b, a, a + span); if (v > top) { top = v; bpm = b; } }
    if (span < n) continue;
    // Music that was made on a computer is nearly always a whole number, or half of one.
    const whole = Math.round(bpm * 2) / 2;
    if (Math.abs(whole - bpm) < step * 4 && size(whole) > top * B.nearly) bpm = whole;
    break;
  }

  // If the kick only comes round every other time, then it's really half as fast, and those were the hats.
  if (!hint && bpm / 2 >= B.slowest) {
    const low = kick.reduce((a, v) => a + v, 0) / n, k = kick.map((v) => v - low);
    if (pull(k, perS, bpm / 120).size > B.half * pull(k, perS, bpm / 60).size) bpm /= 2;
  }

  // The beat is where most of the hits line up.
  const beat = (60 / bpm) * perS, rough = pull(hit, perS, bpm / 60).phase * beat;
  let first = rough, top = -Infinity;
  for (let o = rough - beat / 2; o < rough + beat / 2; o += 0.25) {
    let size = 0;
    for (let at = o < 0 ? o + beat : o; at < n - 1; at += beat) { const i = Math.floor(at), t = at - i; size += hit[i]! * (1 - t) + hit[i + 1]! * t; }
    if (size > top) { top = size; first = o; }
  }
  return { bpm, first: Math.round((((first % beat) + beat) % beat) * hop), ...done };
}
