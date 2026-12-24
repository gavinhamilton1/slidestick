/**
 * Plays both tracks. They share one clock in here, which is what keeps them in time with each other, and a
 * track can go at any speed, backwards too, which nothing built into a browser can do.
 */
const SMOOTH_S = 0.005; // how fast a track gets to a new speed
const FADE_S = 0.003; // round a jump, so that it doesn't click
const AT_CUE_S = 0.02;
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
    this.piece = null; // what stutter repeats, and how much of it there is to hear
    this.wet = 0;
    this.stuttering = false;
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
   * Repeats the piece it is in the middle of, `long` samples from one line of the beat to the next. The track
   * carries on underneath without being heard, so it's still in time with the other one afterwards.
   */
  stutter(long) {
    this.stuttering = long > 0 && this.left !== null;
    if (!this.stuttering) return;
    const from = this.beat ? this.first : this.at, at = this.jump ?? this.at;
    this.piece = { from: from + Math.floor((at - from) / long) * long, long };
  }

  /** What there is to hear at one place in the track. */
  read(side, at) {
    const last = this.length - 1, on = Math.min(last, Math.max(0, at)), j = Math.floor(on);
    return curve(side[Math.max(0, j - 1)], side[j], side[Math.min(last, j + 1)], side[Math.min(last, j + 2)], on - j);
  }

  /** The same, from the piece that repeats. The end of it runs into the start, so that it doesn't click. */
  again(side, fade) {
    const { from, long } = this.piece, along = (((this.at - from) % long) + long) % long, end = Math.max(0, (along - long + fade) / fade);
    const v = this.read(side, from + along);
    return end ? v * (1 - end) + this.read(side, from + along - long) * end : v;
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
    const target = this.held ? this.speed : this.playing ? this.rate : 0, k = 1 - Math.exp(-1 / (SMOOTH_S * sampleRate)), fade = FADE_S * sampleRate, step = 1 / fade;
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
      this.wet = this.stuttering ? Math.min(1, this.wet + step) : Math.max(0, this.wet - step);
      const { wet } = this;
      let x = wet < 1 ? this.read(left, this.at) * (1 - wet) : 0, y = wet < 1 ? this.read(right, this.at) * (1 - wet) : 0;
      if (wet) { x += this.again(left, fade) * wet; y += this.again(right, fade) * wet; }
      l[i] = x * loud;
      r[i] = y * loud;
      this.at += this.v;
      if (this.at < 0) this.at = 0;
      if (this.at > length - 1) { this.at = length - 1; if (this.playing && !this.held) { this.playing = this.preview = false; ended = true; } }
    }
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

export class Pair {
  constructor(sampleRate) { this.sampleRate = sampleRate; this.decks = [new Deck(), new Deck()]; }

  tell({ deck, type, value }) {
    const d = this.decks[deck], other = this.decks[1 - deck];
    if (type === 'load') d.load(value);
    else if (type === 'play') d.toggle();
    else if (type === 'cueDown') d.cueDown(this.sampleRate);
    else if (type === 'cueUp') d.cueUp();
    else if (type === 'stutter') d.stutter(value);
    else if (type === 'seek') d.jump = value;
    else if (type === 'tempo') d.tempo = value;
    else if (type === 'speed') d.speed = value;
    else if (type === 'held') { d.held = value; if (!value) d.speed = 0; }
    else if (type === 'sync') { d.sync = value; if (value && other.sync) { other.tempo = other.rate; other.sync = false; } }
  }

  /** `outs` has a left and right for each deck. */
  fill(outs) {
    const [a, b] = this.decks, both = a.playing && b.playing && !a.held && !b.held;
    // Whoever is being followed goes first.
    for (const [d, o] of a.sync ? [[b, a], [a, b]] : [[a, b], [b, a]]) d.follow(o, both);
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
