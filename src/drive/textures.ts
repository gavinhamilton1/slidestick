import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

/** Every surface in the game is worked out here when it opens, so there are no pictures to download. */

/** Cloudy noise from 0 to 1 that repeats without a join. `cells` is how many lumps there are across it. */
export function noise(w: number, h: number, cells: number, seed: number, octaves = 4): Float32Array {
  const out = new Float32Array(w * h);
  let s = seed * 7919 + 17, loud = 1, total = 0;
  const random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  for (let o = 0, nx = cells, ny = Math.max(1, Math.round((cells * h) / w)); o < octaves; o++, nx *= 2, ny *= 2, loud /= 2) {
    const grid = Float32Array.from({ length: nx * ny }, random);
    total += loud;
    for (let y = 0; y < h; y++) {
      const gy = (y / h) * ny, j = Math.floor(gy), fy = gy - j, ty = fy * fy * (3 - 2 * fy), a = (j % ny) * nx, b = ((j + 1) % ny) * nx;
      for (let x = 0; x < w; x++) {
        const gx = (x / w) * nx, i = Math.floor(gx), fx = gx - i, tx = fx * fx * (3 - 2 * fx), i0 = i % nx, i1 = (i + 1) % nx;
        const top = grid[a + i0]! + (grid[a + i1]! - grid[a + i0]!) * tx, low = grid[b + i0]! + (grid[b + i1]! - grid[b + i0]!) * tx;
        out[y * w + x]! += (top + (low - top) * ty) * loud;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i]! /= total;
  return out;
}

export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d')!);
  return c;
}

/** `colour` is for pictures. Bumps and roughness are plain numbers, so they are not. */
export function texture(c: HTMLCanvasElement, colour = true): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** One pixel at a time, with red, green and blue from 0 to 255. */
export const pixels = (w: number, h: number, at: (i: number, x: number, y: number) => readonly [number, number, number]) => canvas(w, h, (g) => {
  const d = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const [r, gr, b] = at(i, x, y); d.data[i * 4] = r; d.data[i * 4 + 1] = gr; d.data[i * 4 + 2] = b; d.data[i * 4 + 3] = 255; }
  g.putImageData(d, 0, 0);
});

const speck = (i: number, n: number) => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Tarmac with stones in it and a few cracks. 8 m across. */
export function tarmac(): Texture {
  const N = 512, big = noise(N, N, 3, 5), fine = noise(N, N, 64, 6, 2);
  const c = pixels(N, N, (i) => { const v = 112 + (big[i]! - 0.5) * 40 + (fine[i]! - 0.5) * 34 + (speck(i, 1) - 0.5) * 26 + (speck(i, 2) > 0.985 ? 34 : 0); return [v, v * 0.985, v * 0.97]; });
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    let x = speck(k, 3) * N, y = speck(k, 4) * N, a = speck(k, 5) * 7;
    g.strokeStyle = 'rgba(24,23,24,.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y);
    for (let n = 0; n < 22; n++) { a += (speck(k * 50 + n, 6) - 0.5) * 1.2; x += Math.cos(a) * 7; y += Math.sin(a) * 7; g.lineTo(x, y); }
    g.stroke();
  }
  return texture(c);
}

/** Paving slabs, 4 m across. */
export function paving(): Texture {
  const N = 512, big = noise(N, N, 4, 11), n = 6, s = N / n;
  const c = pixels(N, N, (i, x, y) => {
    const row = Math.floor(y / s), col = Math.floor((x + (row % 2) * (s / 2)) / s) % n, v = 158 + (speck(row * 9 + col, 7) - 0.5) * 26 + (big[i]! - 0.5) * 44 + (speck(i, 8) - 0.5) * 14;
    const ex = (x + (row % 2) * (s / 2)) % s, ey = y % s, joint = Math.min(ex, ey, s - ex, s - ey) < 1.3 ? 0.62 : 1;
    return [v * joint, v * 0.97 * joint, v * 0.92 * joint];
  });
  return texture(c);
}

