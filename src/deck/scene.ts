import { Container, Graphics, Sprite, Text, Texture, type Application } from 'pixi.js';
import { CONFIG } from '../config';
import { PADS, SLIDES, TURNS, type ControlName, type DeckReader, type Point } from './reader';
import type { DeckWorld, Grade, Playing } from './world';

const D = CONFIG.deck, G = D.game;
const LIME = 0xd3f531, PINK = 0xf5306f, ORANGE = 0xfb9a3c, CYAN = 0x5fd4ff, VIOLET = 0xc792ff, NAVY = 0x10123d, DEEP = 0x0a0b2a;
export const COLOURS: Record<ControlName, number> = {
  platter: CYAN, gain: VIOLET, filter: VIOLET, cross: ORANGE, volume: ORANGE, pad1: LIME, pad2: PINK,
};
/** Where the notes for each control run, in mm across the deck. The crossfader has the full width. */
const LANES: Record<ControlName, { x: number; w: number }> = {
  platter: { x: -35.5, w: 70 }, pad1: { x: 14.6, w: 24 }, gain: { x: 14.6, w: 24 }, pad2: { x: 40, w: 24 }, filter: { x: 40, w: 24 },
  volume: { x: 63, w: 19 }, cross: { x: 1, w: 143 },
};
const RUNWAY = [-71, 1.6, 27.3, 53, 72.7] as const;
const NAMES: Partial<Record<ControlName, string>> = { platter: 'SCRATCH', gain: 'GAIN', filter: 'FILTER', volume: 'VOLUME', cross: 'CROSSFADER' };
const FONT = { fontFamily: '"Barlow Condensed", Impact, sans-serif', fontWeight: '800', fontStyle: 'italic' } as const;
const TAU = Math.PI * 2;

export interface View {
  origin: Point;
  pxPerMm: number;
  /** The real deck covers the glass, so only its outline is drawn. */
  printed: boolean;
}

/** A soft round light. */
function light(): Texture {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return Texture.from(c);
}

interface Spark { s: Sprite; vx: number; vy: number; life: number; full: number }
interface Pop { t: Text; life: number }

export class DeckScene {
  private readonly back = new Graphics();
  private readonly beams = new Graphics();
  private readonly bars = new Graphics();
  private readonly crowd = new Graphics();
  private readonly runway = new Graphics();
  private readonly notes = new Graphics();
  private readonly glows = new Graphics();
  private readonly labels = new Container();
  private readonly deck = new Container();
  private readonly lit = new Graphics();
  private readonly parts: Partial<Record<ControlName, Container>> = {};
  private readonly sparks = new Container();
  private readonly pops = new Container();
  private readonly texture = light();
  private readonly live: Spark[] = [];
  private readonly popping: Pop[] = [];
  private readonly texts = new Map<number, Text>();
  private readonly flash: Partial<Record<ControlName, number>> = {};
  private view: View = { origin: { x: 0, y: 0 }, pxPerMm: 1, printed: false };
  private w = 1; private h = 1;
  private line = 1; // where the notes should be played
  private far = 0; // where they appear
  still = false; // reduced motion

  constructor(app: Application) {
    this.beams.blendMode = this.glows.blendMode = this.sparks.blendMode = this.lit.blendMode = 'add';
    app.stage.addChild(this.back, this.beams, this.bars, this.crowd, this.runway, this.notes, this.glows, this.labels, this.deck, this.lit, this.sparks, this.pops);
  }

  /** Tells the player something over the heads of the crowd, where it doesn't cover any notes. */
  shout(words: string): void { this.say(words, this.w / 2, this.far * 0.8, LIME, 0.55); }
  /** Counts them in, in the middle. */
  count(words: string): void { this.say(words, this.w / 2, (this.far + this.line) / 2, LIME, 1); }

  resize(w: number, h: number, view: View): void {
    Object.assign(this, { w, h, view });
    const top = view.origin.y - (D.frame.h / 2) * view.pxPerMm;
    this.line = top - G.lineMm * view.pxPerMm;
    this.far = Math.max(h * 0.17, 84);
    this.drawBack();
    this.drawDeck();
  }

  // ---- the runway, which gets narrower as it goes into the distance ----

