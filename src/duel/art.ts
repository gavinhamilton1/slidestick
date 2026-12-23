import { Rectangle, Texture } from 'pixi.js';

// The files go inside the page as text, because the games are one file that also runs from disk.
const files = import.meta.glob<string>(['../../assets/duel/*.svg', '!**/cover.svg'], { eager: true, query: '?raw', import: 'default' });

const source = (name: string): string => {
  const svg = files[`../../assets/duel/${name}.svg`];
  if (!svg) throw new Error(`There is no artwork called ${name}`);
  return svg;
};
const address = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

/** For use in the menus. */
export function picture(name: string, alt: string): HTMLImageElement {
  const img = new Image();
  img.src = address(source(name));
  img.alt = alt;
  return img;
}

/** How many frames are in a row in each burst. */
const FRAMES = { 'goal-blue': 8, 'goal-orange': 8, hit: 5, freeze: 6 } as const;
export type Burst = keyof typeof FRAMES;
const MAX_SIDE = 4096; // pixels, which every tablet can manage
const SINGLES = [
  'ring-blue', 'ring-orange', 'ring-frozen', 'piece-blue', 'piece-orange', 'puck-blue', 'puck-orange',
  'trail-blue', 'trail-orange', 'goal-glow', 'turn-arrow',
];

/** Where the arena's walls can be stretched, in mm across and down the drawing. The rest keeps its shape. */
const DRAWN = { w: 158, h: 227 };
const SLICES = { x: [0, 22, 54, 104, 136, 158], y: [0, 28, 88, 139, 199, 227] };

/** The size of each part when the drawing is fitted to a length: only every other one stretches. */
export function fitSlices(edges: readonly number[], length: number): number[] {
  const parts = edges.slice(1).map((e, i) => e - edges[i]!);
  const fixed = parts.reduce((sum, p, i) => sum + (i % 2 ? 0 : p), 0), spare = length - fixed;
  if (spare < 0) return parts.map((p, i) => (i % 2 ? 0 : (p * length) / fixed));
  const loose = parts.reduce((sum, p, i) => sum + (i % 2 ? p : 0), 0);
  return parts.map((p, i) => (i % 2 ? (p * spare) / loose : p));
}

/** Draws an SVG at an exact size in pixels, so that it is always sharp. */
async function raster(name: string, scale: number, turn = false): Promise<HTMLCanvasElement> {
  const svg = source(name), [, , w, h] = svg.match(/viewBox="([^"]+)"/)![1]!.split(' ').map(Number) as [number, number, number, number];
  const k = Math.min(scale, MAX_SIDE / Math.max(w, h)), pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k));
  const img = new Image();
  img.src = address(svg.replace('<svg ', `<svg width="${pw}" height="${ph}" `));
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = turn ? ph : pw;
  canvas.height = turn ? pw : ph;
  const ctx = canvas.getContext('2d')!;
  if (turn) ctx.transform(0, 1, 1, 0, 0, 0);
  ctx.drawImage(img, 0, 0, pw, ph);
  return canvas;
}

/** All of the pictures for one match, drawn at the size they are on this screen. */
export class DuelArt {
  private readonly textures = new Map<string, Texture>();
  private readonly bursts = new Map<Burst, Texture[]>();
  private arena: { key: string; texture: Texture } | null = null;

  private constructor(private readonly floor: HTMLCanvasElement, private readonly frame: HTMLCanvasElement) {}

  static async load(pxPerMm: number): Promise<DuelArt> {
    const [floor, frame] = await Promise.all([raster('table-floor', pxPerMm), raster('table-frame', pxPerMm)]);
    const art = new DuelArt(floor, frame);
    await Promise.all([
      // Trails are turned to lie along a rope, with the puck at the start.
      ...SINGLES.map(async (n) => { art.textures.set(n, Texture.from(await raster(n, pxPerMm, n.startsWith('trail')))); }),
      ...(Object.keys(FRAMES) as Burst[]).map(async (n) => {
        const sheet = Texture.from(await raster(n, n === 'hit' ? pxPerMm : pxPerMm * 0.75)), count = FRAMES[n], wide = sheet.width / count;
        art.bursts.set(n, Array.from({ length: count }, (_, i) => new Texture({ source: sheet.source, frame: new Rectangle(i * wide, 0, wide, sheet.height) })));
      }),
    ]);
    return art;
  }

  get(name: string): Texture {
    const t = this.textures.get(name);
    if (!t) throw new Error(`${name} has not been drawn`);
    return t;
  }

  frames(name: Burst): Texture[] { return this.bursts.get(name)!; }

  /** The table at this size in mm. Its walls stretch, but its corners and its circle don't. */
  table(w: number, h: number, pxPerMm: number, extra: (ctx: CanvasRenderingContext2D) => void): Texture {
    const key = `${w},${h},${pxPerMm}`;
    if (this.arena?.key === key) return this.arena.texture;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * pxPerMm));
    canvas.height = Math.max(1, Math.round(h * pxPerMm));
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(this.floor, 0, 0, canvas.width, canvas.height);
    const sx = this.frame.width / DRAWN.w, sy = this.frame.height / DRAWN.h;
    // Whole pixels, so that there are no seams.
    const ends = (parts: number[], full: number) => {
      let at = 0;
      return [0, ...parts.map((p, i) => (i === parts.length - 1 ? full : Math.round((at += p) * pxPerMm)))];
    };
    const xs = ends(fitSlices(SLICES.x, w), canvas.width), ys = ends(fitSlices(SLICES.y, h), canvas.height);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const dw = xs[i + 1]! - xs[i]!, dh = ys[j + 1]! - ys[j]!;
      if (dw <= 0 || dh <= 0) continue;
      const x = SLICES.x[i]!, y = SLICES.y[j]!;
      ctx.drawImage(this.frame, x * sx, y * sy, (SLICES.x[i + 1]! - x) * sx, (SLICES.y[j + 1]! - y) * sy, xs[i]!, ys[j]!, dw, dh);
    }
    ctx.scale(pxPerMm, pxPerMm);
    extra(ctx);
    this.arena?.texture.destroy(true);
    this.arena = { key, texture: Texture.from(canvas) };
    return this.arena.texture;
  }

  destroy(): void {
    for (const t of this.textures.values()) t.destroy(true);
    for (const list of this.bursts.values()) list.forEach((t, i) => t.destroy(i === list.length - 1));
    this.arena?.texture.destroy(true);
    this.arena = null;
  }
}