export function grass(): Texture {
  const N = 512, big = noise(N, N, 4, 21), fine = noise(N, N, 80, 22, 2);
  return texture(pixels(N, N, (i) => { const v = 0.62 + (big[i]! - 0.5) * 0.35 + (fine[i]! - 0.5) * 0.4 + (speck(i, 9) - 0.5) * 0.3; return [96 * v + 22, 108 * v + 26, 56 * v + 20]; }));
}

export function concrete(): Texture {
  const N = 256, big = noise(N, N, 3, 31), fine = noise(N, N, 40, 32, 2);
  return texture(pixels(N, N, (i) => { const v = 176 + (big[i]! - 0.5) * 60 + (fine[i]! - 0.5) * 24; return [v, v * 0.98, v * 0.94]; }));
}

/** A late afternoon sky, all the way round, with the sun in the direction that the light comes from. */
export function sky(sunX: number, sunY: number, sunZ: number): CanvasTexture {
  const W = 1024, H = 512, cloud = noise(W, H, 7, 41, 6), long = Math.hypot(sunX, sunY, sunZ), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const t = texture(pixels(W, H, (i, x, y) => {
    const lat = (0.5 - (y + 0.5) / H) * Math.PI, lon = ((x + 0.5) / W - 0.5) * Math.PI * 2, up = Math.max(0, Math.sin(lat));
    const toSun = Math.max(0, (Math.cos(lat) * Math.cos(lon) * sunX + Math.sin(lat) * sunY + Math.cos(lat) * Math.sin(lon) * sunZ) / long);
    if (lat < 0) { const k = Math.min(1, -lat * 5); return [mix(216, 112, k), mix(205, 106, k), mix(190, 100, k)]; }
    const k = up ** 0.55, warm = toSun ** 5 * (1 - up) * 0.6;
    let r = mix(222, 66, k), g = mix(218, 112, k), b = mix(212, 178, k);
    r = mix(r, 255, warm); g = mix(g, 214, warm); b = mix(b, 160, warm);
    const c = Math.min(1, Math.max(0, (cloud[i]! - 0.5) * 5)) * Math.min(1, up * 5) * 0.85, lit = 232 + toSun * 23 - Math.max(0, cloud[i]! - 0.62) * 260;
    const glare = toSun ** 60 * 90 + toSun ** 900 * 255;
    return [mix(r, lit, c) + glare, mix(g, lit * 0.975, c) + glare, mix(b, lit * 0.95, c) + glare * 0.85];
  }));
  t.wrapT = 1001; // clamped, so that the top doesn't mix with the bottom
  return t;
}

interface Stuff { c: string; /** how far out it stands, from 0 to 1 */ h?: number; rough?: number; metal?: number }
export interface Facade { map: Texture; bumpMap: Texture; surface: Texture }
type Put = (x: number, y: number, w: number, h: number, s: Stuff) => void;

/** Draws a wall three times over: its colour, its bumps, and how shiny each part is. x and y go from 0 to 1. */
function wall(draw: (put: Put, colour: CanvasRenderingContext2D, N: number) => void): Facade {
  const N = 1024, M = 512, sheet = (n: number) => canvas(n, n, () => {}), cs = [sheet(N), sheet(M), sheet(M)] as const, [g, b, s] = cs.map((c) => c.getContext('2d')!) as [CanvasRenderingContext2D, CanvasRenderingContext2D, CanvasRenderingContext2D];
  const put: Put = (x, y, w, h, { c, h: out = 0.6, rough = 0.9, metal = 0 }) => {
    const grey = Math.round(out * 255);
    g.fillStyle = c; g.fillRect(x * N, y * N, w * N, h * N);
    b.fillStyle = `rgb(${grey},${grey},${grey})`; b.fillRect(x * M, y * M, w * M, h * M);
    s.fillStyle = `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`; s.fillRect(x * M, y * M, w * M, h * M);
  };
  draw(put, g, N);
  return { map: texture(cs[0]), bumpMap: texture(cs[1], false), surface: texture(cs[2], false) };
}