  /** How big things are at a distance, from 1 at the line. */
  private size(d: number): number { return 1 / (1 + G.far * Math.max(-0.12, d)); }
  /** `x` in mm across, and `d` from 0 at the line to 1 where the notes appear. */
  private at(x: number, d: number): [number, number] {
    const k = this.size(d), end = 1 / (1 + G.far);
    return [this.view.origin.x + x * this.view.pxPerMm * k, this.line - (this.line - this.far) * ((1 - k) / (1 - end))];
  }
  private quad(g: Graphics, x0: number, x1: number, d0: number, d1: number): Graphics {
    return g.poly([...this.at(x0, d0), ...this.at(x1, d0), ...this.at(x1, d1), ...this.at(x0, d1)]);
  }
  /** A line through points on the runway. */
  private trace(g: Graphics, points: readonly (readonly [number, number])[], width: number, colour: number, alpha = 1): void {
    points.forEach(([x, d], i) => { const [px, py] = this.at(x, d); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
    g.stroke({ width, color: colour, alpha, cap: 'round', join: 'round' });
  }

  private drawBack(): void {
    const g = this.back.clear(), { w, h } = this;
    const steps = 24;
    for (let i = 0; i < steps; i++) { // a night club, darker towards the top
      const t = i / steps, mix = (a: number, b: number) => Math.round(a + (b - a) * t);
      g.rect(0, (h * i) / steps, w, h / steps + 1).fill((mix(8, 24) << 16) | (mix(8, 20) << 8) | mix(30, 74));
    }
  }

  private drawRunway(beat: number, seeBeats: number): void {
    const g = this.runway.clear();
    this.quad(g, RUNWAY[0], RUNWAY[4], -0.1, 1).fill({ color: DEEP, alpha: 0.93 });
    const tints = [CYAN, LIME, PINK, ORANGE];
    tints.forEach((c, i) => {
      const lit = Math.max(...(Object.keys(LANES) as ControlName[]).filter((k) => LANES[k].x > RUNWAY[i]! && LANES[k].x < RUNWAY[i + 1]!).map((k) => this.flash[k] ?? 0));
      this.quad(g, RUNWAY[i]!, RUNWAY[i + 1]!, -0.1, 1).fill({ color: c, alpha: 0.05 + lit * 0.16 });
    });
    for (let b = Math.ceil(beat); b < beat + seeBeats; b++) {
      const bar = b % 4 === 0;
      this.trace(g, [[RUNWAY[0], (b - beat) / seeBeats], [RUNWAY[4], (b - beat) / seeBeats]], bar ? 2.5 : 1, 0x8f95ff, bar ? 0.55 : 0.25);
    }
    RUNWAY.forEach((x, i) => this.trace(g, [[x, -0.1], [x, 1]], i % 4 ? 1.5 : 4, i % 4 ? 0x5c62c8 : 0xffffff, i % 4 ? 0.7 : 0.85));
    // Where to play them
    this.trace(g, [[RUNWAY[0], 0], [RUNWAY[4], 0]], 5, 0xffffff, 0.9);
    for (const k of PADS) {
      const [x, y] = this.at(LANES[k].x, 0), r = LANES[k].w * 0.43 * this.view.pxPerMm;
      g.ellipse(x, y, r, r * 0.42).fill({ color: DEEP, alpha: 0.9 }).stroke({ width: 5, color: COLOURS[k] });
      g.ellipse(x, y, r * 0.6, r * 0.25).fill({ color: COLOURS[k], alpha: 0.18 + 0.8 * (this.flash[k] ?? 0) });
    }
  }

  private drawTap(n: Playing, d: number): void {
    const { x: mm, w } = LANES[n.control], k = this.size(d), [x, y] = this.at(mm, d), r = w * 0.4 * this.view.pxPerMm * k, c = COLOURS[n.control], deep = r * 0.24;
    const fade = Math.min(1, (1 - d) * 5), g = this.notes;
    this.glows.ellipse(x, y, r * 1.3, r * 0.62).fill({ color: c, alpha: 0.22 * fade });
    g.ellipse(x, y + deep, r, r * 0.42).fill({ color: 0x05061a, alpha: fade });
    g.ellipse(x, y + deep * 0.5, r, r * 0.42).fill({ color: c, alpha: 0.55 * fade });
    g.ellipse(x, y, r, r * 0.42).fill({ color: c, alpha: fade });
    g.ellipse(x, y - r * 0.03, r * 0.66, r * 0.27).fill({ color: 0xffffff, alpha: 0.9 * fade });
    g.ellipse(x, y, r * 0.5, r * 0.19).fill({ color: c, alpha: fade });
  }

  private drawMove(n: Playing, start: number, end: number, beat: number): void {
    const { x, w } = LANES[n.control], c = COLOURS[n.control], g = this.notes, a = Math.max(-0.04, start), b = Math.min(1, end), half = w * 0.44;
    if (b <= a) return;
    this.quad(g, x - half, x + half, a, b).fill({ color: c, alpha: n.state === 'active' ? 0.5 : 0.32 });
    if (n.state === 'active') this.quad(g, x - half, x - half + half * 2 * n.progress, a, b).fill({ color: 0xffffff, alpha: 0.35 });
    for (const side of [-1, 1]) this.trace(g, [[x + side * half, a], [x + side * half, b]], 4 * this.size(a), c);
    for (const e of [start, end]) if (e > -0.04 && e < 1) this.trace(g, [[x - half, e], [x + half, e]], 6 * this.size(e), c);
    const inside = (d: number) => d > a && d < b, len = end - start;
    if (n.kind === 'scratch') { // back and forth
      const pts: [number, number][] = [];
      for (let i = 0; i <= 36; i++) { const d = start + (len * i) / 36; if (inside(d)) pts.push([x + Math.sin((i / 36) * TAU * 3) * half * 0.72, d]); }
      if (pts.length > 1) this.trace(g, pts, 9 * this.size(a), 0xffffff, 0.95);
      return;
    }
    const move = this.still ? 0 : (beat * 0.5) % 1;
    if (n.kind === 'turn') { // round arrows
      for (const f of [0.28, 0.72]) {
        const d = start + len * f, r = half * 0.62, deep = len * 0.17;
        if (d - deep < a || d + deep > b) continue;
        const p = (t: number, by = 1): [number, number] => [x + Math.cos(t) * r * by, d - Math.sin(t) * deep * by];
        const from = -0.35 * Math.PI, to = 1.35 * Math.PI, tip = n.dir > 0 ? to : from, back = n.dir > 0 ? to - 0.55 : from + 0.55;
        this.trace(g, Array.from({ length: 20 }, (_, i) => p(from + ((to - from) * i) / 19)), 7 * this.size(d), 0xffffff);
        this.trace(g, [p(back, 1.45), p(tip), p(back, 0.5)], 7 * this.size(d), 0xffffff);
      }
      return;
    }
    if (n.control === 'cross') {
      for (let i = 0; i < 6; i++) {
        const f = (i + move) / 6, mx = x + n.dir * (f - 0.5) * half * 1.7, m = (a + b) / 2, t = (b - a) * 0.26, tip = n.dir * 7;
        this.trace(g, [[mx - tip, m - t], [mx + tip, m], [mx - tip, m + t]], 9 * this.size(m), 0xffffff, 0.35 + 0.65 * f);
      }
      return;
    }
    for (let i = 0; i < 5; i++) {
      const f = (i + (n.dir > 0 ? move : 1 - move)) / 5, d = start + len * f, t = (len / 11) * n.dir;
      if (inside(d - Math.abs(t)) && inside(d + Math.abs(t))) this.trace(g, [[x - half * 0.6, d - t], [x, d + t], [x + half * 0.6, d - t]], 7 * this.size(d), 0xffffff, 0.95);
    }
  }

  /** What to do, in words, at the front of each move. */
  private label(n: Playing, start: number, end: number): void {
    let t = this.texts.get(n.id);
    if (!t) {
      const how = n.control === 'cross' ? (n.dir > 0 ? 'SLIDE TO B' : 'SLIDE TO A') : n.control === 'volume' ? (n.dir > 0 ? 'UP' : 'DOWN') : NAMES[n.control]!;
      t = new Text({ text: how, style: { ...FONT, fontSize: 64, fill: '#ffffff', stroke: { color: '#0a0b2a', width: 14, join: 'round' } } });
      t.anchor.set(0.5);
      this.texts.set(n.id, t);
      this.labels.addChild(t);
    }
    const d = Math.min(Math.max(start, 0) + 0.03 + (end - start) * 0.06, (Math.max(start, 0) + end) / 2), k = this.size(d), wide = n.control === 'cross' ? 60 : LANES[n.control].w * (n.control === 'platter' ? 0.62 : 0.86);
    const [x, y] = this.at(LANES[n.control].x, d);
    t.position.set(x, y);
    t.scale.set(Math.min((wide * this.view.pxPerMm * k) / (t.width / t.scale.x), (13 * this.view.pxPerMm * k) / 64));
    t.alpha = Math.min(1, (1 - start) * 5, Math.max(0, end * 12));
  }

  // ---- the deck ----

  private drawDeck(): void {
    for (const c of this.deck.removeChildren()) c.destroy({ children: true });
    for (const k of Object.keys(this.parts) as ControlName[]) delete this.parts[k];
    const { origin, pxPerMm: s, printed } = this.view, { w, h, corner } = D.frame;
    this.deck.position.set(origin.x, origin.y);
    this.lit.position.set(origin.x, origin.y);
    this.deck.scale.set(s); this.lit.scale.set(s);
    const body = this.deck.addChild(new Graphics());
    if (printed) {
      body.roundRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2, corner + 1).fill({ color: DEEP, alpha: 0.9 }).stroke({ width: 0.8, color: LIME });
      return;
    }
    const text = (words: string, x: number, y: number, size: number, colour: number | string = 0x9aa0e6, to: Container = this.deck) => {
      const t = to.addChild(new Text({ text: words, style: { ...FONT, fontSize: 48, fill: colour } }));
      t.anchor.set(0.5); t.scale.set(size / 48); t.position.set(x, y);
      return t;
    };
    body.roundRect(-w / 2, -h / 2 + 1.6, w, h, corner).fill(0x05061a)
      .roundRect(-w / 2, -h / 2, w, h, corner).fill(0x23265c)
      .roundRect(-w / 2 + 1.2, -h / 2 + 1.2, w - 2.4, h - 2.4, corner - 1).fill(NAVY).stroke({ width: 0.4, color: 0x4a4fa8 });
    const { platter: p } = D;
    body.circle(p.x, p.y, p.r + 1.6).fill(0x05061a).stroke({ width: 0.7, color: CYAN });
    const disc = (this.parts.platter = this.deck.addChild(new Container()));
    disc.position.set(p.x, p.y);
    const vinyl = disc.addChild(new Graphics());
    vinyl.circle(0, 0, p.r).fill(0x0d0e1c);
    for (let r = 15; r < p.r - 1; r += 1.7) vinyl.circle(0, 0, r).stroke({ width: 0.25, color: 0x3d4170, alpha: 0.8 });
    for (const a of [0.5, Math.PI + 0.5]) vinyl.moveTo(0, 0).arc(0, 0, p.r - 1, a, a + 0.5).lineTo(0, 0).fill({ color: 0xffffff, alpha: 0.06 });
    vinyl.circle(0, 0, 13).fill(CYAN).circle(0, 0, 13).stroke({ width: 0.7, color: 0xffffff });
    vinyl.roundRect(-1.1, -p.r + 1.5, 2.2, 11, 1).fill(0xffffff);
    text('TAPBITS', 0, -5.2, 5.2, 0x0a0b2a, disc);
    vinyl.circle(0, 0, 1.4).fill(DEEP);
    for (const k of ['gain', 'filter'] as const) {
      const { x, y, r } = D[k];
      for (let i = 0; i <= 10; i++) { const a = -Math.PI * 1.25 + (i / 10) * Math.PI * 1.5; body.moveTo(x + Math.cos(a) * (r + 0.7), y + Math.sin(a) * (r + 0.7)).lineTo(x + Math.cos(a) * (r + 2), y + Math.sin(a) * (r + 2)).stroke({ width: 0.5, color: VIOLET }); }
      const knob = (this.parts[k] = this.deck.addChild(new Container()));
      knob.position.set(x, y);
      const g = knob.addChild(new Graphics());
      g.circle(0, 0, r).fill(0x05061a);
      for (let i = 0; i < 16; i++) g.circle(Math.cos((i / 16) * TAU) * (r - 1.2), Math.sin((i / 16) * TAU) * (r - 1.2), 1.2).fill(0x3a3e85);
      g.circle(0, 0, r - 2).fill(0x34387c).stroke({ width: 0.5, color: 0x6c72d8 });
      g.roundRect(-0.9, -r + 1.5, 1.8, r - 4, 0.9).fill(VIOLET);
      text(k.toUpperCase(), x, y + r + 4, 4.2);
    }
    for (const k of SLIDES) {
      const { x, y, travel, across } = D[k], half = travel / 2, cl = 16, ct = 8.5;
      if (across) body.roundRect(x - half - 3, y - 1.5, travel + 6, 3, 1.5); else body.roundRect(x - 1.5, y - half - 3, 3, travel + 6, 1.5);
      body.fill(0x05061a).stroke({ width: 0.35, color: 0x4a4fa8 });
      for (let i = 0; i <= 8; i++) { const v = (i / 8) * travel - half; if (across) body.moveTo(x + v, y - 7.5).lineTo(x + v, y - 6); else body.moveTo(x + 6, y + v).lineTo(x + 7.5, y + v); body.stroke({ width: 0.35, color: ORANGE, alpha: 0.7 }); }
      const cap = (this.parts[k] = this.deck.addChild(new Container())), g = cap.addChild(new Graphics());
      const cw = across ? ct : cl, ch = across ? cl : ct;
      g.roundRect(-cw / 2, -ch / 2 + 0.8, cw, ch, 1.6).fill(0x05061a).roundRect(-cw / 2, -ch / 2, cw, ch, 1.6).fill(0xe9ebff).stroke({ width: 0.4, color: 0xffffff });
      if (across) g.roundRect(-0.7, -ch / 2 + 1.2, 1.4, ch - 2.4, 0.6).fill(ORANGE); else g.roundRect(-cw / 2 + 1.2, -0.7, cw - 2.4, 1.4, 0.6).fill(ORANGE);
    }
    text('A', D.cross.x - D.cross.travel / 2 - 9, D.cross.y, 7, ORANGE);
    text('B', D.cross.x + D.cross.travel / 2 + 9, D.cross.y, 7, ORANGE);
    text('VOLUME', D.volume.x, D.volume.y + D.volume.travel / 2 + 12, 4.2);
    for (const k of PADS) {
      const { x, y, w: pw, h: ph } = D[k], c = COLOURS[k], pad = (this.parts[k] = this.deck.addChild(new Container()));
      body.roundRect(x - pw / 2 - 0.4, y - ph / 2 - 0.4, pw + 0.8, ph + 2.2, 3.4).fill(0x05061a);
      pad.position.set(x, y);
      pad.addChild(new Graphics()).roundRect(-pw / 2 + 0.6, -ph / 2 + 0.6, pw - 1.2, ph - 1.2, 3).fill(c)
        .roundRect(-pw / 2 + 2.2, -ph / 2 + 2.2, pw - 4.4, ph - 4.4, 2).fill({ color: 0xffffff, alpha: 0.28 });
    }
  }

  private moveDeck(reader: DeckReader, world: DeckWorld | null, beat: number, spin: number): void {
    const g = this.lit.clear(), pulse = this.still ? 0.7 : 0.55 + 0.35 * Math.cos(beat * TAU);
    if (!this.view.printed) {
      for (const k of TURNS) if (this.parts[k]) this.parts[k].angle = reader.turns[k].turned + (k === 'platter' ? spin : 0);
      this.parts.cross?.position.set(D.cross.x + (reader.slides.cross.level - 0.5) * D.cross.travel, D.cross.y);
      this.parts.volume?.position.set(D.volume.x, D.volume.y - (reader.slides.volume.level - 0.5) * D.volume.travel);
      for (const k of PADS) this.parts[k]?.scale.set(reader.pads[k].held ? 0.94 : 1);
    }
    for (const n of world?.notes ?? []) {
      if (n.state !== 'active' || this.view.printed) continue;
      const c = COLOURS[n.control], d = D[n.control as 'platter'];
      if (n.kind === 'slide') {
        const { x, y, travel, across } = D[n.control as 'cross'], half = travel / 2 + 7;
        g.roundRect(across ? x - half : x - 10, across ? y - 10 : y - half, across ? half * 2 : 20, across ? 20 : half * 2, 5);
      } else g.circle(d.x, d.y, d.r + 1.5);
      g.stroke({ width: 1.8, color: c, alpha: pulse });
      this.arrow(g, n);
    }
    for (const k of PADS) {
      const f = this.flash[k] ?? 0, { x, y, w, h } = D[k];
      if (f > 0.02 && !this.view.printed) g.roundRect(x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2, 4).fill({ color: 0xffffff, alpha: 0.5 * f });
    }
  }

  /** Which way to go, on the deck itself. */
  private arrow(g: Graphics, n: Playing): void {
    const line = { width: 1.6, color: 0xffffff, cap: 'round', join: 'round' } as const;
    if (n.kind === 'turn') {
      const { x, y, r: knob } = D[n.control as 'gain'], r = knob * 0.62, a = -Math.PI / 2 + n.dir * 0.95, on = a - n.dir * 0.45;
      g.moveTo(x + Math.cos(-Math.PI / 2 - n.dir * 0.95) * r, y + Math.sin(-Math.PI / 2 - n.dir * 0.95) * r);
      g.arc(x, y, r, -Math.PI / 2 - n.dir * 0.95, a, n.dir < 0).stroke(line);
      g.moveTo(x + Math.cos(on) * r * 1.4, y + Math.sin(on) * r * 1.4).lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r).lineTo(x + Math.cos(on) * r * 0.55, y + Math.sin(on) * r * 0.55).stroke(line);
    } else if (n.kind === 'slide') {
      const { x, y, across, travel } = D[n.control as 'cross'];
      for (const v of [-0.22, 0, 0.22]) {
        const along = v * travel, t = 2.2 * n.dir;
        if (across) g.moveTo(x + along - t, y - 4).lineTo(x + along + t, y).lineTo(x + along - t, y + 4);
        else g.moveTo(x - 4, y + along + t).lineTo(x, y + along - t).lineTo(x + 4, y + along + t);
        g.stroke(line);
      }
    }
  }

