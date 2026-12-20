import { CONFIG } from '../config';
import {
  padPosition, type Contacts, type Departure, type DepartureTrial, type PadDef, type PadId, type PieceProfile, type PieceTracker, type TouchPoint,
} from '../piece';

export const PAD_COLOURS: Record<PadId, string> = {
  TAIL: '#5ab4ff', LEFT: '#7ee0a1', RIGHT: '#ffd166', LIFT: '#c792ff', FIRE: '#ff6b6b',
};
const STRAY = '#8a94ad';
const TAU = Math.PI * 2;

/** Match the canvas to its box and return a context that draws in CSS px. */
export function prepareCanvas(
  canvas: HTMLCanvasElement,
): { ctx: CanvasRenderingContext2D; w: number; h: number } {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

/** Outline the body, in mm: round, with a narrow, rounded nose. */
function traceBody(ctx: CanvasRenderingContext2D): void {
  const r = CONFIG.body.widthMm / 2;
  ctx.beginPath();
  const nr = CONFIG.body.noseRadiusMm;
  const nx = CONFIG.body.lengthMm - r - nr; // centre of the rounded nose
  const a = Math.acos((r - nr) / nx); // where the straight sides touch both circles
  ctx.arc(0, 0, r, a, TAU - a);
  ctx.arc(nx, 0, nr, -a, a);
  ctx.closePath();
}

function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number, s: number): void {
  ctx.strokeStyle = '#131b31';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const step = CONFIG.lab.gridMm * s;
  for (let x = step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
}

/** Outline a board game base, in mm: a band stretched round its pads. */
function traceBase(ctx: CanvasRenderingContext2D, pads: readonly PadDef[]): void {
  const rim = CONFIG.body.padDiameterMm / 2 + 0.5;
  const at = pads.filter((p) => p.kind === 'rigid')
    .sort((p, q) => Math.atan2(p.y, p.x) - Math.atan2(q.y, q.x));
  ctx.beginPath();
  at.forEach((p, i) => {
    const before = at[(i + at.length - 1) % at.length]!, after = at[(i + 1) % at.length]!;
    const out = (from: PadDef, to: PadDef) => Math.atan2(to.y - from.y, to.x - from.x) - Math.PI / 2;
    ctx.arc(p.x, p.y, rim, out(before, p), out(p, after));
  });
  ctx.closePath();
}

export interface PieceLook {
  name: string;
  colour: string;
}

/** Several pieces at once, each in its own colour with its name above it. */
export function drawPieces(
  canvas: HTMLCanvasElement, touches: readonly TouchPoint[], trackers: readonly PieceTracker[],
  profiles: readonly PieceProfile[], looks: readonly PieceLook[], s: number,
): void {
  const { ctx, w, h } = prepareCanvas(canvas);
  drawGrid(ctx, w, h, s);
  const padR = (CONFIG.body.padDiameterMm / 2) * s;
  const known = new Set<number>();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  trackers.forEach(({ state, debug }, i) => {
    for (const id of debug.touchIds.values()) known.add(id);
    if (state.status === 'ABSENT' || state.status === 'LIFTED') return;
    const held = state.status === 'TRACKING';
    const x = state.x * s, y = state.y * s;
    ctx.strokeStyle = ctx.fillStyle = looks[i]!.colour;
    const { pads } = profiles[i]!;
    const hasNose = pads.some((p) => p.kind === 'trigger');
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.heading);
    ctx.scale(s, s);
    if (hasNose) traceBody(ctx); else traceBase(ctx, pads);
    ctx.restore(); // before stroking, so the line keeps its width
    ctx.globalAlpha = held ? 0.18 : 0.08;
    ctx.fill();
    ctx.globalAlpha = held ? 1 : 0.6;
    ctx.lineWidth = 3;
    ctx.setLineDash(held ? [] : [8, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const pad of pads) {
      const down = debug.touchIds.has(pad.id);
      const at = padPosition(pad, state);
      ctx.beginPath();
      ctx.arc(at.x * s, at.y * s, padR * (pad.kind === 'trigger' ? 0.8 : 1), 0, TAU);
      ctx.lineWidth = 1.5;
      if (down) ctx.fill(); else ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // The piece hides what is under it, so the name goes above.
    const above = y - (CONFIG.body.lengthMm - CONFIG.body.widthMm / 2 + 8) * s;
    ctx.font = '700 28px system-ui, sans-serif';
    ctx.fillText(looks[i]!.name, x, above > 24 ? above : 2 * y - above);
  });
  ctx.fillStyle = STRAY;
  for (const t of touches) {
    if (known.has(t.id)) continue;
    ctx.beginPath();
    ctx.arc(t.x, t.y, padR * 0.55, 0, TAU);
    ctx.fill();
  }
}

export interface SurfaceView {
  touches: readonly TouchPoint[];
  tracker: PieceTracker;
  profile: PieceProfile;
  pxPerMm: number;
  prompt: string | null;
  /** 0 to 1 while calibrating, otherwise null. */
  holdProgress: number | null;
  /** Given while calibrating: shown around the piece instead of the pad labels. */
  contacts?: Contacts | null;
}

export function drawSurface(canvas: HTMLCanvasElement, view: SurfaceView): void {
  const { ctx, w, h } = prepareCanvas(canvas);
  const { tracker, profile, pxPerMm: s, touches } = view;

  drawGrid(ctx, w, h, s);

  const { state, debug } = tracker;
  const cx = state.x * s, cy = state.y * s;
  const bodyR = (CONFIG.body.lengthMm - CONFIG.body.widthMm / 2) * s; // out to the nose
  const padR = (CONFIG.body.padDiameterMm / 2) * s;

  if (state.status !== 'ABSENT') {
    const live = state.status === 'TRACKING';
    ctx.strokeStyle = live ? '#e8eefc' : '#4b587a';
    ctx.lineWidth = 2;
    ctx.setLineDash(live ? [] : [8, 8]);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.heading);
    ctx.scale(s, s);
    traceBody(ctx);
    ctx.restore(); // before stroking, so the line keeps its width
    ctx.stroke();
    ctx.setLineDash([]);

    // The arrow starts outside the body so the piece does not hide it.
    const hx = Math.cos(state.heading), hy = Math.sin(state.heading);
    const from = bodyR + 2 * s, to = bodyR + 16 * s, barb = 4 * s;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + hx * from, cy + hy * from);
    ctx.lineTo(cx + hx * to, cy + hy * to);
    for (const side of [-1, 1]) {
      ctx.moveTo(cx + hx * to, cy + hy * to);
      ctx.lineTo(cx + hx * (to - barb) - hy * barb * side, cy + hy * (to - barb) + hx * barb * side);
    }
    ctx.stroke();

    const pose = { x: state.x, y: state.y, heading: state.heading };
    ctx.lineWidth = 1.5;
    for (const pad of profile.pads) {
      const at = padPosition(pad, pose);
      ctx.strokeStyle = PAD_COLOURS[pad.id];
      ctx.globalAlpha = live ? 0.9 : 0.35;
      ctx.beginPath();
      const r = pad.kind === 'trigger' ? (CONFIG.body.firePadDiameterMm / 2) * s : padR;
      ctx.arc(at.x * s, at.y * s, r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const padOf = new Map([...debug.touchIds].map(([pad, id]) => [id, pad]));
  ctx.font = '600 13px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const t of touches) {
    const pad = padOf.get(t.id);
    const colour = pad ? PAD_COLOURS[pad] : STRAY;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(t.x, t.y, padR * 0.55, 0, TAU);
    ctx.fill();

    if (view.contacts) continue;

    // Labels sit outside the piece, joined to their touch by a line. LIFT is
    // at the centre and FIRE is behind the arrow, so both go off to one side.
    let angle = -Math.PI / 2, ox = t.x, oy = t.y, reach = 12 * s;
    if (pad) {
      ox = cx; oy = cy; reach = bodyR + 8 * s;
      angle = Math.atan2(t.y - cy, t.x - cx);
      if (pad === 'LIFT') angle = state.heading + Math.PI * 0.75;
      if (pad === 'FIRE') angle = state.heading - Math.PI * 0.16;
    }
    const lx = ox + Math.cos(angle) * reach, ly = oy + Math.sin(angle) * reach;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const lines = [`${pad ?? 'unassigned'} #${t.id}`,
      `${(t.x / s).toFixed(1)}, ${(t.y / s).toFixed(1)}`];
    const tw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 10;
    ctx.fillStyle = 'rgba(7, 11, 22, 0.85)';
    ctx.fillRect(lx - tw / 2, ly - 18, tw, 36);
    ctx.fillStyle = colour;
    ctx.fillText(lines[0]!, lx, ly - 8);
    ctx.fillText(lines[1]!, lx, ly + 8);
  }

  // The piece hides its own pads, so the count goes around and above it.
  if (view.contacts && touches.length > 0) {
    const { touching, needed } = view.contacts;
    const all = touching === needed;
    const mx = touches.reduce((a, t) => a + t.x, 0) / touches.length;
    const my = touches.reduce((a, t) => a + t.y, 0) / touches.length;
    const r = bodyR + 5 * s;
    ctx.strokeStyle = all ? '#26314f' : '#ffb454';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = all ? '#7ee0a1' : '#ffb454';
    ctx.font = '700 28px system-ui, sans-serif';
    ctx.fillText(`${touching} of ${needed}`, mx, my - r - 26 > 80 ? my - r - 26 : my + r + 26);
  }

  if (view.holdProgress !== null && touches.length > 0) {
    const mx = touches.reduce((a, t) => a + t.x, 0) / touches.length;
    const my = touches.reduce((a, t) => a + t.y, 0) / touches.length;
    ctx.strokeStyle = '#7ee0a1';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(mx, my, bodyR + 5 * s, -Math.PI / 2, -Math.PI / 2 + TAU * view.holdProgress);
    ctx.stroke();
  }

  if (view.prompt) {
    ctx.font = '600 20px system-ui, sans-serif';
    const tw = Math.min(w - 16, ctx.measureText(view.prompt).width + 32);
    ctx.fillStyle = '#1c2745';
    ctx.fillRect((w - tw) / 2, 12, tw, 44);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(view.prompt, w / 2, 35, tw - 16);
  }
}

/** The pads enlarged and the way round they are on the glass: filled when touching. */
export function drawContacts(canvas: HTMLCanvasElement, c: Contacts, pxPerMm: number): void {
  const { ctx, w, h } = prepareCanvas(canvas);
  const s = CONFIG.lab.contactPxPerMm;
  const r = (CONFIG.body.padDiameterMm / 2) * s;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!c.pads) {
    ctx.fillStyle = '#8a94ad';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(c.touching ? 'One touch so far' : 'Nothing touching yet', w / 2, h / 2);
    return;
  }
  const centre = c.pads.find((p) => p.id === 'LIFT')!;
  const zoom = s / pxPerMm;
  const at = (p: { x: number; y: number }) => ({ x: w / 2 + (p.x - centre.x) * zoom, y: h / 2 + (p.y - centre.y) * zoom });
  for (const p of c.others) {
    const q = at(p);
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(Math.min(w - 8, Math.max(8, q.x)), Math.min(h - 8, Math.max(8, q.y)), 7, 0, TAU);
    ctx.fill();
  }
  for (const p of c.pads) {
    const q = at(p);
    const colour = p.touching ? '#7ee0a1' : '#ffb454';
    ctx.beginPath();
    ctx.arc(q.x, q.y, r, 0, TAU);
    ctx.lineWidth = 3;
    ctx.strokeStyle = colour;
    ctx.setLineDash(p.touching ? [] : [6, 5]);
    if (p.touching) { ctx.fillStyle = colour; ctx.fill(); }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = p.touching ? '#070b16' : colour;
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText(p.touching ? '\u2713' : '?', q.x, q.y + 1);
  }
}

/** When each pad was on the glass, as start and end times. */
export class PadHistory {
  private readonly spans = new Map<PadId, { from: number; to: number | null }[]>();

  clear(): void {
    this.spans.clear();
  }

  update(t: number, present: ReadonlyMap<PadId, number>, pads: readonly { id: PadId }[]): void {
    for (const { id } of pads) {
      let list = this.spans.get(id);
      if (!list) this.spans.set(id, (list = []));
      const last = list.at(-1);
      const open = last !== undefined && last.to === null;
      if (present.has(id) && !open) list.push({ from: t, to: null });
      else if (!present.has(id) && open) last.to = t;
      while (list[0]?.to != null && list[0].to < t - CONFIG.lab.timelineMs) list.shift();
    }
  }

  draw(canvas: HTMLCanvasElement, now: number, pads: readonly { id: PadId }[]): void {
    const { ctx, w, h } = prepareCanvas(canvas);
    const left = 46, row = h / pads.length;
    const start = now - CONFIG.lab.timelineMs;
    const toX = (t: number) =>
      left + ((Math.max(t, start) - start) / CONFIG.lab.timelineMs) * (w - left);
    ctx.font = '11px ui-monospace, Menlo, monospace';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#26314f';
    ctx.beginPath();
    for (let s = 0; s <= CONFIG.lab.timelineMs; s += 500) {
      ctx.moveTo(toX(now - s), 0);
      ctx.lineTo(toX(now - s), h);
    }
    ctx.stroke();
    pads.forEach(({ id }, i) => {
      ctx.fillStyle = PAD_COLOURS[id];
      ctx.fillText(id, 0, row * (i + 0.5));
      for (const s of this.spans.get(id) ?? []) {
        if (s.to !== null && s.to < start) continue;
        const x = toX(s.from);
        ctx.fillRect(x, row * i + 4, Math.max(1, toX(s.to ?? now) - x), row - 8);
      }
    });
  }
}

/** A time axis in ms that starts at the first pad leaving, with the threshold on it. */
function drawAxis(
  ctx: CanvasRenderingContext2D, w: number, h: number, left: number, longest: number, threshold: number,
): (ms: number) => number {
  const span = Math.max(CONFIG.lab.spreadChartMs, longest * 1.1, threshold * 1.2);
  const toX = (ms: number) => left + (ms / span) * (w - left - 6);
  const step = [10, 20, 50, 100, 200, 500].find((s) => span / s <= 6) ?? 1000;
  ctx.font = '11px ui-monospace, Menlo, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#26314f';
  ctx.fillStyle = '#a9b4cf';
  ctx.beginPath();
  for (let ms = 0; ms <= span; ms += step) {
    ctx.moveTo(toX(ms), 0);
    ctx.lineTo(toX(ms), h - 16);
    if (toX(ms) < w - 12) ctx.fillText(String(ms), toX(ms), h - 7);
  }
  ctx.stroke();
  ctx.strokeStyle = '#e8eefc';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(toX(threshold), 0);
  ctx.lineTo(toX(threshold), h - 16);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'left';
  return toX;
}

/** How long each pad stayed after the first one left, in ms. */
export function drawDeparture(canvas: HTMLCanvasElement, d: Departure, threshold: number): void {
  const { ctx, w, h } = prepareCanvas(canvas);
  const toX = drawAxis(ctx, w, h, 46, d.spreadMs, threshold);
  const row = (h - 16) / d.order.length, first = d.order[0]!.t;
  d.order.forEach(({ pad, t }, i) => {
    ctx.fillStyle = pad ? PAD_COLOURS[pad] : STRAY;
    ctx.fillText(pad ?? 'Pad', 0, row * (i + 0.5));
    ctx.fillRect(toX(0), row * i + 4, Math.max(2, toX(t - first) - toX(0)), row - 8);
  });
}

/** Every try in the test as a dot, so any overlap between the two is easy to see. */
export function drawTrials(
  canvas: HTMLCanvasElement, trials: readonly DepartureTrial[], threshold: number,
): void {
  const { ctx, w, h } = prepareCanvas(canvas);
  const longest = Math.max(...trials.map((t) => t.departure.spreadMs));
  const toX = drawAxis(ctx, w, h, 62, longest, threshold);
  const row = (h - 16) / 2;
  (['release', 'lift'] as const).forEach((label, i) => {
    ctx.fillStyle = label === 'lift' ? '#c792ff' : '#ffd166';
    ctx.fillText(label === 'lift' ? 'Lifted' : 'Let go', 0, row * (i + 0.5));
    trials.filter((t) => t.label === label).forEach((t, n, all) => {
      // Spread out vertically, so equal times don't hide each other.
      const y = row * i + 6 + ((row - 12) * n) / Math.max(1, all.length - 1);
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(toX(t.departure.spreadMs), y, 3, 0, TAU);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  });
}
