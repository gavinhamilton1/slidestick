/**
 * Plays both tracks. They share one clock in here, which is what keeps them in time with each other, and a
 * track can go at any speed, backwards too, which nothing built into a browser can do.
 */
const SMOOTH_S = 0.005; // how fast a track gets to a new speed
const FADE_S = 0.003; // round a jump, so that it doesn't click
const AT_CUE_S = 0.02;
const HEADS = ['repeat', 'reverse', 'brake'];
const VOICES = 24; // the most sounds at once
const POST_EVERY = 8; // blocks of 128 samples

export class Deck {
  constructor() { this.load(null); }

  load(track) {
    this.left = track?.left ?? null;
    this.right = track?.right ?? this.left;
    this.length = this.left?.length ?? 0;
    this.beat = track?.beat ?? 0; // samples from one beat to the next, or 0 if we couldn't tell
    this.first = track?.first ?? 0;
    this.at = this.cue = this.beat ? this.first : 0;
    this.playing = this.preview = this.held = this.sync = false;
    this.speed = 0; // of the hand on the jog wheel
    this.tempo = this.rate = 1; // what was asked for, and what it plays at
    this.v = 0;
    this.jump = null;
    this.env = 1;
    this.effects = [];
  }

  toggle() {
    if (!this.left) return;
    if (this.preview) { this.preview = false; return; } // carry on playing once cue is let go
    this.playing = !this.playing;
    if (this.playing && this.at >= this.length - 2) this.jump = this.cue;
  }

  cueDown(sampleRate) {
    if (!this.left) return;
    if (this.playing) { this.playing = this.preview = false; this.jump = this.cue; return; }
    if (Math.abs((this.jump ?? this.at) - this.cue) < AT_CUE_S * sampleRate) this.playing = this.preview = true;
    else this.cue = this.at;
  }

  cueUp() {
    if (!this.preview) return;
    this.playing = this.preview = false;
    this.jump = this.cue;
  }

  /**
   * Starts an effect. The track carries on underneath while it plays something else, so it's still in time with
   * the other one afterwards. `long` is in samples, and the ones that go round start from a line of the beat.
   */
  start(key, { kind, long, ...set }) {
    if (!this.left) return;
    this.stop(key);
    const at = this.jump ?? this.at, line = this.beat ? this.first : at, inTime = kind === 'repeat' || kind === 'chop' || kind === 'wobble';
    const e = { ...set, key, kind, long, from: inTime ? line + Math.floor((at - line) / long) * long : at, on: true, wet: 0, ears: [{ a: 0, b: 0 }, { a: 0, b: 0 }] };
    // The ones that go somewhere else in the track come before the ones that change how it sounds.
    if (HEADS.includes(kind)) this.effects.splice(this.effects.filter((x) => HEADS.includes(x.kind)).length, 0, e); else this.effects.push(e);
  }

  stop(key) { for (const e of this.effects) if (e.key === key) e.on = false; }

  /** What there is to hear at one place in the track. */
  read(side, at) {
    const last = this.length - 1, on = Math.min(last, Math.max(0, at)), j = Math.floor(on);
    return curve(side[Math.max(0, j - 1)], side[j], side[Math.min(last, j + 1)], side[Math.min(last, j + 2)], on - j);
  }

  /** What an effect makes of `v`, which is what there was to hear without it. */
  change(e, v, side, ear, sampleRate) {
    const { from, long } = e, x = this.at - from, own = e.ears[ear], fade = FADE_S * sampleRate;
    if (e.kind === 'repeat') {
      const along = ((x % long) + long) % long, end = Math.max(0, (along - long + fade) / fade), now = this.read(side, from + along);
      return end ? now * (1 - end) + this.read(side, from + along - long) * end : now; // the end runs into the start, so it doesn't click
    }
    if (e.kind === 'reverse') return this.read(side, from - x);
    if (e.kind === 'brake') { const speed = Math.exp(-Math.max(0, x) / long); return this.read(side, from + long * (1 - speed)) * Math.min(1, speed * 1.6); }
    if (e.kind === 'chop') {
      own.a += (((((x % long) + long) % long) < long / 2 ? 1 : 0) - own.a) / (0.0015 * sampleRate);
      return v * own.a;
    }
    const round = long ? 0.5 - 0.5 * Math.cos((2 * Math.PI * x) / long) : 0;
    if (e.kind === 'jet') return (v + this.read(side, this.at - (e.lowS + (e.highS - e.lowS) * round) * sampleRate)) * 0.7;
    if (e.kind === 'crush') {
      if ((own.b += e.hz / sampleRate) >= 1) { own.b -= 1; own.a = (Math.round((v / 32768) * e.steps) / e.steps) * 32768; }
      return own.a;
    }
    // The other two only let some pitches through.
    const hz = e.kind === 'wobble' ? e.lowHz * (e.highHz / e.lowHz) ** round : e.midHz, f = 2 * Math.sin(Math.PI * Math.min(0.16, hz / sampleRate));
    own.a += f * own.b;
    own.b += f * (v - own.a - e.ring * own.b);
    return e.kind === 'wobble' ? own.a : Math.tanh((own.b * e.push) / 32768) * 32768 * 0.7;
  }