  // ---- the crowd ----

  private drawClub(beat: number, levels: readonly number[], hype: number, time: number): void {
    const { w } = this, y = this.far, sway = this.still ? 0 : time, colours = [CYAN, PINK, LIME, ORANGE, VIOLET];
    const b = this.beams.clear();
    for (let i = 0; i < 5; i++) {
      const x = (w * (i + 0.5)) / 5, a = Math.sin(sway * 0.5 + i * 1.9) * 0.5, reach = y * 1.25, spread = w * 0.07;
      b.poly([x - 3, 0, x + 3, 0, x + Math.sin(a) * reach + spread, reach, x + Math.sin(a) * reach - spread, reach]).fill({ color: colours[i]!, alpha: 0.05 + 0.13 * hype });
    }
    const g = this.bars.clear(), n = levels.length, bw = w / n;
    levels.forEach((v, i) => {
      const tall = 4 + v * y * 0.5;
      g.roundRect(i * bw + bw * 0.14, y - tall, bw * 0.72, tall, 3).fill({ color: i % 2 ? 0x6a3fd0 : 0x4656e0, alpha: 0.75 });
    });
    const c = this.crowd.clear(), r = Math.max(9, w * 0.02), jump = this.still ? 0 : r * (0.25 + hype * 1.1), many = Math.ceil(w / (r * 2.1)) + 1;
    for (let i = 0; i < many; i++) {
      const x = i * r * 2.1, odd = (i * 7919) % 13 / 13, up = Math.abs(Math.sin((beat + (i % 2) * 0.12) * Math.PI)) * jump * (0.6 + odd * 0.6), cy = y - r * (0.7 + odd * 0.7) - up;
      c.circle(x, cy, r * 0.72).roundRect(x - r, cy + r * 0.6, r * 2, y - cy + r * 2, r * 0.8).fill(0x07081f);
      if (odd < hype) for (const s of [-1, 1]) c.moveTo(x + s * r * 0.8, cy + r).lineTo(x + s * r * 1.05, cy - r * 1.3).stroke({ width: r * 0.4, color: 0x07081f, cap: 'round' });
    }
    c.rect(0, y, w, this.h - y).fill({ color: 0x07081f, alpha: 0.5 });
  }

