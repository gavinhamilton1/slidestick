// Turns the SVGs in assets/showdown into the pictures that Portal Clash loads.
// Run it after changing the artwork: node scripts/clash-art.mjs
// Add the start of a name to do only those, such as: node scripts/clash-art.mjs energy
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const FROM = 'assets/showdown/', TO = 'src/clash/art/';
// name, source, width in pixels, and the parts to rub out (in the SVG's own units)
const art = [
  ['board', 'board/board-empty', 2200],
  // Their fire and shots are drawn by the game, so they come off the pictures.
  ['dragon', 'champions/dragon', 760, [[1560, 700], [1580, 660], [1725, 615], [1870, 380], [2240, 380], [2240, 1110], [1725, 1110], [1712, 1010], [1600, 790]]],
  ['drone', 'champions/drone', 620, [[930, 965], [1000, 930], [1090, 880], [1620, 960], [1620, 1385], [930, 1385]]],
  ['hero', 'champions/hero', 520],
  ['scout', 'champions/scout', 520],
  ['guard', 'champions/guard', 540],
  ['runner', 'champions/runner', 520],
  ['rover', 'champions/rover', 580],
  ['blocker', 'champions/blocker', 580],
  ...['dragon', 'hero', 'scout', 'guard', 'drone', 'runner', 'rover', 'blocker'].map((n) => [`face-${n}`, `portraits/${n}`, 150]),
  ['resting', 'gauges/resting', 120],
  ['fire', 'effects/dragon-fire', 700],
  ['arrow', 'effects/spirit-arrow', 480],
  ['bolt', 'effects/pulse-bolt', 480],
  ['hit', 'effects/hit', 560],
  ['portal', 'effects/portal', 620],
  ['crystal', 'prize/time-crystal', 520],
  // And in two parts, for when somebody takes it.
  ['crystal-only', 'prize/time-crystal', 520, [[0, 1340], [400, 1340], [660, 1400], [790, 1512], [920, 1400], [1200, 1340], [1620, 1340], [1620, 2160], [0, 2160]]],
  ['crystal-stand', 'prize/time-crystal', 520, [[0, 0], [1620, 0], [1620, 1300], [1200, 1300], [920, 1400], [790, 1512], [660, 1400], [400, 1300], [0, 1300]]],
  ['vault-teal', 'prize/vault-teal', 260],
  ['vault-orange', 'prize/vault-orange', 260],
  ['logo', 'logo/logo', 900],
  ...['teal', 'orange'].flatMap((s) => [
    ...[1, 2, 3].map((n) => [`slab-${s}-${n}`, `boxes/slab-${s}-${n}`, 420]),
    // As many as vault-gauges.mjs has drawn.
    ...Array.from({ length: 30 }, (_, n) => [`energy-${s}-${n}`, `gauges/energy-${s}-${n}`, 535]).filter(([, source]) => existsSync(`${FROM}${source}.svg`)),
  ]),
].filter(([name]) => name.startsWith(process.argv[2] ?? ''));

mkdirSync(TO, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
let total = 0;
await Promise.all(art.map(async ([name, source, width, rub]) => {
  const page = await browser.newPage();
  const svg = readFileSync(`${FROM}${source}.svg`).toString('base64');
  const data = await page.evaluate(async ({ svg, width, rub }) => {
    const text = atob(svg), [, , w, h] = text.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    const img = new Image();
    img.width = width;
    img.height = Math.round((width * h) / w);
    // A size of its own makes the browser draw it sharp at that size.
    img.src = URL.createObjectURL(new Blob([text.replace('<svg ', `<svg width="${img.width}" height="${img.height}" `)], { type: 'image/svg+xml' }));
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, img.width, img.height);
    if (rub) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.filter = 'blur(2px)';
      ctx.beginPath();
      rub.forEach(([x, y]) => ctx.lineTo((x * width) / w, (y * width) / w));
      ctx.fill();
    }
    return canvas.toDataURL('image/webp', 0.88).split(',')[1];
  }, { svg, width, rub });
  const file = Buffer.from(data, 'base64');
  total += file.length;
  writeFileSync(`${TO}${name}.webp`, file);
  await page.close();
}));
await browser.close();
console.log(`${art.length} pictures, ${Math.round(total / 1024)} KB`);