const dirt = (g: CanvasRenderingContext2D, N: number, seed: number) => {
  const n = noise(256, 256, 5, seed);
  g.globalCompositeOperation = 'multiply';
  g.drawImage(pixels(256, 256, (i) => { const v = 214 + (n[i]! - 0.35) * 70; return [v, v, v]; }), 0, 0, N, N);
  g.globalCompositeOperation = 'source-over';
};

/** A window in its hole, with a frame, a sill and maybe a blind. */
function pane(put: Put, x: number, y: number, w: number, h: number, n: number, bars: number): void {
  const f = 0.006;
  put(x - f, y - f, w + f * 2, h + f * 2, { c: '#8d877f', h: 0.35 });
  put(x, y, w, h, { c: '#e6e2da', h: 0.3, rough: 0.6 });
  const pw = (w - f * (bars + 1)) / bars;
  for (let i = 0; i < bars; i++) {
    const px = x + f + i * (pw + f), lit = speck(n, 12) > 0.9;
    put(px, y + f, pw, h - f * 2, { c: lit ? '#d9b988' : ['#4c5a66', '#56636c', '#434f5b'][n % 3]!, h: 0.12, rough: 0.08, metal: 0.85 });
    const blind = speck(n * 3 + 1, 13);
    if (blind > 0.55) put(px, y + f, pw, (h - f * 2) * (blind - 0.45), { c: '#b9b2a4', h: 0.14, rough: 0.35, metal: 0.25 });
  }
  put(x - f * 2.5, y + h + f, w + f * 5, 0.011, { c: '#d5cfc4', h: 1 });
}

/** Four windows across by four floors, for each kind of building. The colour of the wall comes from the building. */
export const bricks = (): Facade => wall((put, g, N) => {
  put(0, 0, 1, 1, { c: '#cfc8c0', h: 0.5 });
  const rows = 96, across = 32;
  for (let j = 0; j < rows; j++) for (let i = 0; i < across; i++) {
    const v = 206 + Math.round((speck(j * 57 + i, 14) - 0.5) * 72), x = (i + (j % 2) / 2) / across;
    for (const k of x + 1 / across > 1 ? [0, -1] : [0]) put(x + k + 0.001, j / rows + 0.001, 1 / across - 0.002, 1 / rows - 0.0022, { c: `rgb(${v},${v - 6},${v - 10})`, h: 0.62 });
  }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i / 4 + 0.07, y = j / 4 + 0.055;
    put(x - 0.012, y - 0.03, 0.134, 0.024, { c: '#e2dccf', h: 0.85 }); // a stone over the top
    pane(put, x, y, 0.11, 0.145, i * 4 + j, 2);
  }
  dirt(g, N, 51);
});

export const stone = (): Facade => wall((put, g, N) => {
  put(0, 0, 1, 1, { c: '#b7b0a5', h: 0.45 });
  for (let j = 0; j < 16; j++) for (let i = 0; i < 8; i++) {
    const v = 224 + Math.round((speck(j * 31 + i, 15) - 0.5) * 26), x = (i + (j % 2) / 2) / 8;
    for (const k of x + 1 / 8 > 1 ? [0, -1] : [0]) put(x + k + 0.0015, j / 16 + 0.0015, 1 / 8 - 0.003, 1 / 16 - 0.003, { c: `rgb(${v},${v - 5},${v - 13})`, h: 0.6 });
  }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) pane(put, i / 4 + 0.04, j / 4 + 0.05, 0.17, 0.15, i * 5 + j * 3 + 7, 3);
  for (let j = 0; j < 4; j++) put(0, j / 4 + 0.236, 1, 0.02, { c: '#e9e3d6', h: 1 });
  dirt(g, N, 52);
});

/** Glass from top to bottom, with metal between it. */
export const glazing = (): Facade => wall((put, g, N) => {
  put(0, 0, 1, 1, { c: '#a9adb0', h: 0.7, rough: 0.4, metal: 0.6 });
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
    const n = i * 7 + j * 3, v = speck(n, 16), x = i / 8 + 0.006, y = j / 4 + 0.006;
    put(x, y, 0.113, 0.178, { c: v > 0.93 ? '#cdb58d' : `rgb(${86 + v * 26},${104 + v * 26},${118 + v * 26})`, h: 0.3 + v * 0.04, rough: 0.05, metal: 0.95 });
    if (speck(n, 17) > 0.6) put(x, y, 0.113, 0.05 + speck(n, 18) * 0.06, { c: '#9aa3a6', h: 0.32, rough: 0.25, metal: 0.5 });
    put(x, y + 0.184, 0.113, 0.054, { c: '#8a959c', h: 0.4, rough: 0.2, metal: 0.7 });
  }
  dirt(g, N, 53);
});

