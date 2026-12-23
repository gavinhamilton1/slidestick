/**
 * Puts together the poster for each game on the games page, from the game's own artwork.
 * Run it with `node scripts/posters.mjs`. It needs Chrome, like the browser tests do.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const W = 720, H = 960;
const art = (name) => `data:image/svg+xml;base64,${readFileSync(`assets/${name}.svg`).toString('base64')}`;
/** A picture with its middle at x, y. */
const img = (name, x, y, w, { turn = 0, flip = false, css = '' } = {}) =>
  `<img src="${art(name)}" style="left:${x}px;top:${y}px;width:${w}px;transform:translate(-50%,-50%) rotate(${turn}deg)${flip ? ' scaleX(-1)' : ''};${css}">`;
const glow = (x, y, size, colour, css = '') =>
  `<i style="left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;background:radial-gradient(closest-side,${colour},transparent);${css}"></i>`;
/** The bottom goes dark, so that the name stands out. */
const foot = (colour) => `<i style="left:0;bottom:0;width:${W}px;height:400px;background:linear-gradient(transparent,${colour} 78%)"></i>`;
/** Part of a wide logo, so that its words can go on two lines. */
const words = (name, [x, y, w, h], left, top, width) => {
  const svg = readFileSync(`assets/${name}.svg`, 'utf8').replace(/viewBox="[^"]*"/, `viewBox="${x} ${y} ${w} ${h}"`);
  return `<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" style="left:${left}px;top:${top}px;width:${width}px;mask:linear-gradient(90deg,transparent,#000 2.5%,#000 97.5%,transparent)">`;
};

const flame = 'filter:drop-shadow(0 0 18px #ffb347)';
const POSTERS = {
  'rocket-blaster': `
    ${img('rocket/nebula-far', 360, 480, 900)}${img('rocket/nebula-near', 380, 420, 1000)}
    ${glow(470, 250, 900, 'rgba(139,86,240,.55)')}
    ${img('rocket/station-ring', 480, 240, 560, { turn: 38 })}${img('rocket/station-body', 480, 240, 410, { turn: 12 })}${img('rocket/station-core', 480, 240, 250)}
    ${glow(480, 240, 340, 'rgba(182,255,107,.45)', 'mix-blend-mode:screen')}
    ${img('rocket/asteroid-large-1', 90, 150, 220, { turn: 20 })}${img('rocket/asteroid-small-1', 215, 60, 80)}
    ${img('rocket/asteroid-large-2', 640, 640, 250, { turn: -30 })}${img('rocket/asteroid-small-2', 60, 420, 100, { turn: 50 })}
    ${img('rocket/drone', 640, 470, 120, { turn: 200 })}${img('rocket/drone', 105, 300, 100, { turn: 150 })}
    ${img('rocket/shot', 362, 372, 62, { turn: 24 })}${img('rocket/shot', 330, 445, 62, { turn: 24 })}
    ${img('rocket/explosion-3', 398, 318, 170)}
    ${img('rocket/flame-2', 178, 748, 120, { turn: 24, css: flame })}${img('rocket/rocket', 262, 570, 330, { turn: 24 })}
    ${foot('#0b0d2c')}`,
  'puck-duel': `
    <div style="left:-190px;top:-150px;width:1100px;height:1580px;transform:rotate(-13deg)">
      <img src="${art('duel/table-floor')}" style="left:0;top:0;width:1100px"><img src="${art('duel/table-frame')}" style="left:0;top:0;width:1100px">
    </div>
    ${glow(470, 210, 720, 'rgba(255,166,77,.38)')}${glow(240, 620, 760, 'rgba(95,212,255,.36)')}
    ${img('duel/goal-glow', 432, 380, 330, { turn: 196, css: 'mix-blend-mode:screen' })}
    ${img('duel/ring-orange', 480, 205, 460, { turn: 196, css: 'filter:drop-shadow(0 0 26px rgba(255,166,77,.8))' })}${img('duel/piece-orange', 487, 180, 235, { turn: 196 })}
    ${img('duel/goal-glow', 262, 440, 330, { turn: 24, css: 'mix-blend-mode:screen' })}
    ${img('duel/ring-blue', 205, 625, 500, { turn: 24, css: 'filter:drop-shadow(0 0 30px rgba(95,212,255,.8))' })}${img('duel/piece-blue', 215, 602, 255, { turn: 24 })}
    ${img('duel/trail-blue', 368, 452, 92, { turn: 24 })}${glow(415, 372, 300, 'rgba(160,232,255,.9)', 'mix-blend-mode:screen')}${img('duel/puck-blue', 415, 372, 112, { turn: 24 })}
    ${foot('#081019')}`,
  'portal-clash': `
    <img src="${art('clash/board/board-empty')}" style="left:-640px;top:0;height:1040px">
    <i style="inset:0;background:linear-gradient(100deg,rgba(6,40,56,.5),transparent 42%,transparent 58%,rgba(66,30,6,.5))"></i>
    ${glow(360, 400, 760, 'rgba(150,130,255,.5)', 'mix-blend-mode:screen')}
    ${img('clash/effects/portal', 360, 330, 520, { css: 'opacity:.85;mix-blend-mode:screen' })}
    ${img('clash/champions/dragon', 175, 215, 420)}${img('clash/champions/drone', 560, 200, 350, { flip: true })}
    ${img('clash/prize/time-crystal', 362, 430, 300, { css: 'filter:drop-shadow(0 0 34px #b9a3ff)' })}
    ${img('clash/champions/hero', 150, 575, 310)}${img('clash/champions/runner', 575, 580, 320)}
    ${foot('#0b0d2c')}`,
};
const NAMES = {
  'rocket-blaster': words('rocket/logo', [-48, -34, 466, 176], 120, 655, 440) + words('rocket/logo', [417, -34, 525, 176], 80, 775, 580),
  'puck-duel': img('duel/logo', 360, 850, 690),
  'portal-clash': img('clash/logo/logo', 360, 790, 620),
};

const browser = await chromium.launch({ channel: 'chrome' });
await Promise.all(Object.entries(POSTERS).map(async ([name, scene]) => {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(`<style>body{margin:0;width:${W}px;height:${H}px;overflow:hidden;position:relative;background:#0b0d2c}img,i,div{position:absolute;display:block}</style>${scene}${NAMES[name]}`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  // Chrome can save WebP, which is a fraction of the size.
  const png = (await page.screenshot()).toString('base64');
  const webp = await page.evaluate(async (data) => {
    const i = new Image();
    i.src = `data:image/png;base64,${data}`;
    await i.decode();
    const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height });
    c.getContext('2d').drawImage(i, 0, 0);
    return c.toDataURL('image/webp', 0.86).split(',')[1];
  }, png);
  writeFileSync(`site/img/poster-${name}.webp`, Buffer.from(webp, 'base64'));
  console.log(name, `${Math.round((webp.length * 0.75) / 1024)} KB`);
}));
await browser.close();
