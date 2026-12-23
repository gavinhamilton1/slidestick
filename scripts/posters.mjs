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
/** Beat Deck is drawn by its own code, so this is the same picture made again, `w` wide with its horizon at `far`. */
const deckArt = (w, h, far) => {
  const mid = w / 2, line = h * 0.58, k = w / 720, lanes = [-1, -0.02, 0.36, 0.72, 1].map((x) => [mid + x * 105 * k, mid + x * 420 * k]);
  const colours = ['#5fd4ff', '#d3f531', '#f5306f', '#fb9a3c'], at = (lane, d) => { const y = far + (line - far) * d, f = (i) => lanes[i][0] + (lanes[i][1] - lanes[i][0]) * d; return [(f(lane) + f(lane + 1)) / 2, y, (f(lane + 1) - f(lane)) * 0.42]; };
  const note = (lane, d) => { const [x, y, r] = at(lane, d), c = colours[lane], e = (dy, s, fill) => `<ellipse cx="${x}" cy="${y + dy * r}" rx="${r * s}" ry="${r * s * 0.42}" fill="${fill}"/>`; return `<g filter="url(#g)">${e(0, 1.15, c)}</g>${e(0.26, 1, '#05061a')}${e(0.13, 1, c)}${e(0, 1, c)}${e(-0.03, 0.66, '#fff')}${e(0, 0.48, c)}`; };
  const heads = Array.from({ length: Math.ceil(w / 34) + 1 }, (_, i) => { const u = ((i * 7919) % 13) / 13, x = i * 34, y = far - 26 - u * 26; return `<circle cx="${x}" cy="${y}" r="15"/><rect x="${x - 19}" y="${y + 12}" width="38" height="70" rx="15"/>${u < 0.6 ? `<path d="M${x - 16} ${y + 24}L${x - 21} ${y - 30}M${x + 16} ${y + 24}L${x + 21} ${y - 30}" stroke="#07081f" stroke-width="9" stroke-linecap="round"/>` : ''}`; }).join('');
  const beams = ['#5fd4ff', '#f5306f', '#d3f531', '#fb9a3c', '#c792ff'].map((c, i) => { const x = (w * (i + 0.5)) / 5, t = [150, -120, 40, -160, 90][i]; return `<path d="M${x - 4} 0h8L${x + t + 70} ${far + 60}H${x + t - 70}z" fill="${c}" opacity=".3"/>`; }).join('');
  const bars = Array.from({ length: 30 }, (_, i) => { const tall = far * (0.3 + 0.38 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6))), bw = w / 30; return `<rect x="${i * bw + 3}" y="${far - tall}" width="${bw - 6}" height="${tall}" rx="4" fill="${i % 2 ? '#7a45ea' : '#4a5cf0'}"/>`; }).join('');
  const wide = w > h, q = wide ? 0.8 : 1, X = mid - (wide ? 170 : 60) * k, Y = line + (wide ? 175 : 250) * q, R = 285 * q, grooves = Array.from({ length: 15 }, (_, i) => `<circle cx="${X}" cy="${Y}" r="${R * (0.42 + i * 0.037)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" style="position:absolute;left:0;top:0"><defs><filter id="g" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="16"/></filter><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#0a0b2a"/><stop offset="1" stop-color="#2c1f7a"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>${beams}${bars}<g fill="#07081f">${heads}</g>
    <path d="M${lanes[0][0]} ${far}H${lanes[4][0]}L${lanes[4][1] + (lanes[4][1] - lanes[4][0]) * 0.6} ${line + (line - far) * 0.6}H${lanes[0][1] + (lanes[0][1] - lanes[0][0]) * 0.6}z" fill="#0a0b2a" opacity=".95"/>
    ${colours.map((c, i) => `<path d="M${lanes[i][0]} ${far}H${lanes[i + 1][0]}L${lanes[i + 1][1]} ${line}H${lanes[i][1]}z" fill="${c}" opacity=".13"/>`).join('')}
    <path d="M${at(0, 0.3)[0] - at(0, 0.3)[2]} ${at(0, 0.3)[1]}h${at(0, 0.3)[2] * 2}L${at(0, 0.8)[0] + at(0, 0.8)[2]} ${at(0, 0.8)[1]}h${-at(0, 0.8)[2] * 2}z" fill="#5fd4ff" opacity=".45" stroke="#5fd4ff" stroke-width="5"/>
    <path d="M${Array.from({ length: 41 }, (_, i) => { const [x, y, r] = at(0, 0.34 + (i / 40) * 0.42); return `${x + Math.sin((i / 40) * 15) * r * 0.65} ${y}`; }).join('L')}" fill="none" stroke="#fff" stroke-width="${11 * k}" stroke-linejoin="round" stroke-linecap="round"/>
    ${lanes.map(([a, b], i) => `<path d="M${a} ${far}L${b + (b - a) * 0.6} ${line + (line - far) * 0.6}" stroke="${i % 4 ? '#5c62c8' : '#fff'}" stroke-width="${i % 4 ? 2 : 6}"/>`).join('')}
    ${note(1, 0.12)}${note(2, 0.26)}${note(1, 0.42)}${note(2, 0.62)}${note(1, 0.86)}
    <circle cx="${X}" cy="${Y}" r="${R * 1.05}" fill="#5fd4ff" filter="url(#g)" opacity=".8"/><circle cx="${X}" cy="${Y}" r="${R}" fill="#0d0e1c" stroke="#5fd4ff" stroke-width="7"/><g fill="none" stroke="#474c86" stroke-width="2">${grooves}</g>
    ${[0.5, 3.64].map((a) => `<path d="M${X} ${Y}L${X + Math.cos(a) * R} ${Y + Math.sin(a) * R}A${R} ${R} 0 0 1 ${X + Math.cos(a + 0.5) * R} ${Y + Math.sin(a + 0.5) * R}z" fill="#fff" opacity=".08"/>`).join('')}
    <circle cx="${X}" cy="${Y}" r="${R * 0.35}" fill="#5fd4ff" stroke="#fff" stroke-width="5"/><circle cx="${X}" cy="${Y}" r="9" fill="#0a0b2a"/>
    ${[['#d3f531', 0], ['#f5306f', 1]].map(([c, i]) => `<rect x="${X + R + (28 + (wide ? i * 165 : 0)) * q}" y="${Y - 150 * q + i * (wide ? 0 : 165 * q)}" width="${142 * q}" height="${142 * q}" rx="22" fill="${c}" stroke="#05061a" stroke-width="7"/><rect x="${X + R + (44 + (wide ? i * 165 : 0)) * q}" y="${Y - 134 * q + i * (wide ? 0 : 165 * q)}" width="${110 * q}" height="${110 * q}" rx="13" fill="#fff" opacity=".3"/>`).join('')}
  </svg>`;
};
const letters = `<style>@font-face{font-family:L;src:url(data:font/woff2;base64,${readFileSync('site/fonts/barlow-condensed-latin-800-italic.woff2').toString('base64')})}
  b{position:absolute;left:0;width:100%;text-align:center;font:italic 800 210px/1 L;letter-spacing:-3px;color:#d3f531;-webkit-text-stroke:44px #0a0b2a;paint-order:stroke fill;transform:rotate(-5deg)}b+b{color:#fff}</style>`;
POSTERS['beat-deck'] = `${deckArt(W, H, 190)}${foot('#0b0d2c')}`;
const NAMES = {
  'beat-deck': `${letters}<b style="top:560px">BEAT</b><b style="top:732px">DECK</b>`,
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
  ...(want('beat-deck') ? [shoot('beat-deck', 1200, 834, deckArt(1200, 834, 200))] : []), // for the website
]);
await browser.close();