  // ---- what just happened ----

  hit(control: ControlName): void { this.flash[control] = 1; }

  graded(n: Playing, grade: Grade): void {
    const [x, y] = this.at(LANES[n.control].x, 0), c = COLOURS[n.control];
    this.say(grade === 'perfect' ? 'PERFECT' : grade === 'good' ? 'GOOD' : 'MISS', x, y - 34, grade === 'perfect' ? LIME : grade === 'good' ? 0xffffff : 0x9aa0e6, 0.42);
    if (grade === 'miss') return;
    this.flash[n.control] = 1;
    if (this.still) return;
    for (let i = 0; i < (grade === 'perfect' ? 16 : 8); i++) {
      const s = new Sprite(this.texture), a = -Math.PI * Math.random(), v = 90 + Math.random() * 280;
      s.anchor.set(0.5); s.tint = i % 3 ? c : 0xffffff; s.position.set(x, y); s.scale.set(0.25 + Math.random() * 0.4);
      this.sparks.addChild(s);
      this.live.push({ s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5, full: s.scale.x });
    }
  }

  private say(words: string, x: number, y: number, colour: number, size: number): void {
    const t = new Text({ text: words, style: { ...FONT, fontSize: 92, fill: colour, stroke: { color: '#0a0b2a', width: 16, join: 'round' } } });
    t.anchor.set(0.5); t.scale.set(Math.min(size, (this.w * 0.9) / t.width));
    t.position.set(Math.max(t.width / 2 + 4, Math.min(this.w - t.width / 2 - 4, x)), y);
    this.pops.addChild(t);
    this.popping.push({ t, life: size === 1 ? 0.42 : size > 0.5 ? 1 : 0.6 });
  }

