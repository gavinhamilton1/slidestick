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
    ${img('clash/champions/knight', 150, 575, 310)}${img('clash/champions/runner', 575, 580, 320)}
    ${foot('#0b0d2c')}`,
};
/** Beat Deck has the printed deck, which is a picture of the 3D model, in a club that is `w` wide with its floor at `far`. */
const deckArt = (w, h, far, deck) => {
  const colours = ['#5fd4ff', '#f5306f', '#d3f531', '#fb9a3c', '#c792ff'];
  const beams = colours.map((c, i) => { const x = (w * (i + 0.5)) / 5, t = [150, -120, 40, -160, 90][i]; return `<path d="M${x - 5} 0h10L${x + t + 80} ${far + 80}H${x + t - 80}z" fill="${c}" opacity=".32"/>`; }).join('');
  const bars = Array.from({ length: 30 }, (_, i) => { const tall = far * (0.3 + 0.4 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6))), bw = w / 30; return `<rect x="${i * bw + 3}" y="${far - tall}" width="${bw - 6}" height="${tall}" rx="4" fill="${i % 2 ? '#7a45ea' : '#4a5cf0'}"/>`; }).join('');
  const heads = Array.from({ length: Math.ceil(w / 44) + 1 }, (_, i) => { const u = ((i * 7919) % 13) / 13, x = i * 44, y = far - 34 - u * 34; return `<circle cx="${x}" cy="${y}" r="19"/><rect x="${x - 24}" y="${y + 15}" width="48" height="120" rx="19"/>${u < 0.6 ? `<path d="M${x - 20} ${y + 30}L${x - 27} ${y - 38}M${x + 20} ${y + 30}L${x + 27} ${y - 38}" stroke="#07081f" stroke-width="11" stroke-linecap="round"/>` : ''}`; }).join('');
  const wave = [[0, -1], [1, 1]].map(([side, up]) => Array.from({ length: Math.ceil(w / 9) }, (_, i) => { const beat = (i % 14) / 14, tall = 8 + 62 * Math.exp(-3.2 * beat) * (0.75 + 0.25 * Math.sin(i * 2.3 + side)); return `<rect x="${i * 9}" y="${up < 0 ? far + 96 - tall : far + 100}" width="6" height="${tall}" fill="${colours[side]}"/>`; }).join('')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" style="position:absolute;left:0;top:0"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#0a0b2a"/><stop offset="1" stop-color="#2c1f7a"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${beams}${bars}<g fill="#07081f">${heads}</g><rect y="${far + 14}" width="${w}" height="${168}" fill="#07081f"/>${wave}<rect x="${w / 2 - 2}" y="${far + 14}" width="4" height="168" fill="#fff"/></svg>
    ${glow(deck[0], deck[1], deck[2] * 1.25, 'rgba(95,212,255,.5)')}<img src="data:image/webp;base64,${readFileSync('assets/deck/model.webp').toString('base64')}" style="left:${deck[0]}px;top:${deck[1]}px;width:${deck[2]}px;transform:translate(-50%,-50%) rotate(${deck[3]}deg);filter:drop-shadow(0 26px 22px rgba(0,0,0,.6))">`;
};
/** Street Shift has a picture from the game itself, from scripts/drive-picture.mjs, tilted to make it look faster. */
POSTERS['street-shift'] = `<img src="data:image/webp;base64,${readFileSync('assets/drive/slide.webp').toString('base64')}" style="left:360px;top:480px;width:${W}px;transform:translate(-50%,-50%) rotate(-5deg) scale(1.13)">
  <i style="inset:0;background:linear-gradient(rgba(74,44,140,.45),transparent 34%)"></i>${glow(330, 150, 620, 'rgba(255,170,90,.55)', 'mix-blend-mode:screen')}${foot('#0b0d2c')}`;
/** Boot Camp has one as well, from scripts/camp-picture.mjs. */
POSTERS['boot-camp'] = `<img src="data:image/webp;base64,${readFileSync('assets/camp/jump.webp').toString('base64')}" style="left:360px;top:480px;width:${W}px;transform:translate(-50%,-50%) rotate(4deg) scale(1.1)">
  <i style="inset:0;background:linear-gradient(rgba(30,60,120,.35),transparent 30%)"></i>${glow(520, 120, 620, 'rgba(255,214,140,.5)', 'mix-blend-mode:screen')}${foot('#0b0d2c')}`;
const letters = `<style>@font-face{font-family:L;src:url(data:font/woff2;base64,${readFileSync('site/fonts/barlow-condensed-latin-800-italic.woff2').toString('base64')})}
  b{position:absolute;left:0;width:100%;text-align:center;font:italic 800 210px/1 L;letter-spacing:-3px;color:#d3f531;-webkit-text-stroke:44px #0a0b2a;paint-order:stroke fill;transform:rotate(-5deg)}b+b{color:#fff}</style>`;
POSTERS['beat-deck'] = `${deckArt(W, H, 170, [360, 455, 716, 7])}${foot('#0b0d2c')}`;
const NAMES = {
  'beat-deck': `${letters}<b style="top:560px">BEAT</b><b style="top:732px">DECK</b>`,
  'street-shift': `${letters}<b style="top:580px;font-size:200px;color:#ffc93c">STREET</b><b style="top:742px;font-size:200px">SHIFT</b>`,
  'boot-camp': `${letters}<b style="top:590px">BOOT</b><b style="top:752px">CAMP</b>`,
  'rocket-blaster': words('rocket/logo', [-48, -34, 466, 176], 120, 655, 440) + words('rocket/logo', [417, -34, 525, 176], 80, 775, 580),
  'puck-duel': img('duel/logo', 360, 850, 690),
  'portal-clash': img('clash/logo/logo', 360, 790, 620),
};

const browser = await chromium.launch({ channel: 'chrome' });
/** Takes a picture of some HTML. Chrome can save WebP, which is a fraction of the size. */
async function shoot(file, width, height, html) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<style>body{margin:0;width:${width}px;height:${height}px;overflow:hidden;position:relative;background:#0b0d2c}img,i,div{position:absolute;display:block}</style>${html}`);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  const png = (await page.screenshot()).toString('base64');
  const webp = await page.evaluate(async (data) => {
    const i = new Image();
    i.src = `data:image/png;base64,${data}`;
    await i.decode();
    const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height });
    c.getContext('2d').drawImage(i, 0, 0);
    return c.toDataURL('image/webp', 0.86).split(',')[1];
  }, png);
  writeFileSync(`site/img/${file}.webp`, Buffer.from(webp, 'base64'));
  console.log(file, `${Math.round((webp.length * 0.75) / 1024)} KB`);
}
// Name some to make only those.
const wanted = process.argv.slice(2), want = (name) => !wanted.length || wanted.includes(name);
await Promise.all([
  ...Object.entries(POSTERS).filter(([name]) => want(name)).map(([name, scene]) => shoot(`poster-${name}`, W, H, scene + NAMES[name])),
  ...(want('beat-deck') ? [shoot('beat-deck', 1200, 834, deckArt(1200, 834, 190, [600, 520, 800, 7]))] : []), // for the website
]);
await browser.close();
