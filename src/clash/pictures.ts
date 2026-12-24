import { Texture } from 'pixi.js';

const files = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' });

/** The address of a picture, for use in the page. */
export const pictureUrl = (name: string): string => files[`./art/${name}.webp`]!;

export type Colour = 'teal' | 'orange';
/** The hue that each team is drawn in. */
const HUE: Record<Colour, number> = { teal: 186, orange: 28 };
/** The first pictures were only drawn in one colour, so these are dyed for the other. Newer ones come in both. */
const DRAWN = new Map<string, Colour>([
  ...['dragon', 'knight', 'scout', 'guard', 'fire', 'arrow', 'vault-teal'].map((n) => [n, 'teal'] as const),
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

export { makeShapes, type Shapes } from './shapes';
