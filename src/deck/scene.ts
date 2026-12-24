import { Container, Graphics, Text, type Application } from 'pixi.js';
import { CONFIG } from '../config';
import { KNOBS, type Settings } from './mixer';
import type { DeckState } from './player.worklet';
import { PADS, SLIDES, type DeckReader, type PadName, type Point } from './reader';
import type { LoadedRecord } from './sound';

const D = CONFIG.deck, S = D.screen;
const LIME = 0xd3f531, PINK = 0xf5306f, ORANGE = 0xfb9a3c, CYAN = 0x5fd4ff, VIOLET = 0xc792ff, GREEN = 0x6fe3b4, NAVY = 0x10123d, DEEP = 0x0a0b2a, INK = 0x05061a;
/** The colour of deck A and of deck B. */
export const SIDES = [CYAN, PINK] as const;
const FONT = { fontFamily: '"Barlow Condensed", Impact, sans-serif', fontWeight: '800', fontStyle: 'italic' } as const;
const TAU = Math.PI * 2;

export interface View {
  origin: Point;
  pxPerMm: number;
  /** The real deck covers the glass, so only its outline is drawn. */
  printed: boolean;
  /** How far down the club goes, and where the waves are, in px. */
  clubH: number;
  waves: { top: number; height: number };
}

/** What there is to draw. */
export interface Show {
  records: readonly [LoadedRecord | null, LoadedRecord | null];
  states: readonly [DeckState, DeckState];
  active: 0 | 1;
  settings: Settings;
  cross: number;
  levels: readonly number[];
  /** Beats, for the crowd to dance to, and how excited they are from 0 to 1. */
  beat: number;
  hype: number;
  /** The effects buttons that are doing something. */
  using: Partial<Record<PadName, unknown>>;
}

export class DeckScene {
  private readonly back = new Graphics();
  private readonly beams = new Graphics();
  private readonly crowd = new Graphics();
  private readonly waves = new Graphics();
  private readonly deck = new Container();
  private readonly lit = new Graphics();
  private disc: [Container, Container] | null = null; // a record for each side
  private knobs: Partial<Record<(typeof KNOBS)[number], Container>> = {};
  private caps: Partial<Record<'tempo' | 'volume' | 'cross', Container>> = {};
  private buttons: Partial<Record<PadName, Container>> = {};
  private halves: Graphics[] = []; // of the A/B button
  private view: View = { origin: { x: 0, y: 0 }, pxPerMm: 1, printed: false, clubH: 0, waves: { top: 0, height: 0 } };
  private labels = { fx1: '', fx2: '' };
  private w = 1;
  still = false; // reduced motion

  constructor(app: Application) {
    this.beams.blendMode = this.lit.blendMode = 'add';
    app.stage.addChild(this.back, this.beams, this.crowd, this.waves, this.deck, this.lit);
  }

  /** What the effects buttons say. */
  label(now: Record<'fx1' | 'fx2', { name: string }>): void { this.labels = { fx1: now.fx1.name, fx2: now.fx2.name }; if (this.disc) this.drawDeck(); }

  resize(w: number, h: number, view: View): void {
    Object.assign(this, { w, view });
    const g = this.back.clear(), steps = 24;
    for (let i = 0; i < steps; i++) { // a night club, darker towards the top
      const t = i / steps, mix = (a: number, b: number) => Math.round(a + (b - a) * t);
      g.rect(0, (h * i) / steps, w, h / steps + 1).fill((mix(8, 24) << 16) | (mix(8, 20) << 8) | mix(30, 74));
    }
    this.drawDeck();
  }

  // ---- the deck, with everything where it is on the printed one ----

  private drawDeck(): void {
    for (const c of this.deck.removeChildren()) c.destroy({ children: true });
    this.disc = null; this.knobs = {}; this.caps = {}; this.buttons = {};
    const { origin, pxPerMm: s, printed } = this.view, { w, h, corner } = D.frame;
    for (const layer of [this.deck, this.lit]) { layer.position.set(origin.x, origin.y); layer.scale.set(s); }
    const body = this.deck.addChild(new Graphics());
    if (printed) {
      body.roundRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + D.frame.front + 2, corner + 1).fill({ color: DEEP, alpha: 0.9 }).stroke({ width: 0.8, color: LIME });
      return;
    }
    const text = (words: string, x: number, y: number, size: number, colour: number = 0xaab0f5, to: Container = this.deck) => {
      const t = to.addChild(new Text({ text: words, style: { ...FONT, fontSize: 64, fill: colour } }));
      t.anchor.set(0.5); t.scale.set(size / 64); t.position.set(x, y);
      return t;
    };
    body.roundRect(-w / 2, -h / 2 + 1.6, w, h, corner).fill(INK)
      .roundRect(-w / 2, -h / 2, w, h, corner).fill(0x23265c)
      .roundRect(-w / 2 + 1.2, -h / 2 + 1.2, w - 2.4, h - 2.4, corner - 1).fill(NAVY).stroke({ width: 0.4, color: 0x4a4fa8 });