  /** The speed that puts this one's beats on the other's, and any jump that it needs to get there. */
  follow(other, both) {
    this.rate = this.tempo;
    if (!this.sync || !this.beat || !other.beat) return;
    const same = (other.rate * this.beat) / other.beat;
    // Half or twice as fast is still in time, so take whichever changes the music least.
    const f = [0.5, 1, 2].reduce((a, b) => (Math.abs(Math.log2(same * b)) < Math.abs(Math.log2(same * a)) ? b : a), 1);
    this.rate = same * f;
    if (!both || this.jump !== null) return;
    const round = Math.min(1, f), mine = (this.at - this.first) / this.beat, theirs = ((other.jump ?? other.at) - other.first) / other.beat;
    let off = (theirs * f - mine) % round;
    if (off > round / 2) off -= round;
    if (off < -round / 2) off += round;
    if (Math.abs(off) > 0.08) { const to = this.at + off * this.beat; this.jump = to < 0 ? to + round * this.beat : to; }
    else this.rate *= 1 + off * 0.1;
  }

  fill(l, r, sampleRate) {
    const { left, right, length } = this, n = l.length;
    if (!left) return false;
    const target = this.held ? this.speed : this.playing ? this.rate : 0, k = 1 - Math.exp(-1 / (SMOOTH_S * sampleRate)), step = 1 / (FADE_S * sampleRate);
    let ended = false;
    for (let i = 0; i < n; i++) {
      if (this.jump !== null) {
        this.env -= step;
        if (this.env <= 0) {
          this.env = 0; this.at = Math.min(length - 1, Math.max(0, this.jump)); this.jump = null;
          if (!this.playing && !this.held) this.v = 0;
        }
      } else if (this.env < 1) this.env = Math.min(1, this.env + step);
      this.v += (target - this.v) * k;
      // A record is quieter when it is moved slowly, and silent when it is held still.
      const loud = (this.env * Math.min(1, Math.abs(this.v) * 1.6)) / 32768;
      let x = this.read(left, this.at), y = this.read(right, this.at);
      for (const e of this.effects) {
        e.wet = e.on ? Math.min(1, e.wet + step) : Math.max(0, e.wet - step);
        x += (this.change(e, x, left, 0, sampleRate) - x) * e.wet;
        y += (this.change(e, y, right, 1, sampleRate) - y) * e.wet;
      }
      l[i] = x * loud;
      r[i] = y * loud;
      this.at += this.v;
      if (this.at < 0) this.at = 0;
      if (this.at > length - 1) { this.at = length - 1; if (this.playing && !this.held) { this.playing = this.preview = false; ended = true; } }
    }
    if (this.effects.length) this.effects = this.effects.filter((e) => e.on || e.wet > 0);
    return ended;
  }

  state() {
    const { at, v, playing, preview, rate, cue, sync } = this;
    return { at, v, playing, preview, rate, cue, sync };
  }
}

/** A smooth line through four samples. */
function curve(a, b, c, d, t) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

/** The drums and the other sounds, which play on top of the records. */
export class Drums {
  constructor() { this.kit = {}; this.voices = []; this.beats = []; }

  hit(name, level = 1) {
    if (!this.kit[name]) return;
    this.voices.push({ of: this.kit[name], at: 0, level });
    if (this.voices.length > VOICES) this.voices.shift();
  }

