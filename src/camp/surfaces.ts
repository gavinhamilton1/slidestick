import { CanvasTexture, Color, DoubleSide, MeshStandardMaterial, Vector2, type Texture } from 'three';
import { canvas, leaves, noise, pixels, texture } from '../drive/textures';

/** Every surface is worked out here when the game opens, in the same way as Street Shift, so there are no pictures to download. */

const speck = (i: number, n: number) => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
type RGB = readonly [number, number, number];
const blend = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Turns heights into the way that each point faces, which is what makes a flat surface look bumpy. */
function relief(height: Float32Array, w: number, h: number, strong: number): Texture {
  return texture(pixels(w, h, (_, x, y) => {
    const dx = (height[y * w + ((x + 1) % w)]! - height[y * w + ((x + w - 1) % w)]!) * strong, dy = (height[((y + 1) % h) * w + x]! - height[((y + h - 1) % h) * w + x]!) * strong, l = 1 / Math.hypot(dx, dy, 1);
    return [(-dx * l * 0.5 + 0.5) * 255, (dy * l * 0.5 + 0.5) * 255, (l * 0.5 + 0.5) * 255];
  }), false);
}
const heights = (w: number, h: number, at: (i: number, x: number, y: number) => number) => { const a = new Float32Array(w * h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) a[i] = at(i, x, y); return a; };
const N = 512;

/** Planks of old timber with the grain going up, 1 m across. */
function timber(): { map: Texture; normalMap: Texture } {
  const long = noise(N, 32, 40, 3, 3), wave = noise(N, N, 3, 4, 3), dirt = noise(N, N, 5, 6);
  const grain = heights(N, N, (i, x, y) => { const at = (x + Math.round((wave[i]! - 0.5) * 46) + N) % N; return long[((y >> 4) % 32) * N + at]!; });
  for (const [kx, ky, r] of [[90, 120, 13], [330, 400, 16], [430, 170, 10]] as const) for (let y = -40; y <= 40; y++) for (let x = -26; x <= 26; x++) {
    const d = Math.hypot(x, y * 0.6) / r, i = (ky + y) * N + kx + x;
    if (d < 1.8) grain[i] = mix(0.5 + 0.28 * Math.sin(d * 13), grain[i]!, step(0.9, 1.8, d)) - (d < 0.7 ? 0.25 : 0);
  }
  return {
    map: texture(pixels(N, N, (i) => { const g = grain[i]!, v = 0.74 + (g - 0.5) * 0.62 + (dirt[i]! - 0.5) * 0.55 + (speck(i, 1) - 0.5) * 0.1; return [212 * v + 30, 204 * v + 30, 192 * v + 30]; })),
    normalMap: relief(grain, N, N, 2.6),
  };
}

function bark(): { map: Texture; normalMap: Texture } {
  const a = noise(N, 128, 26, 61, 3), wave = noise(N, N, 5, 62, 3);
  const h = heights(N, N, (i, x, y) => Math.abs(a[(y >> 2) * N + ((x + Math.round((wave[i]! - 0.5) * 70) + N) % N)]! - 0.5) * 3);
  return { map: texture(pixels(N, N, (i) => { const v = 0.55 + h[i]! * 0.55 + (speck(i, 2) - 0.5) * 0.15; return [200 * v + 24, 184 * v + 24, 164 * v + 24]; })), normalMap: relief(h, N, N, 6) };
}

/** Woven cloth. `threads` across, with creases in it. */
function woven(threads: number, crease: number, rough: number, seed: number): { h: Float32Array; big: Float32Array } {
  const big = noise(N, N, 5, seed, 4), k = (threads * Math.PI * 2) / N;
  return { big, h: heights(N, N, (i, x, y) => (Math.sin(x * k) * Math.sin(y * k) * 0.5 + 0.5) * rough + Math.abs(big[i]! - 0.5) * crease) };
}
function cloth(threads: number, crease: number, rough: number, seed: number): { map: Texture; normalMap: Texture } {
  const { h, big } = woven(threads, crease, rough, seed);
  return { map: texture(pixels(N, N, (i) => { const v = 168 + (h[i]! / rough - 0.5) * 34 + (big[i]! - 0.5) * 110 + (speck(i, 3) - 0.5) * 22; return [v, v * 0.985, v * 0.96]; })), normalMap: relief(h, N, N, 3) };
}