    const { platter: p } = D;
    body.circle(p.x, p.y, p.r + 1.4).fill(INK);
    const disc = (side: 0 | 1) => {
      const c = this.deck.addChild(new Container()), g = c.addChild(new Graphics()), colour = SIDES[side];
      c.position.set(p.x, p.y);
      g.circle(0, 0, p.r).fill(0x0d0e1c);
      for (let r = 15; r < p.r - 1; r += 1.7) g.circle(0, 0, r).stroke({ width: 0.25, color: 0x3d4170, alpha: 0.8 });
      for (const a of [0.5, Math.PI + 0.5]) g.moveTo(0, 0).arc(0, 0, p.r - 1, a, a + 0.5).lineTo(0, 0).fill({ color: 0xffffff, alpha: 0.06 });
      g.circle(0, 0, 13).fill(colour).circle(0, 0, 13).stroke({ width: 0.7, color: 0xffffff });
      g.roundRect(-1.1, -p.r + 1.5, 2.2, 11, 1).fill(0xffffff);
      text(side ? 'B' : 'A', 0, -6.6, 8, DEEP, c);
      g.circle(0, 0, 1.4).fill(DEEP);
      return c;
    };
    this.disc = [disc(0), disc(1)];
    for (const k of KNOBS) {
      const { x, y, r } = D[k], c = (this.knobs[k] = this.deck.addChild(new Container())), g = c.addChild(new Graphics());
      for (let i = 0; i <= 10; i++) { const a = -Math.PI * 1.25 + (i / 10) * Math.PI * 1.5, out = r + (i === 5 ? 1 : 1.5); body.moveTo(x + Math.cos(a) * (r + 0.2), y + Math.sin(a) * (r + 0.2)).lineTo(x + Math.cos(a) * out, y + Math.sin(a) * out).stroke({ width: 0.5, color: i === 5 ? 0xffffff : VIOLET }); }
      c.position.set(x, y);
      g.circle(0, 0, r).fill(INK);
      for (let i = 0; i < 16; i++) g.circle(Math.cos((i / 16) * TAU) * (r - 1.2), Math.sin((i / 16) * TAU) * (r - 1.2), 1.2).fill(0x3a3e85);
      g.circle(0, 0, r - 2).fill(0x34387c).stroke({ width: 0.5, color: 0x6c72d8 });
      g.roundRect(-0.9, -r + 1.5, 1.8, r - 4, 0.9).fill(VIOLET);
      text(k.toUpperCase(), x, y + r + 2.3, 3.7);
    }
    for (const k of SLIDES) {
      const { x, y, travel, across } = D[k], half = travel / 2, cw = across ? 9 : 16, ch = across ? 16 : 9;
      if (across) body.roundRect(x - half - 3, y - 1.5, travel + 6, 3, 1.5); else body.roundRect(x - 1.5, y - half - 3, 3, travel + 6, 1.5);
      body.fill(INK).stroke({ width: 0.35, color: 0x4a4fa8 });
      for (let i = 0; i <= 8; i++) {
        const v = (i / 8) * travel - half, mid = i === 4 && k !== 'volume', from = mid ? 4 : 5.5;
        if (across) body.moveTo(x + v, y - 7.5).lineTo(x + v, y - from); else body.moveTo(x + from, y + v).lineTo(x + 7.5, y + v);
        body.stroke({ width: mid ? 0.7 : 0.35, color: mid ? 0xffffff : ORANGE, alpha: 0.8 });
      }
      const cap = (this.caps[k] = this.deck.addChild(new Container())), g = cap.addChild(new Graphics());
      g.roundRect(-cw / 2, -ch / 2 + 0.8, cw, ch, 1.6).fill(INK).roundRect(-cw / 2, -ch / 2, cw, ch, 1.6).fill(0xe9ebff).stroke({ width: 0.4, color: 0xffffff });
      if (across) g.roundRect(-0.7, -ch / 2 + 1.2, 1.4, ch - 2.4, 0.6).fill(ORANGE); else g.roundRect(-cw / 2 + 1.2, -0.7, cw - 2.4, 1.4, 0.6).fill(ORANGE);
    }
    text('A', D.cross.x - D.cross.travel / 2 - 7, D.cross.y, 6, CYAN);
    text('B', D.cross.x + D.cross.travel / 2 + 7, D.cross.y, 6, PINK);
    text('TEMPO', D.tempo.x, D.tempo.y + D.tempo.travel / 2 + 8.5, 4.4);
    text('VOL', D.volume.x, D.volume.y + D.volume.travel / 2 + 8.5, 4.4);
    for (const k of PADS) {
      const { x, y, w: pw, h: ph } = D[k], c = (this.buttons[k] = this.deck.addChild(new Container())), g = c.addChild(new Graphics());
      body.roundRect(x - pw / 2 - 0.4, y - ph / 2 - 0.4, pw + 0.8, ph + 2.2, 3.4).fill(INK);
      c.position.set(x, y);
      if (k === 'ab') {
        // Half each, and the one that the deck is working is lit.
        this.halves = SIDES.map((colour, i) => {
          const half = c.addChild(new Graphics()), out = pw / 2 - 0.6, tall = ph / 2 - 0.6, d = i ? 1 : -1;
          half.moveTo(d * 0.5, -tall).lineTo(d * (out - 3), -tall).quadraticCurveTo(d * out, -tall, d * out, -tall + 3).lineTo(d * out, tall - 3).quadraticCurveTo(d * out, tall, d * (out - 3), tall).lineTo(d * 0.5, tall).closePath().fill(colour);
          text(i ? 'B' : 'A', d * out / 2, 0, 11, DEEP, half);
          return half;
        });
        continue;
      }
      g.roundRect(-pw / 2 + 0.6, -ph / 2 + 0.6, pw - 1.2, ph - 1.2, 3).fill({ play: LIME, cue: ORANGE, fx1: VIOLET, fx2: GREEN }[k]);
      if (k === 'play') g.poly([-6.5, -5, 1, 0, -6.5, 5]).rect(2.4, -5, 1.8, 10).rect(5.6, -5, 1.8, 10).fill(DEEP);
      else if (k === 'cue') text('CUE', 0, 0, 10, DEEP, c);
      else {
        // One word to a line, as big as there is room for
        const words = this.labels[k].toUpperCase().split(' '), all = words.map((word) => text(word, 0, 0, 1, DEEP, c));
        const size = Math.min(words.length > 2 ? 5 : 6.8, ...all.map((t) => (pw - 3.4) / t.width));
        all.forEach((t, i) => { t.scale.set(size / 64); t.y = (i - (words.length - 1) / 2) * size * 0.95; });
      }
    }
  }

  private moveDeck({ states, active, settings, cross, records, using }: Show, reader: DeckReader): void {
    const g = this.lit.clear(), now = states[active], r = records[active];
    if (this.view.printed) return;
    this.disc!.forEach((d, i) => { d.visible = i === active; });
    if (r) this.disc![active].angle = ((now.at / r.rate) * D.mix.degPerS) % 360;
    const { platter: p } = D;
    g.circle(p.x, p.y, p.r + 1.4).stroke({ width: reader.turns.platter.held ? 1.6 : 0.8, color: SIDES[active] });
    for (const k of KNOBS) this.knobs[k]!.angle = settings[k] * D.mix.knobDeg;
    for (const k of ['tempo', 'volume'] as const) this.caps[k]!.position.set(D[k].x, D[k].y - (settings[k] - 0.5) * D[k].travel);
    this.caps.cross!.position.set(D.cross.x + (cross - 0.5) * D.cross.travel, D.cross.y);
    for (const k of PADS) {
      const { x, y, w, h } = D[k], on = k === 'play' ? now.playing && !now.preview : k === 'cue' ? now.preview : using[k] !== undefined;
      this.buttons[k]!.scale.set(reader.pads[k].held ? 0.94 : 1);
      if (k === 'ab') { this.halves.forEach((half, i) => { half.alpha = i === active ? 1 : 0.35; }); continue; }
      this.buttons[k]!.alpha = r ? 1 : 0.45;
      if (on) g.roundRect(x - w / 2, y - h / 2, w, h, 3.4).stroke({ width: 1.4, color: 0xffffff });
    }
  }

  // ---- what each record looks like ----

  /** A stands on the line and B hangs from it, so when the beats line up you can see it. */
  private drawWaves({ records, states, active }: Show): void {
    const g = this.waves.clear(), { top, height } = this.view.waves, { w } = this, mid = top + height / 2, head = w / 2, tall = height / 2 - 6;
    const pxPerS = w / (w < S.narrowPx ? S.waveSmallS : S.waveS);
    g.rect(0, top, w, height).fill({ color: INK, alpha: 0.75 });
    for (const side of [0, 1] as const) {
      const r = records[side], up = side ? 1 : -1;
      if (side === active) g.rect(0, side ? mid : top, w, height / 2).fill({ color: SIDES[side], alpha: 0.09 });
      if (!r) continue;
      const { at, rate } = states[side], bar = S.barPx / pxPerS, now = at / r.rate / rate; // in seconds as you hear them, so two speeds can match
      const bins = bar * rate * r.perS, first = Math.floor((now - head / pxPerS) / bar), last = Math.ceil((now + head / pxPerS) / bar);
      const low: number[] = [], high: number[] = [];
      for (let i = Math.max(0, first); i <= last; i++) {
        const from = Math.floor(i * bins), to = Math.max(from + 1, Math.floor((i + 1) * bins));
        if (from >= r.low.length) break;
        let lo = 0, hi = 0;
        for (let j = from; j < to; j++) { lo = Math.max(lo, r.low[j] ?? 0); hi = Math.max(hi, r.high[j] ?? 0); }
        const x = head + (i * bar - now) * pxPerS;
        low.push(x, lo / 255); high.push(x, hi / 255);
      }
      const bars = (points: number[], scale: number, colour: number, alpha: number) => {
        for (let i = 0; i < points.length; i += 2) {
          const h = Math.max(1, points[i + 1]! * tall * scale);
          g.rect(points[i]!, up < 0 ? mid - 1 - h : mid + 1, S.barPx - 1, h);
        }
        if (points.length) g.fill({ color: colour, alpha });
      };
      bars(low, 1, SIDES[side], 0.95); bars(high, 0.55, 0xffffff, 0.55);
      if (r.beat) {
        const beat = r.beat / r.rate / rate, start = r.first / r.rate / rate;
        for (let n = Math.max(0, Math.ceil((now - head / pxPerS - start) / beat)); ; n++) {
          const x = head + (start + n * beat - now) * pxPerS;
          if (x > w || (start + n * beat) * rate > r.length / r.rate) break;
          g.rect(x - 1, up < 0 ? top : mid + height / 2 - (n % 4 ? 8 : 16), 2, n % 4 ? 8 : 16);
        }
        g.fill({ color: 0xffffff, alpha: 0.8 });
      }
      const cue = head + (states[side].cue / r.rate / rate - now) * pxPerS;
      if (cue > -8 && cue < w + 8) g.poly([cue - 7, up < 0 ? top : top + height, cue + 7, up < 0 ? top : top + height, cue, up < 0 ? top + 12 : top + height - 12]).fill(ORANGE);
    }
    g.rect(0, mid - 1, w, 2).fill({ color: 0xffffff, alpha: 0.35 });
    g.rect(head - 1.5, top, 3, height).fill(0xffffff);
  }

  // ---- the crowd ----

  private drawClub({ beat, levels, hype }: Show, time: number): void {
    const { w } = this, y = this.view.clubH, sway = this.still ? 0 : time, colours = [CYAN, PINK, LIME, ORANGE, VIOLET];
    const b = this.beams.clear(), c = this.crowd.clear();
    for (let i = 0; i < 5; i++) {
      const x = (w * (i + 0.5)) / 5, a = Math.sin(sway * 0.5 + i * 1.9) * 0.5, reach = y, spread = w * 0.06;
      b.poly([x - 3, 0, x + 3, 0, x + Math.sin(a) * reach + spread, reach, x + Math.sin(a) * reach - spread, reach]).fill({ color: colours[i]!, alpha: 0.06 + 0.14 * hype });
    }
    const bw = w / levels.length;
    levels.forEach((v, i) => {
      const tall = 4 + v * y * 0.6;
      c.rect(i * bw + bw * 0.14, y - tall, bw * 0.72, tall).fill({ color: i % 2 ? 0x6a3fd0 : 0x4656e0, alpha: 0.75 });
    });
    if (y < S.crowdPx) return;
    const r = Math.min(y * 0.13, Math.max(9, w * 0.022)), jump = this.still ? 0 : r * hype * 1.3, many = Math.ceil(w / (r * 2.1)) + 1;
    for (let i = 0; i < many; i++) {
      const x = i * r * 2.1, odd = ((i * 7919) % 13) / 13, up = Math.abs(Math.sin((beat + (i % 2) * 0.12) * Math.PI)) * jump * (0.6 + odd * 0.6), cy = y - r * (1.7 + odd * 0.7) - up;
      if (odd < hype) for (const s of [-1, 1]) c.moveTo(x + s * r * 0.8, cy + r).lineTo(x + s * r * 1.05, cy - r * 1.3).stroke({ width: r * 0.4, color: 0x07081f, cap: 'round' });
      c.circle(x, cy, r * 0.72).rect(x - r * 1.06, cy + r * 0.8, r * 2.12, Math.max(1, y - cy - r * 0.8)).fill(0x07081f);
    }
  }

  draw(show: Show, reader: DeckReader, time: number): void {
    this.drawClub(show, time);
    this.drawWaves(show);
    this.moveDeck(show, reader);
  }
}