  clear(): void {
    for (const t of this.texts.values()) t.destroy();
    this.texts.clear();
    for (const { t } of this.popping.splice(0)) t.destroy();
    for (const { s } of this.live.splice(0)) s.destroy();
  }

  /** `time` is how far through the music it is, in seconds. */
  draw(dt: number, time: number, world: DeckWorld | null, reader: DeckReader, levels: readonly number[], beatS: number, seeS: number, spin: number): void {
    const beat = time / beatS;
    this.drawClub(beat, levels, world?.hype ?? 0.3, time);
    this.drawRunway(beat, seeS / beatS);
    this.notes.clear(); this.glows.clear();
    const seen = new Set<number>();
    // The furthest first, so that nearer ones are on top.
    for (const n of (world?.notes ?? []).filter((k) => k.state !== 'done' && world!.startS(k) - time < seeS).reverse()) {
      const a = (world!.startS(n) - time) / seeS, b = (world!.endS(n) - time) / seeS;
      if (n.kind === 'tap') { this.drawTap(n, a); continue; }
      if (b < 0) continue;
      this.drawMove(n, a, b, beat);
      this.label(n, a, b);
      seen.add(n.id);
    }
    for (const [id, t] of this.texts) if (!seen.has(id)) { t.destroy(); this.texts.delete(id); }
    this.moveDeck(reader, world, beat, spin);
    for (const k of Object.keys(this.flash) as ControlName[]) this.flash[k] = Math.max(0, this.flash[k]! - dt * 5);
    for (let i = this.live.length; i--;) {
      const p = this.live[i]!;
      p.life -= dt;
      if (p.life <= 0) { p.s.destroy(); this.live.splice(i, 1); continue; }
      p.vy += 700 * dt;
      p.s.position.set(p.s.x + p.vx * dt, p.s.y + p.vy * dt);
      p.s.scale.set(p.full * p.life * 2);
    }
    for (let i = this.popping.length; i--;) {
      const p = this.popping[i]!;
      p.life -= dt;
      if (p.life <= 0) { p.t.destroy(); this.popping.splice(i, 1); continue; }
      p.t.alpha = Math.min(1, p.life * 4);
      if (!this.still) p.t.y -= 45 * dt;
    }
  }
}