/** Four colours in patches, on woven cloth. 0.6 m across. */
function camouflage(): { map: Texture; normalMap: Texture } {
  const { h, big } = woven(120, 3.2, 0.25, 71), a = noise(N, N, 6, 72, 4), b = noise(N, N, 8, 73, 4), c = noise(N, N, 9, 74, 4);
  return {
    map: texture(pixels(N, N, (i) => {
      const at: RGB = a[i]! > 0.565 ? [58, 66, 42] : b[i]! > 0.575 ? [92, 72, 50] : c[i]! > 0.61 ? [36, 36, 30] : [122, 122, 82], v = 0.92 + (big[i]! - 0.5) * 0.7 + (h[i]! % 0.25 - 0.12) * 0.5 + (speck(i, 4) - 0.5) * 0.1;
      return [at[0] * v, at[1] * v, at[2] * v];
    })),
    normalMap: relief(h, N, N, 2.6),
  };
}

/** Painted steel with chips, scratches and runs of rust. The colour of the paint comes from the part. */
function paint(): { map: Texture; normalMap: Texture; roughnessMap: Texture } {
  const big = noise(N, N, 4, 81), chip = noise(N, N, 22, 82, 4), run = noise(N, 32, 60, 83, 2);
  const worn = heights(N, N, (i, x, y) => step(0.71, 0.74, chip[i]! + (big[i]! - 0.5) * 0.22 + (run[((y >> 4) % 32) * N + x]! - 0.5) * 0.06));
  const map = pixels(N, N, (i, x, y) => {
    const v = 214 + (big[i]! - 0.5) * 70 + (speck(i, 5) - 0.5) * 8 - Math.max(0, run[((y >> 5) % 32) * N + x]! - 0.6) * 150;
    return blend([v, v * 0.985, v * 0.95], [128, 92, 66], worn[i]! * 0.7);
  }), g = map.getContext('2d')!;
  for (let k = 0; k < 46; k++) { const x = speck(k, 6) * N, y = speck(k, 7) * N, a = speck(k, 8) * 6, l = 8 + speck(k, 9) * 46; g.strokeStyle = `rgba(${k % 3 ? '235,232,220' : '60,52,44'},.35)`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  return { map: texture(map), normalMap: relief(heights(N, N, (i) => -worn[i]! * 0.5 + big[i]! * 0.6), N, N, 2.2), roughnessMap: texture(pixels(N, N, (i) => [0, mix(120 + big[i]! * 70, 235, worn[i]!), 0]), false) };
}

/** Wavy iron sheets, with the waves going across. 1.2 m. */
function iron(): { map: Texture; normalMap: Texture } {
  const rust = noise(N, N, 5, 91, 5), run = noise(N, 32, 50, 92, 2);
  const h = heights(N, N, (_, x) => Math.sin((x / N) * Math.PI * 2 * 14) * 0.5 + 0.5);
  return {
    map: texture(pixels(N, N, (i, x, y) => { const r = step(0.52, 0.68, rust[i]! + (run[((y >> 4) % 32) * N + x]! - 0.5) * 0.25), v = 158 + h[i]! * 52 + (speck(i, 10) - 0.5) * 12; return blend([v, v * 1.005, v], [140, 82, 48], r * 0.8); })),
    normalMap: relief(h, N, N, 5),
  };
}

/** For anything plain: rope, rubber, leather and skin. */
function plain(): { map: Texture; normalMap: Texture } {
  const big = noise(256, 256, 5, 101), fine = noise(256, 256, 60, 102, 2);
  return { map: texture(pixels(256, 256, (i) => { const v = 214 + (big[i]! - 0.5) * 60 + (fine[i]! - 0.5) * 34; return [v, v, v]; })), normalMap: relief(fine, 256, 256, 1.4) };
}

/** An afternoon sky with rows of cloud that get smaller towards the horizon, and the sun where the light comes from. */
export function sky(sunX: number, sunY: number, sunZ: number): CanvasTexture {
  const w = 2048, h = 1024, M = 512, a = noise(M, M, 5, 161, 6), b = noise(M, M, 9, 162, 5), long = Math.hypot(sunX, sunY, sunZ);
  const at = (n: Float32Array, x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, x0 = ((i % M) + M) % M, y0 = ((j % M) + M) % M, x1 = (x0 + 1) % M, y1 = (y0 + 1) % M;
    return mix(mix(n[y0 * M + x0]!, n[y0 * M + x1]!, u), mix(n[y1 * M + x0]!, n[y1 * M + x1]!, u), v);
  };
  const t = texture(pixels(w, h, (_, x, y) => {
    const lat = (0.5 - (y + 0.5) / h) * Math.PI, lon = ((x + 0.5) / w - 0.5) * Math.PI * 2, up = Math.sin(lat);
    if (up <= 0) { const k = Math.min(1, -lat * 5); return [mix(214, 118, k), mix(208, 104, k), mix(192, 80, k)]; }
    const dx = Math.cos(lat) * Math.cos(lon), dz = Math.cos(lat) * Math.sin(lon), toSun = Math.max(0, (dx * sunX + up * sunY + dz * sunZ) / long), k = up ** 0.6;
    const warm = toSun ** 4 * (1 - up) * 0.45, clear: RGB = [mix(mix(219, 62, k), 255, warm), mix(mix(222, 116, k), 220, warm), mix(mix(214, 186, k), 176, warm)];
    // As if the clouds were on a ceiling
    const far = 92 / (up + 0.1), px = dx * far, pz = dz * far, thick = at(a, px, pz) * 0.72 + at(b, px * 1.7 + 90, pz * 1.7) * 0.28;
    const cover = step(0.5, 0.63, thick) * step(0.02, 0.16, up) * 0.94, under = step(0.55, 0.74, thick) * 0.3, lit = 244 - under * 150 + toSun * 12, glare = toSun ** 60 * 70 + toSun ** 900 * 255;
    const c = blend(clear, [lit, lit * 0.982, lit * 0.955 + under * 14], cover);
    return [c[0] + glare, c[1] + glare, c[2] + glare * 0.85];
  }));
  t.wrapT = 1001; // clamped, so that the top doesn't mix with the bottom
  return t;
}

/** How big the course's picture is on the ground, in metres. */
export const TRACK = { wide: 7.2, long: 14.4 };
/** Trodden mud with three lanes, boot prints and puddles. `lane` is the width of one, in metres. */
export function track(lane: number): MeshStandardMaterial {
  const w = 1024, h = 2048, big = noise(w, h, 4, 111, 5), fine = noise(w, h, 90, 112, 3), mid = noise(w, h, 22, 113, 3), px = w / TRACK.wide;
  const deep = new Float32Array(w * h);
  // Boots leave a sole and a heel, and push up the mud round them.
  for (let l = 0; l < 3; l++) for (let k = 0; k < 26; k++) {
    const cx = w / 2 + (l - 1) * lane * px + (k % 2 ? 1 : -1) * (0.13 + speck(k + l * 40, 11) * 0.34) * px, cy = ((k + speck(k + l * 40, 12) * 0.8) / 26) * h, turn = (speck(k, 13) - 0.5) * 0.5, c = Math.cos(turn), s = Math.sin(turn);
    for (let y = -28; y <= 28; y++) for (let x = -14; x <= 14; x++) {
      const u = (x * c - y * s) / 7.6, v = x * s + y * c, sole = Math.hypot(u, (v + 7) / 13), heel = Math.hypot(u * 1.15, (v - 15) / 6), d = Math.min(sole, heel);
      const i = ((Math.round(cy + y) + h) % h) * w + Math.round(cx + x);
      if (d < 1) deep[i] = -0.3 + (Math.floor((v + 40) / 4) % 2) * 0.1; else if (d < 1.35) deep[i] = Math.max(deep[i]!, 0.09);
    }
  }
  const wet = heights(w, h, (i) => step(0.375, 0.325, big[i]! + (mid[i]! - 0.5) * 0.09));
  const ground = heights(w, h, (i) => mix(big[i]! * 1.3 + (mid[i]! - 0.5) * 0.7 + (fine[i]! - 0.5) * 0.45 + deep[i]!, 0.4, wet[i]!));
  const map = pixels(w, h, (i, x) => {
    const m = (x - w / 2) / px, dry = step(0.42, 0.66, big[i]! + (mid[i]! - 0.5) * 0.35), v = 0.86 + (fine[i]! - 0.5) * 0.5 + (mid[i]! - 0.5) * 0.4 + (speck(i, 14) - 0.5) * 0.12 + deep[i]! * 0.9;
    let c = blend([112, 82, 56], [176, 140, 98], dry);
    c = [c[0] * v, c[1] * v, c[2] * v];
    if (speck(i >> 1, 15) > 0.9965) c = [168, 158, 144];
    // Lines of chalk between the lanes, which boots have worn away in places
    const line = Math.abs(Math.abs(m) - lane / 2), chalk = step(0.075, 0.045, line) * step(0.32, 0.5, mid[i]! * 0.6 + fine[i]! * 0.45) * 0.88;
    c = blend(c, [236, 228, 208], chalk);
    return blend(c, [64, 52, 36], wet[i]! * 0.8);
  });
  const t = new MeshStandardMaterial({ map: texture(map), normalMap: relief(ground, w, h, 3.2), roughnessMap: texture(pixels(w / 2, h / 2, (_, x, y) => [0, mix(238, 14, wet[y * 2 * w + x * 2]!), 0]), false), roughness: 1, envMapIntensity: 1 });
  return t;
}

export const FIELD = 9.6;
export function field(): MeshStandardMaterial {
  const w = 1024, big = noise(w, w, 4, 121, 5), fine = noise(w, w, 110, 122, 3), h = heights(w, w, (i) => fine[i]! + big[i]! * 0.7);
  return new MeshStandardMaterial({
    map: texture(pixels(w, w, (i) => { const v = 0.8 + (fine[i]! - 0.5) * 1 + (speck(i, 16) - 0.5) * 0.22, earth = step(0.56, 0.7, big[i]!); const c = blend(blend([84, 98, 44], [124, 122, 62], step(0.35, 0.6, big[i]!)), [126, 100, 68], earth); return [c[0] * v, c[1] * v, c[2] * v]; })),
    normalMap: relief(h, w, w, 3), roughness: 0.96,
  });
}

/** A branch of a pine, pointing up the picture. */
const branch = () => texture(canvas(256, 512, (g) => {
  g.lineCap = 'round';
  const needles = (x: number, y: number, a: number, long: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const at = i / n, px = x + Math.cos(a) * long * at, py = y + Math.sin(a) * long * at, v = 0.55 + speck(i + n, 17) * 0.6 + at * 0.15;
      g.strokeStyle = `rgb(${62 * v},${88 * v},${48 * v})`; g.lineWidth = 2.6;
      for (const s of [-1, 1]) { const b = a + s * (0.5 + speck(i, 18) * 0.5), l = 20 * (1.1 - at * 0.5); g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l); g.stroke(); }
    }
  };
  g.strokeStyle = '#4a3a2a'; g.lineWidth = 6; g.beginPath(); g.moveTo(128, 512); g.lineTo(128, 60); g.stroke();
  for (let i = 0; i < 15; i++) for (const s of [-1, 1]) { const y = 488 - i * 30, long = 112 * (1 - (i / 17) ** 1.6) * (0.85 + speck(i * 2 + s, 19) * 0.25); needles(128, y, -Math.PI / 2 + s * 0.95, long, 34); }
  needles(128, 150, -Math.PI / 2, 130, 40);
}));

