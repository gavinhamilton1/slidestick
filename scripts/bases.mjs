/**
 * Draws the picture of the printed bases for the docs, straight from models/Slidestick/Slidestick-figures.scad.
 * Run it with `node scripts/bases.mjs`. It needs OpenSCAD and Chrome.
 */
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';

const MODEL = 'models/Slidestick/Slidestick-figures.scad';
const OPENSCAD = process.env.OPENSCAD ?? '/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD';
const run = promisify(execFile), dir = mkdtempSync(join(tmpdir(), 'bases-')), scad = join(dir, 'bases.scad');
writeFileSync(scad, `use <${resolve(MODEL)}>\nn = 0; w = 0;\nif (w == 0) plinth_2d(n); else label_2d(n);\n`);
const part = async (n, w) => {
  const out = join(dir, `${w}-${n}.svg`);
  await run(OPENSCAD, ['-D', `n=${n}`, '-D', `w=${w}`, '-o', out, scad]);
  return readFileSync(out, 'utf8').match(/ d="([^"]+)"/)[1];
};
const source = readFileSync(MODEL, 'utf8');
const layouts = [...source.match(/layouts = \[([\s\S]*?)\];/)[1].matchAll(/(-?[\d.]+), (-?[\d.]+)\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
const bases = await Promise.all(Array.from({ length: 8 }, async (_, n) => {
  const [plinth, label] = await Promise.all([part(n, 0), part(n, 1)]);
  const pads = layouts.slice(n * 3, n * 3 + 3).map(([x, y]) => `<circle cx="${x}" cy="${-y}" r="4" fill="#ced3e2"/>`).join('');
  return `<svg viewBox="-20 -20 40 40"><path d="${plinth}" fill="#4a4e60"/><circle r="4.8" fill="#10123d"/>${pads}<path d="${label}" fill="#d3f531" fill-rule="evenodd"/></svg>`;
}));
rmSync(dir, { recursive: true });
const JOBS = [['Flyer', 'Dragon, Drone,<br>Phoenix or Jet'], ['Attacker', 'Knight, Runner,<br>Sorcerer or Ranger'], ['Scout', 'Scout, Rover,<br>Witch or Soldier'], ['Defender', 'Guard, Blocker,<br>Dwarf or Tank']];
const row = (from, name, colour) => bases.slice(from, from + 4).map((svg, i) => `<div>${svg}<p style="color:${colour}">${name}${i + 1}</p></div>`).join('');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await page.setContent(`<style>body{margin:0;background:#10123d;color:#fff;font:600 22px/1.3 system-ui;text-align:center}main{display:grid;grid-template-columns:repeat(4,1fr);padding:30px 20px;gap:14px 10px}h2{margin:0;font-size:32px;color:#d3f531}p{margin:0}svg{width:270px;display:block;margin:auto}div p{font-size:30px;font-weight:800}</style>
  <main>${JOBS.map(([job, who]) => `<header><h2>${job}</h2><p>${who}</p></header>`).join('')}${row(0, 'A', '#5fd4e6')}${row(4, 'B', '#ffa84d')}</main>`);
await page.screenshot({ path: 'docs/images/bases.png' });
await browser.close();
