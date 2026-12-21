import { CONFIG } from '../config';
import { drawEffects } from '../duel/render';
import { drawIcon, SIDE_COLOURS } from '../ember/render';
import type { Effects } from '../game/effects';
import { OUT, type ShowdownWorld, type Side, type Terrain } from './world';

/**
 * A plain board for trying out the rules, seen from above, with each team's
 * cards down its own side. Units are CSS pixels.
 */

const S = CONFIG.showdown;
const TAU = Math.PI * 2;
const FONT = 'system-ui, sans-serif';
const GOOD = '#7ee0a1', BAD = '#ff6b6b', GOLD = '#ffd166', SKY = '#8df3ff';
export const TERRAIN: Record<Terrain, { fill: string; name: string; help: string }> = {
  plain: { fill: '#18223a', name: '', help: '' },
  hill: { fill: '#5b4a30', name: 'Hill', help: `+${S.hill} attack` },
  forest: { fill: '#1d4a30', name: 'Forest', help: `+${S.forest} defence` },
  spring: { fill: '#1b5466', name: 'Spring', help: `+${S.spring} life` },
  gone: { fill: '#05070d', name: '', help: '' },
};

export interface Spot { x: number; y: number }

/** Where everything goes on a screen of this size. */
export class ShowdownLayout {
  readonly square: number;
  readonly left: number;
  readonly top: number;
  readonly cardWidth: number;

  constructor(
    readonly width: number, readonly height: number, readonly columns: number, readonly rows: number,
    /** Each team's cards take a strip down its own side, unless the squares need the room. */
    readonly strips = true,
  ) {
    this.square = Math.max(1, Math.min(width / (columns + (strips ? 1.7 : 0)), height / rows));
    this.cardWidth = Math.max(1, Math.min(this.square * 0.85, (width - this.square * columns) / 2 - 12));
    this.left = (width - this.square * columns) / 2;
    this.top = (height - this.square * rows) / 2;
  }

  box(cell: number): { x: number; y: number; w: number; h: number } {
    const s = this.square;
    return { x: this.left + (cell % this.columns) * s, y: this.top + Math.floor(cell / this.columns) * s, w: s, h: s };
  }

  middle(cell: number): Spot {
    const b = this.box(cell);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  }

  cellAt(x: number, y: number): number {
    const c = Math.floor((x - this.left) / this.square), r = Math.floor((y - this.top) / this.square);
    return c < 0 || r < 0 || c >= this.columns || r >= this.rows ? -1 : r * this.columns + c;
  }

  /** The strip of cards for a side. */
  card(side: Side, slot: number): { x: number; y: number; w: number; h: number } {
    const w = this.cardWidth, gap = 6;
    const h = Math.min(w * 1.15, (this.height - gap * 5) / 4);
    const x = side === 0 ? this.left / 2 : this.width - this.left / 2; // the middle of the card
    const top = (this.height - (h * 4 + gap * 3)) / 2;
    return { x, y: top + slot * (h + gap), w, h };
  }
}

export type Mark = { kind: 'go' } | { kind: 'attack'; text: string } | { kind: 'jump'; text: string };
export interface Floating { text: string; at: Spot; age: number; colour: string }
export interface ShowdownView {
  clock: number;
  shown: readonly Spot[]; // where each fighter is drawn
  marks: ReadonlyMap<number, Mark>;
  floating: readonly Floating[];
  active: boolean; // the side to play can play now
}