/** A tuft of grass, standing on the bottom of the picture. */
const tuft = () => texture(canvas(256, 256, (g) => {
  for (let i = 0; i < 90; i++) {
    const x = 34 + speck(i, 20) * 188, lean = (speck(i, 21) - 0.5) * 100 + (x - 128) * 0.25, tall = 90 + speck(i, 22) * 150, v = 0.62 + speck(i, 23) * 0.6, dry = speck(i, 24) > 0.7;
    g.fillStyle = dry ? `rgb(${168 * v},${150 * v},${88 * v})` : `rgb(${98 * v},${122 * v},${50 * v})`;
    g.beginPath(); g.moveTo(x - 4, 256); g.quadraticCurveTo(x - 2 + lean * 0.3, 256 - tall * 0.6, x + lean, 256 - tall); g.quadraticCurveTo(x + 4 + lean * 0.3, 256 - tall * 0.6, x + 4, 256); g.fill();
  }
}));

/** Diamonds of wire, 0.4 m across. */
const mesh = () => texture(canvas(256, 256, (g) => {
  g.lineWidth = 7;
  for (const [c, d] of [['#5d625f', 1.6], ['#b4b9b6', 0]] as const) { g.strokeStyle = c; g.lineWidth = d ? 8 : 4; for (let i = -4; i <= 8; i++) for (const s of [1, -1]) { g.beginPath(); g.moveTo(i * 64, s > 0 ? 0 : 256); g.lineTo(i * 64 + 256, s > 0 ? 256 : 0); g.stroke(); } }
}));

