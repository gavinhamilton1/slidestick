import { Texture } from 'pixi.js';

const files = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' });

/** The address of a picture, for use in the page. */
export const pictureUrl = (name: string): string => files[`./art/${name}.webp`]!;

export type Colour = 'teal' | 'orange';
/** The hue that each team is drawn in. */
const HUE: Record<Colour, number> = { teal: 186, orange: 28 };
/** The first pictures were only drawn in one colour, so these are dyed for the other. Newer ones come in both. */
const DRAWN = new Map<string, Colour>([
  ...['dragon', 'hero', 'scout', 'guard', 'fire', 'arrow', 'vault-teal'].map((n) => [n, 'teal'] as const),
  ...['drone', 'runner', 'rover', 'blocker', 'bolt', 'vault-orange'].map((n) => [n, 'orange'] as const),
]);
const drawnIn = (name: string) => DRAWN.get(name.replace('face-', ''));

/** Turns everything near one hue into another, and leaves the rest alone. */
function dye(img: HTMLImageElement, from: number, to: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height), p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] === 0) continue;
    const r = p[i]!, g = p[i + 1]!, b = p[i + 2]!, max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (d === 0) continue;
    const h = (60 * (max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360;
    const off = ((h - from + 540) % 360) - 180;
    if (Math.abs(off) > (from === HUE.teal ? 50 : 32)) continue;
    // Orange has less room than teal before it turns red or green.
    const at = to + off * (from === HUE.teal ? 0.4 : 1.2);
    const part = (n: number) => { const k = (n + at / 60) % 6; return max - d * Math.max(0, Math.min(k, 4 - k, 1)); };
    p[i] = part(5);
    p[i + 1] = part(3);
    p[i + 2] = part(1);
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

/** Everything drawn beforehand, by name. */
export class Pictures {
  private readonly all = new Map<string, HTMLImageElement>();
  private readonly textures = new Map<string, Texture>();
  private readonly urls = new Map<string, string>(); // of the dyed ones
  private readonly dyed = new Map<string, HTMLCanvasElement>();

  /** Everything except the champions and their shots, which are only fetched once somebody picks them. */
  static async load(): Promise<Pictures> {
    const pictures = new Pictures();
    await Promise.all(Object.keys(files).map((path) => path.replace(/^.*\/|\.webp$/g, '')).map(async (name) => {
      if (name.startsWith('face-')) {
        // The menu shows portraits in either colour, straight away.
        const drawn = drawnIn(name);
        if (drawn) await pictures.need(name, drawn === 'teal' ? 'orange' : 'teal');
      } else if (!drawnIn(name) && !/-(teal|orange)$/.test(name)) await pictures.image(name);
      else if (/^(slab|energy)-/.test(name)) await pictures.image(name);
    }));
    return pictures;
  }

  /** The file a picture comes from. */
  private file(name: string, colour?: Colour): string {
    const own = `${name}-${colour}`;
    return colour && files[`./art/${own}.webp`] ? own : name;
  }

  /** What it is kept under, which has a + if it had to be dyed. */
  private key(name: string, colour?: Colour): string {
    const drawn = drawnIn(name);
    return drawn && colour && colour !== drawn ? `${name}+` : this.file(name, colour);
  }

  private async image(name: string): Promise<HTMLImageElement> {
    const had = this.all.get(name);
    if (had) return had;
    const img = new Image();
    img.src = pictureUrl(name);
    await img.decode();
    this.all.set(name, img);
    return img;
  }

  /** Gets a picture ready in one colour. */
  async need(name: string, colour: Colour): Promise<void> {
    const key = this.key(name, colour), img = await this.image(this.file(name, colour));
    if (!key.endsWith('+') || this.dyed.has(key)) return;
    const canvas = dye(img, HUE[drawnIn(name)!], HUE[colour]);
    this.dyed.set(key, canvas);
    const blob = await new Promise<Blob | null>((done) => { canvas.toBlob(done, 'image/webp', 0.9); });
    if (blob) this.urls.set(key, URL.createObjectURL(blob));
  }

  get(name: string, colour?: Colour): Texture {
    const key = this.key(name, colour);
    let t = this.textures.get(key);
    if (!t) {
      const picture = this.dyed.get(key) ?? this.all.get(key);
      if (!picture) throw new Error(`There is no picture called ${key} yet`);
      this.textures.set(key, t = Texture.from(picture));
    }
    return t;
  }

  url(name: string, colour?: Colour): string { return this.urls.get(this.key(name, colour)) ?? pictureUrl(this.file(name, colour)); }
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