/** The ground floor: four shop windows with a door by each one. The bottom half of the picture is the same again. */
export const shopfront = (): Facade => wall((put, g, N) => {
  put(0, 0, 1, 1, { c: '#d8d2c8', h: 0.6 });
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) {
    const x = i / 4, y = j / 2, n = i + j * 4, frame: Stuff = { c: ['#2e3a36', '#3a2c2a', '#28303c', '#3b3a36'][n % 4]!, h: 0.7, rough: 0.5 };
    put(x + 0.018, y + 0.09, 0.214, 0.41, frame);
    put(x + 0.026, y + 0.105, 0.13, 0.31, { c: '#3e4950', h: 0.3, rough: 0.05, metal: 0.8 });
    put(x + 0.026, y + 0.3, 0.13, 0.115, { c: ['#6e5b45', '#5d5f52', '#6b4d4a', '#55606a'][(n * 3) % 4]!, h: 0.3, rough: 0.15, metal: 0.35 }); // things in the window
    put(x + 0.168, y + 0.105, 0.055, 0.37, { c: '#46525a', h: 0.25, rough: 0.05, metal: 0.8 });
    put(x + 0.168, y + 0.28, 0.055, 0.012, frame);
    put(x + 0.172, y + 0.3, 0.006, 0.05, { c: '#d9c58a', h: 0.9, rough: 0.3, metal: 0.8 });
    put(x, y, 0.014, 0.5, { c: '#ece6da', h: 1 });
  }
  for (const y of [0, 0.5]) { const f = g.createLinearGradient(0, (y + 0.36) * N, 0, (y + 0.5) * N); f.addColorStop(0, 'rgba(30,26,24,0)'); f.addColorStop(1, 'rgba(30,26,24,.45)'); g.fillStyle = f; g.fillRect(0, (y + 0.36) * N, N, 0.14 * N); }
  dirt(g, N, 54);
});

export const SHOPS = ['BAKERY', 'BOOKS', 'CAFE', 'RECORDS', 'FLOWERS', 'TOYS', 'BARBER', 'GROCER'] as const;
/** The boards over the shops, one under the other. */
export const boards = () => texture(canvas(512, 512, (g) => SHOPS.forEach((name, i) => {
  g.fillStyle = ['#7c2f2a', '#234a43', '#3a3f58', '#23262b', '#4f6a3a', '#a5642a', '#2c5a77', '#5b2f4c'][i]!; g.fillRect(0, i * 64, 512, 64);
  g.strokeStyle = 'rgba(255,240,210,.55)'; g.lineWidth = 2; g.strokeRect(7, i * 64 + 7, 498, 50);
  g.fillStyle = '#f3e6c8'; g.font = '700 38px "Barlow Condensed", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText([...name].join(' '), 256, i * 64 + 34);
})));

/** A spray of leaves, on nothing. */
export const leaves = () => texture(canvas(256, 256, (g) => {
  for (let i = 0; i < 420; i++) {
    const a = speck(i, 61) * Math.PI * 2, r = Math.sqrt(speck(i, 62)) * 108, v = 0.6 + speck(i, 63) * 0.6;
    g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(speck(i, 64) * 7);
    g.fillStyle = `rgb(${84 * v},${112 * v},${46 * v})`; g.beginPath(); g.ellipse(0, 0, 10, 4.6, 0, 0, 7); g.fill(); g.restore();
  }
}));

/** Soft and round, for smoke and for the shade under a car. */
export const soft = () => texture(canvas(128, 128, (g) => {
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.45, 'rgba(255,255,255,.55)'); f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f; g.fillRect(0, 0, 128, 128);
}));