/** Everything that is printed or painted on, in one picture. Each one is where it is in the picture: left, top, width and height, in 1,024ths. */
export const PRINT = {
  hazard: [0, 0, 1024, 128], checks: [0, 128, 1024, 256], rings: [0, 384, 256, 256], arrow: [256, 384, 256, 256], flag: [512, 384, 384, 256], crate: [0, 640, 384, 192], plate: [384, 640, 256, 64], bands: [0, 896, 1024, 128],
  keepout: [640, 640, 256, 192], target: [384, 704, 192, 192], vent: [896, 384, 128, 256],
} as const;
export type Print = keyof typeof PRINT;
const printed = () => {
  const c = canvas(1024, 1024, (g) => {
    const box = (p: Print, colour: string) => { const [x, y, w, h] = PRINT[p]; g.fillStyle = colour; g.fillRect(x, y, w, h); return [x, y, w, h] as const; };
    const inside = (p: Print, draw: () => void) => { const [x, y, w, h] = PRINT[p]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); draw(); g.restore(); };
    const words = (text: string, x: number, y: number, size: number, colour: string) => { g.fillStyle = colour; g.font = `italic 800 ${size}px "Barlow Condensed", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y); };
    box('hazard', '#e0ac22');
    inside('hazard', () => { g.fillStyle = '#211f1c'; for (let i = -1; i < 9; i++) { g.beginPath(); g.moveTo(i * 128, 128); g.lineTo(i * 128 + 64, 128); g.lineTo(i * 128 + 192, 0); g.lineTo(i * 128 + 128, 0); g.fill(); } });
    box('bands', '#e9e2d2');
    g.fillStyle = '#b8291f'; for (let i = 0; i < 4; i++) g.fillRect(i * 256, 896, 128, 128);
    box('checks', '#ece5d5');
    g.fillStyle = '#b8291f'; for (let i = 0; i < 32; i++) for (const row of [0, 1]) { if ((i + row) % 2) continue; g.fillRect(i * 32, 128 + row * 32, 32, 32); g.fillRect(i * 32, 320 + row * 32, 32, 32); }
    words('BOOT  CAMP', 512, 260, 128, '#33402a');
    box('rings', '#c29a68');
    inside('rings', () => { for (let i = 17; i > 0; i--) { g.strokeStyle = i % 2 ? 'rgba(116,74,40,.55)' : 'rgba(150,104,62,.5)'; g.lineWidth = 2 + (i % 3); g.beginPath(); g.ellipse(126 + speck(i, 25) * 3, 510, i * 7.6, i * 7.2, 0.3, 0, 7); g.stroke(); } g.strokeStyle = 'rgba(60,36,20,.7)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.3; g.beginPath(); g.moveTo(128, 512); g.lineTo(128 + Math.cos(a) * (50 + i * 11), 512 + Math.sin(a) * (50 + i * 11)); g.stroke(); } g.strokeStyle = '#4a3423'; g.lineWidth = 12; g.beginPath(); g.arc(128, 512, 126, 0, 7); g.stroke(); });
    box('arrow', '#1d1f22');
    inside('arrow', () => { g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1; for (let i = 0; i < 64; i++) { g.strokeRect(256 + i * 4, 380, 4, 270); g.strokeRect(250, 384 + i * 4, 270, 4); } g.strokeStyle = '#f2b51d'; g.lineWidth = 30; g.lineJoin = 'miter'; for (const y of [490, 560]) { g.beginPath(); g.moveTo(306, y + 28); g.lineTo(384, y - 42); g.lineTo(462, y + 28); g.stroke(); } });
    box('flag', '#2f4a34');
    inside('flag', () => { g.fillStyle = '#d9a92a'; g.fillRect(512, 496, 384, 32); g.beginPath(); g.arc(704, 512, 76, 0, 7); g.fill(); g.fillStyle = '#2f4a34'; g.beginPath(); g.arc(704, 512, 62, 0, 7); g.fill(); g.strokeStyle = '#e9e2d2'; g.lineWidth = 14; for (const y of [500, 530]) { g.beginPath(); g.moveTo(670, y + 14); g.lineTo(704, y - 20); g.lineTo(738, y + 14); g.stroke(); } });
    box('crate', '#5c6240');
    inside('crate', () => { g.strokeStyle = '#e4dcc0'; g.lineWidth = 4; g.strokeRect(14, 654, 356, 164); words('BOOTS', 192, 706, 78, '#e4dcc0'); words('SIZE 9  ×  40 PAIRS', 192, 778, 34, '#e4dcc0'); });
    box('plate', '#e3b82d'); words('80 0T CP', 512, 674, 52, '#1d1c1a');
    box('keepout', '#ddd6c4');
    inside('keepout', () => { g.fillStyle = '#b8291f'; g.fillRect(640, 640, 256, 62); words('KEEP LOW', 768, 673, 50, '#f3ecdc'); words('HEADS DOWN', 768, 738, 44, '#2a2622'); words('BOTTOMS TOO', 768, 790, 40, '#2a2622'); });
    box('target', '#e4dcc8');
    inside('target', () => { for (const [r, k] of [[88, '#2b2b2b'], [70, '#e4dcc8'], [52, '#b8291f'], [32, '#e4dcc8'], [14, '#b8291f']] as const) { g.fillStyle = k; g.beginPath(); g.arc(480, 800, r, 0, 7); g.fill(); } });
    box('vent', '#3a4028'); g.fillStyle = '#171a12'; for (let i = 0; i < 9; i++) g.fillRect(908, 398 + i * 27, 104, 14);
    // Dirt and wear over the lot
    const n = noise(256, 256, 7, 131, 5);
    g.globalCompositeOperation = 'multiply';
    g.drawImage(pixels(256, 256, (i) => { const v = 205 + (n[i]! - 0.36) * 130; return [v, v * 0.97, v * 0.92]; }), 0, 0, 1024, 1024);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(82,62,44,${speck(i, 26) * 0.5})`; g.beginPath(); g.ellipse(speck(i, 27) * 1024, speck(i, 28) * 1024, 1 + speck(i, 29) * 4, 1 + speck(i, 30) * 2.4, speck(i, 31) * 3, 0, 7); g.fill(); }
  });
  const t = new CanvasTexture(c);
  t.colorSpace = 'srgb'; t.anisotropy = 8;
  return t;
};