  /** Goes round a pattern until it's stopped, in time with a deck. */
  start(key, deck, { perBeat, pattern, soft, beatS }) { this.stop(key); this.beats.push({ key, deck, perBeat, soft, beatS, lines: Object.entries(pattern), step: null, alone: 0 }); }
  stop(key) { this.beats = this.beats.filter((b) => b.key !== key); }

  fill(out, decks, sampleRate) {
    const n = out.length;
    out.fill(0);
    for (const b of this.beats) {
      // It follows the chosen record if it's playing, or else the other one, or else it keeps its own time.
      const lead = [decks[b.deck], decks[1 - b.deck]].find((d) => d.beat && d.playing), by = lead ?? decks[b.deck];
      const each = lead ? (lead.v * b.perBeat) / lead.beat : by.beat ? (by.rate * b.perBeat) / by.beat : b.perBeat / b.beatS / sampleRate;
      const from = lead ? ((lead.at - lead.first) * b.perBeat) / lead.beat : b.alone;
      for (let i = 0; i < n; i++) {
        const now = from + i * each, step = Math.floor(now);
        // One that has only just gone by still counts, so that it starts when it's pressed.
        b.step ??= now - step < 0.5 ? step - 1 : step;
        if (step === b.step) continue;
        if (step > b.step) for (const [name, line] of b.lines) {
          const c = line[((step % line.length) + line.length) % line.length];
          if (c !== '.') { this.hit(name, c === 'x' ? 1 : b.soft); this.voices[this.voices.length - 1].wait = i; }
        }
        b.step = step;
      }
      b.alone = from + n * each;
    }
    for (const v of this.voices) for (let i = v.wait ?? 0; i < n && v.at < v.of.length; i++) out[i] += v.of[v.at++] * v.level;
    for (const v of this.voices) v.wait = 0;
    this.voices = this.voices.filter((v) => v.at < v.of.length);
  }
}

export class Pair {
  constructor(sampleRate) { this.sampleRate = sampleRate; this.decks = [new Deck(), new Deck()]; this.drums = new Drums(); }

  tell({ deck, type, value }) {
    const d = this.decks[deck], other = this.decks[1 - deck];
    if (type === 'load') d.load(value);
    else if (type === 'play') d.toggle();
    else if (type === 'cueDown') d.cueDown(this.sampleRate);
    else if (type === 'cueUp') d.cueUp();
    else if (type === 'effect') { if (value.kind) d.start(value.key, value); else d.stop(value.key); }
    else if (type === 'kit') this.drums.kit = value;
    else if (type === 'hit') this.drums.hit(value);
    else if (type === 'beat') { if (value.pattern) this.drums.start(value.key, deck, value); else this.drums.stop(value.key); }
    else if (type === 'seek') d.jump = value;
    else if (type === 'tempo') d.tempo = value;
    else if (type === 'speed') d.speed = value;
    else if (type === 'held') { d.held = value; if (!value) d.speed = 0; }
    else if (type === 'sync') { d.sync = value; if (value && other.sync) { other.tempo = other.rate; other.sync = false; } }
  }

  /** `outs` has a left and right for each deck, and then one for the drums. */
  fill(outs) {
    const [a, b] = this.decks, both = a.playing && b.playing && !a.held && !b.held;
    // Whoever is being followed goes first.
    for (const [d, o] of a.sync ? [[b, a], [a, b]] : [[a, b], [b, a]]) d.follow(o, both);
    if (outs[2]) this.drums.fill(outs[2][0], this.decks, this.sampleRate); // before the decks move on
    this.decks.forEach((d, i) => d.fill(outs[i][0], outs[i][1], this.sampleRate));
  }
}

if (typeof registerProcessor === 'function') {
  registerProcessor('decks', class extends AudioWorkletProcessor {
    constructor() {
      super();
      this.pair = new Pair(sampleRate);
      this.count = 0;
      this.port.onmessage = ({ data }) => { this.pair.tell(data); this.count = POST_EVERY; };
    }

    process(_inputs, outs) {
      this.pair.fill(outs);
      if (++this.count >= POST_EVERY) {
        this.count = 0;
        this.port.postMessage({ t: currentTime + outs[0][0].length / sampleRate, decks: this.pair.decks.map((d) => d.state()) });
      }
      return true;
    }
  });
}
