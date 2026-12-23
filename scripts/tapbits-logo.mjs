// Makes the other pictures of the Tapbits logo from site/img/logo.svg: a big PNG, the small one in the
// page headers and the picture that shows when the site is shared.
// Run it with: node scripts/tapbits-logo.mjs   It needs Python with Pillow for the .webp file.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const data = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const LOGO = data('site/img/logo.svg', 'image/svg+xml');
const [, w, h] = readFileSync('site/img/logo.svg', 'utf8').match(/width="(\d+)" height="(\d+)"/).map(Number);
const browser = await chromium.launch({ channel: 'chrome' });
async function draw(path, width, height, html, scale = 1, omitBackground = true) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(`<style>@font-face{font-family:Logo;font-weight:800;font-style:italic;src:url(${data('site/fonts/barlow-condensed-latin-800-italic.woff2', 'font/woff2')})}
    body{margin:0;overflow:hidden}img{display:block}</style>${html}`);
  await page.evaluate(async () => {
    await document.fonts.load('italic 800 40px Logo');
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path, omitBackground });
  await page.close();
}
await draw('assets/tapbits-logo.png', w, h, `<img src="${LOGO}" style="width:${w}px">`, 2);
const small = join(mkdtempSync(join(tmpdir(), 'tapbits-')), 'small.png');
await draw(small, 320, Math.round(320 * h / w), `<img src="${LOGO}" style="width:320px">`);
execFileSync('python3', ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],quality=90,method=6)', small, 'site/img/wordmark.webp']);
await draw('public/share.png', 1200, 630, `
  <div style="position:relative;width:1200px;height:630px;background:#10123d;overflow:hidden;font:italic 800 58px/1 Logo;color:#fff">
    <div style="position:absolute;left:980px;top:190px;width:340px;height:96px;background:#fb7a52;transform:rotate(-11deg)"></div>
    <div style="position:absolute;left:1080px;top:318px;width:240px;height:34px;background:#d3f531;transform:rotate(-11deg)"></div>
    <img src="${data('site/img/tablet.webp', 'image/webp')}" style="position:absolute;left:470px;top:120px;width:800px">
    <img src="${LOGO}" style="position:absolute;left:30px;top:44px;width:530px">
    <div style="position:absolute;left:60px;top:378px">3D printed<br>pieces and games<br>for your tablet</div>
  </div>`, 1, false);
await browser.close();