export function drawShowdown(
  ctx: CanvasRenderingContext2D, layout: ShowdownLayout, world: ShowdownWorld, fx: Effects, view: ShowdownView,
): void {
  const { width, height } = layout;
  ctx.fillStyle = '#0b0f1b';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  if (fx.shake > 0 && !fx.reducedMotion) {
    ctx.translate((Math.random() - 0.5) * fx.shake * 3, (Math.random() - 0.5) * fx.shake * 3);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = ctx.lineCap = 'round';
  for (let cell = 0; cell < world.cellCount; cell++) drawSquare(ctx, layout, world, cell, view.clock);
  drawChanges(ctx, layout, world, view.clock);
  view.marks.forEach((m, cell) => drawMark(ctx, layout, cell, m));
  for (const side of [0, 1] as const) {
    const id = world.fighter(side);
    if (id >= 0) drawFighter(ctx, layout, world, id, view.shown[id] ?? layout.middle(world.state.pieces[id]!.at), view);
  }
  if (layout.strips) for (const side of [0, 1] as const) drawTeam(ctx, layout, world, side);
  for (const f of view.floating) {
    const t = f.age / 1.4;
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.fillStyle = f.colour;
    ctx.font = `800 ${Math.round(layout.square * 0.24)}px ${FONT}`;
    ctx.fillText(f.text, f.at.x, f.at.y - layout.square * (0.35 + t * 0.4));
  }
  ctx.globalAlpha = 1;
  drawEffects(ctx, fx);
  ctx.restore();
}

function drawSquare(ctx: CanvasRenderingContext2D, layout: ShowdownLayout, world: ShowdownWorld, cell: number, clock: number): void {
  const b = layout.box(cell), s = layout.square;
  const terrain = world.state.cells[cell]!;
  ctx.fillStyle = TERRAIN[terrain].fill;
  ctx.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  const u = s / 100;
  if (terrain === 'hill') {
    ctx.fillStyle = '#7d6743';
    ctx.beginPath();
    ctx.moveTo(-34 * u, 22 * u); ctx.lineTo(-8 * u, -18 * u); ctx.lineTo(4 * u, 0); ctx.lineTo(14 * u, -12 * u); ctx.lineTo(36 * u, 22 * u);
    ctx.fill();
  } else if (terrain === 'forest') {
    ctx.fillStyle = '#2e7048';
    for (const [x, y, r] of [[-20, -4, 13], [6, -14, 15], [20, 8, 12], [-6, 12, 11]] as const) {
      ctx.beginPath();
      ctx.arc(x * u, y * u, r * u, 0, TAU);
      ctx.fill();
    }
  } else if (terrain === 'spring') {
    ctx.strokeStyle = SKY;
    ctx.lineWidth = 2.5 * u;
    for (let i = 0; i < 3; i++) {
      const r = ((clock * 0.5 + i / 3) % 1) * 34 * u;
      ctx.globalAlpha = 1 - r / (34 * u);
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.6, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === 'gone') {
    ctx.strokeStyle = '#1b2236';
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(-30 * u, -20 * u); ctx.lineTo(-5 * u, 0); ctx.lineTo(-12 * u, 25 * u);
    ctx.moveTo(-5 * u, 0); ctx.lineTo(28 * u, -10 * u);
    ctx.stroke();
  }
  ctx.restore();
  const { name, help } = TERRAIN[terrain];
  if (name) {
    ctx.fillStyle = 'rgba(230, 238, 252, 0.75)';
    ctx.font = `700 ${Math.round(s * 0.11)}px ${FONT}`;
    ctx.fillText(`${name} ${help}`, b.x + b.w / 2, b.y + b.h - s * 0.1);
  }
}

/** What happens at the end of the round, shown from the start of it. */
function drawChanges(ctx: CanvasRenderingContext2D, layout: ShowdownLayout, world: ShowdownWorld, clock: number): void {
  const s = layout.square, pulse = 0.55 + 0.45 * Math.sin(clock * 5);
  for (const { cell, to } of world.state.next) {
    const b = layout.box(cell);
    ctx.save();
    ctx.setLineDash([s * 0.06, s * 0.05]);
    ctx.lineWidth = Math.max(2, s * 0.03);
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = to === 'lightning' ? GOLD : to === 'gone' ? BAD : TERRAIN[to].fill === TERRAIN.plain.fill ? '#9aa6c4' : lighten(to);
    ctx.strokeRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8);
    ctx.restore();
    ctx.font = `700 ${Math.round(s * 0.11)}px ${FONT}`;
    ctx.fillStyle = to === 'lightning' ? GOLD : to === 'gone' ? BAD : '#dfe6f7';
    const text = to === 'lightning' ? 'Lightning' : to === 'gone' ? 'Crumbling' : to === 'plain' ? 'Clearing' : `${TERRAIN[to].name} growing`;
    ctx.fillText(text, b.x + b.w / 2, b.y + s * 0.12);
    if (to === 'lightning') {
      ctx.save();
      ctx.translate(b.x + b.w * 0.82, b.y + b.h * 0.3);
      ctx.scale(s / 160, s / 160);
      ctx.fillStyle = GOLD;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.moveTo(4, -16); ctx.lineTo(-8, 2); ctx.lineTo(0, 2); ctx.lineTo(-4, 16); ctx.lineTo(8, -2); ctx.lineTo(0, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

const lighten = (t: Terrain) => ({ hill: '#c9a46a', forest: '#5fd08a', spring: SKY, plain: '#9aa6c4', gone: BAD })[t];

function drawMark(ctx: CanvasRenderingContext2D, layout: ShowdownLayout, cell: number, m: Mark): void {
  const b = layout.box(cell), s = layout.square, c = layout.middle(cell);
  if (m.kind === 'go' || m.kind === 'jump') {
    ctx.fillStyle = m.kind === 'go' ? 'rgba(126, 224, 161, 0.18)' : 'rgba(255, 209, 102, 0.2)';
    ctx.fillRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
    ctx.strokeStyle = m.kind === 'go' ? GOOD : GOLD;
    ctx.lineWidth = Math.max(2, s * 0.025);
    ctx.strokeRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
    if (m.kind === 'jump') {
      ctx.fillStyle = GOLD;
      ctx.font = `800 ${Math.round(s * 0.16)}px ${FONT}`;
      ctx.fillText(m.text, c.x, c.y);
    }
    return;
  }
  // The other fighter can be attacked, and this is how much it would lose.
  ctx.strokeStyle = BAD;
  ctx.lineWidth = Math.max(3, s * 0.04);
  ctx.beginPath();
  ctx.arc(c.x, c.y, s * 0.44, 0, TAU);
  ctx.stroke();
  badge(ctx, c.x + s * 0.3, c.y - s * 0.32, m.text, BAD, s);
}

function badge(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, colour: string, s: number): void {
  ctx.font = `800 ${Math.round(s * 0.15)}px ${FONT}`;
  const w = ctx.measureText(text).width / 2 + s * 0.06, h = s * 0.12;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x - w, y - h, w * 2, h * 2, h);
  ctx.fill();
  ctx.fillStyle = '#0b0f1b';
  ctx.fillText(text, x, y + 1);
}

function drawFighter(
  ctx: CanvasRenderingContext2D, layout: ShowdownLayout, world: ShowdownWorld, id: number, at: Spot, view: ShowdownView,
): void {
  const p = world.state.pieces[id]!, s = layout.square, r = s * 0.36;
  const mine = view.active && p.side === world.state.turn;
  if (mine) {
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(view.clock * 4);
    ctx.lineWidth = Math.max(2, s * 0.03);
    ctx.beginPath();
    ctx.arc(at.x, at.y, r + s * 0.06, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#0d1426';
  ctx.strokeStyle = SIDE_COLOURS[p.side];
  ctx.lineWidth = Math.max(3, s * 0.05);
  ctx.beginPath();
  ctx.arc(at.x, at.y, r, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.translate(at.x, at.y - s * 0.03);
  ctx.scale(r / 15, r / 15);
  ctx.fillStyle = SIDE_COLOURS[p.side];
  drawIcon(ctx, p.kind);
  ctx.restore();
  if (p.shield) {
    ctx.strokeStyle = SKY;
    ctx.lineWidth = Math.max(2, s * 0.025);
    ctx.setLineDash([s * 0.05, s * 0.03]);
    ctx.beginPath();
    ctx.arc(at.x, at.y, r + s * 0.09, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  lifeBar(ctx, at.x - r, at.y + r * 0.78, r * 2, Math.max(5, s * 0.07), p.life, p.max, s);
}

function lifeBar(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, life: number, max: number, s: number,
): void {
  ctx.fillStyle = '#05070d';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  const k = Math.max(0, life / max);
  ctx.fillStyle = k > 0.5 ? GOOD : k > 0.25 ? GOLD : BAD;
  if (k > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * k), h, h / 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(Math.max(10, s * 0.11))}px ${FONT}`;
  ctx.fillText(`${life}`, x + w / 2, y + h / 2 + s * 0.08);
}

/** The four cards of a team down its side of the board. */
function drawTeam(ctx: CanvasRenderingContext2D, layout: ShowdownLayout, world: ShowdownWorld, side: Side): void {
  const team = world.state.pieces.map((p, id) => ({ p, id })).filter(({ p }) => p.side === side);
  const s = layout.square;
  team.forEach(({ p }, slot) => {
    const b = layout.card(side, slot);
    const out = p.at === OUT, fighting = p.at >= 0;
    ctx.globalAlpha = out ? 0.35 : 1;
    ctx.fillStyle = fighting ? '#22304f' : '#131b30';
    ctx.strokeStyle = SIDE_COLOURS[side];
    ctx.lineWidth = fighting ? 3 : 1;
    ctx.beginPath();
    ctx.roundRect(b.x - b.w / 2, b.y, b.w, b.h, 6);
    ctx.fill();
    ctx.stroke();
    const icon = Math.min(b.w, b.h) * 0.22;
    ctx.save();
    ctx.translate(b.x - b.w / 2 + icon * 1.2, b.y + icon * 1.2);
    ctx.scale(icon / 13, icon / 13);
    ctx.fillStyle = SIDE_COLOURS[side];
    drawIcon(ctx, p.kind);
    ctx.restore();
    const text = Math.max(10, Math.min(b.h * 0.16, s * 0.12));
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8eefc';
    ctx.font = `800 ${Math.round(text)}px ${FONT}`;
    ctx.fillText(`${p.attack + world.state.rage[side] * S.rage}`, b.x - b.w / 2 + icon * 2.6, b.y + icon * 0.8);
    ctx.fillStyle = '#9fb0d6';
    ctx.fillText(`${p.defence}`, b.x - b.w / 2 + icon * 2.6, b.y + icon * 1.7);
    ctx.font = `600 ${Math.round(text * 0.6)}px ${FONT}`;
    ctx.fillStyle = '#9fb0d6';
    ctx.textAlign = 'right';
    ctx.fillText('ATK', b.x + b.w / 2 - 4, b.y + icon * 0.8);
    ctx.fillText('DEF', b.x + b.w / 2 - 4, b.y + icon * 1.7);
    ctx.textAlign = 'center';
    if (out) {
      ctx.fillStyle = BAD;
      ctx.font = `800 ${Math.round(text)}px ${FONT}`;
      ctx.fillText('Out', b.x, b.y + b.h * 0.72);
    } else {
      lifeBar(ctx, b.x - b.w / 2 + 6, b.y + b.h * 0.62, b.w - 12, Math.max(5, b.h * 0.09), p.life, p.max, s * 0.8);
    }
    if (p.powers.length > 0 || p.shield) {
      ctx.fillStyle = GOLD;
      ctx.font = `700 ${Math.round(text * 0.7)}px ${FONT}`;
      ctx.fillText(`${p.powers.length} power${p.powers.length === 1 ? '' : 's'}`, b.x, b.y + b.h * 0.9);
    }
    ctx.globalAlpha = 1;
  });
}