/** How many metres each picture covers. */
export const SIZE = { timber: 1, bark: 1.1, sack: 0.5, canvas: 1.4, camo: 0.6, kit: 0.4, paint: 1.6, iron: 1.2, plain: 0.6, gold: 1, water: 1.4, print: 1, pine: 1, grass: 1, fence: 0.4, leaves: 1 } as const;
export type Stuff = keyof typeof SIZE;

function make(): Record<Stuff, MeshStandardMaterial> {
  const matt = (extra: ConstructorParameters<typeof MeshStandardMaterial>[0], bump = 1) => new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, normalScale: new Vector2(bump, bump), ...extra });
  const card = (map: Texture, cut: number) => matt({ map, alphaTest: cut, roughness: 0.95 });
  const kit = cloth(64, 1.6, 0.8, 142), ripple = noise(256, 256, 6, 151, 4), all = {
    timber: matt(timber()), bark: matt(bark()), sack: matt(cloth(46, 2.6, 0.9, 141)), canvas: matt({ ...cloth(110, 3.4, 0.35, 143), side: DoubleSide }), camo: matt({ ...camouflage(), side: DoubleSide }), kit: matt(kit),
    paint: matt({ ...paint(), roughness: 1, metalness: 0.15 }), iron: matt({ ...iron(), roughness: 0.5, metalness: 0.45, side: DoubleSide }), plain: matt({ ...plain(), roughness: 0.78 }, 0.45),
    gold: matt({ roughness: 0.24, metalness: 0.9, emissive: new Color('#a86a00'), emissiveIntensity: 0.32 }), water: matt({ normalMap: relief(ripple, 256, 256, 4), roughness: 0.05, metalness: 0.1 }, 0.35),
    print: matt({ map: printed(), roughness: 0.75, side: DoubleSide }), pine: card(branch(), 0.35), grass: card(tuft(), 0.35), fence: matt({ map: mesh(), alphaTest: 0.04, transparent: true, depthWrite: false, side: DoubleSide, roughness: 0.6 }), leaves: card(leaves(), 0.4),
  };
  return all;
}
let made: Record<Stuff, MeshStandardMaterial> | null = null;
/** Made the first time that they are asked for, and then shared. */
export const stuff = (name: Stuff): MeshStandardMaterial => (made ??= make())[name];
