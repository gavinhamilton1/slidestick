import { Texture } from 'pixi.js';

const files = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' });

/** The address of a picture, for use in the page. */
export const pictureUrl = (name: string): string => files[`./art/${name}.webp`]!;

/** Everything drawn beforehand, by name. */
export class Pictures {
  private readonly all = new Map<string, Texture>();

  static async load(): Promise<Pictures> {
    const pictures = new Pictures();
    await Promise.all(Object.entries(files).filter(([path]) => !path.includes('/face-')).map(async ([path, url]) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      pictures.all.set(path.replace(/^.*\/|\.webp$/g, ''), Texture.from(img));
    }));
    return pictures;
  }

  get(name: string): Texture {
    const t = this.all.get(name);
    if (!t) throw new Error(`There is no picture called ${name}`);
    return t;
  }
}

function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  return Texture.from(canvas);
}

function soft(size: number, stops: [number, number][]): Texture {
  return paint(size, size, (ctx) => {
    const r = size / 2, g = ctx.createRadialGradient(r, r, 0, r, r, r);
    for (const [at, alpha] of stops) g.addColorStop(at, `rgba(255,255,255,${alpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
}

/** Small white shapes that are coloured as they are used. */
export const makeShapes = () => ({
  glow: soft(128, [[0, 1], [0.25, 0.5], [0.6, 0.12], [1, 0]]),
  dot: soft(32, [[0, 1], [0.35, 0.9], [1, 0]]),
  smoke: soft(64, [[0, 0.5], [0.5, 0.25], [1, 0]]),
  spark: paint(64, 8, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, '#fff');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(58, 0);
    ctx.lineTo(64, 4);
    ctx.lineTo(58, 8);
    ctx.fill();
  }),
  shard: paint(32, 44, (ctx) => {
    const tri = (alpha: number, ...p: number[]) => {
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.beginPath();
      for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
      ctx.fill();
    };
    tri(0.75, 16, 0, 30, 14, 16, 44, 2, 14);
    tri(1, 16, 0, 2, 14, 13, 17);
    tri(0.55, 30, 14, 16, 44, 18, 17);
  }),
  rock: paint(28, 24, (ctx) => {
    ctx.fillStyle = '#10123e';
    ctx.beginPath();
    for (const [x, y] of [[2, 9], [12, 0], [25, 5], [28, 16], [17, 24], [4, 20]] as const) ctx.lineTo(x, y);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (const [x, y] of [[5, 10], [12, 3], [23, 7], [25, 15], [16, 21], [6, 18]] as const) ctx.lineTo(x, y);
    ctx.fill();
  }),
  /** Bright along the middle, for the laser. */
  beam: paint(4, 64, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    for (const [at, a] of [[0, 0], [0.3, 0.18], [0.42, 0.75], [0.5, 1], [0.58, 0.75], [0.7, 0.18], [1, 0]] as const) {
      g.addColorStop(at, `rgba(255,255,255,${a})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 64);
  }),
  /** Two blurred blades. */
  rotor: paint(128, 128, (ctx) => {
    ctx.translate(64, 64);
    for (const turn of [0, Math.PI]) {
      const g = ctx.createConicGradient(turn, 0, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.16, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.fill();
    }
  }),
});
export type Shapes = ReturnType<typeof makeShapes>;
