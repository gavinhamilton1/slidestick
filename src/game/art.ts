import { CanvasSource, Sprite, Texture } from 'pixi.js';

const files = import.meta.glob<string>(['../../assets/rocket/*.svg', '!../../assets/rocket/cover.svg'], { eager: true, query: '?raw', import: 'default' });

/** How sharp to draw some of them, next to the rest. Clouds are soft anyway, and the logo is shown bigger than it's drawn. */
const DETAIL: Record<string, number> = { 'nebula-far': 0.35, 'nebula-near': 0.35, logo: 1.35 };

interface Picture { texture: Texture; anchor: { x: number; y: number }; mm: number }

/** The drawings in assets/rocket, turned into textures. Everything in them points up. */
export class Art {
  private readonly all = new Map<string, Picture>();

  /** Draws them all for a screen with this many real pixels to the mm. */
  static async load(pxPerMm: number): Promise<Art> {
    const art = new Art();
    await Promise.all(Object.entries(files).map(async ([path, svg]) => {
      const name = path.replace(/^.*\/|\.svg$/g, ''), density = (pxPerMm / 10) * (DETAIL[name] ?? 1.15); // the drawings are in 1/10 mm
      const [x, y, w, h] = svg.match(/viewBox="([^"]+)"/)![1]!.split(' ').map(Number) as [number, number, number, number];
      const width = Math.round(w * density), height = Math.round(h * density);
      const img = new Image();
      // A size of its own makes the browser draw it sharp at that size.
      img.src = `data:image/svg+xml,${encodeURIComponent(svg.replace('<svg ', `<svg width="${width}" height="${height}" `))}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')!.drawImage(img, 0, 0, width, height);
      art.all.set(name, {
        texture: new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true }) }),
        anchor: { x: -x / w, y: -y / h },
        mm: 0.1 / density,
      });
    }));
    return art;
  }

  get(name: string): Picture {
    const p = this.all.get(name);
    if (!p) throw new Error(`There is no drawing called ${name}`);
    return p;
  }

  texture(name: string): Texture { return this.get(name).texture; }

  /** At its real size in mm, turning round the middle of the drawing. */
  sprite(name: string, bright = false): Sprite {
    const s = new Sprite();
    this.dress(s, name);
    if (bright) s.blendMode = 'add';
    return s;
  }

  /** Swaps the picture on a sprite, and puts its size back. */
  dress(s: Sprite, name: string, size = 1): void {
    const { texture, anchor, mm } = this.get(name);
    s.texture = texture;
    s.anchor.copyFrom(anchor);
    s.scale.set(mm * size);
  }

  destroy(): void {
    for (const { texture } of this.all.values()) texture.destroy(true);
    this.all.clear();
  }
}
