// Makes the logos of the printed pieces, Squadbits, Deckbit and Drivebit, from the Tapbits one. The smoke and
// the swooshes are taken from site/img/logo.svg, and the badge, lettering and mascots are drawn here.
// Run it with: node scripts/piece-logos.mjs   It needs Python with Pillow for the .webp files.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const W = 2400, H = 1238;
const SMOKE = [9, 14, 15, 17, 22, 24, 30, 37, 38, 40, 48, 56, 57, 71, 96, 97, 116, 120, 128, 136, 165, 177, 189, 192, 196, 201, 231, 274, 295, 312, 350, 366];
const SWOOSHES = [36, 64, 66];
const NAVY = '#0e1038', LIME = '#d3f531', PINK = '#f8327a', CYAN = '#5fd4ff', ORANGE = '#fb9a3c';

const source = readFileSync('site/img/logo.svg', 'utf8');
const shapes = source.slice(source.indexOf('</defs>')).match(/<(?:path|ellipse)[^>]*>/g);
const used = [...SMOKE, ...SWOOSHES].map((i) => shapes[i]).join('');
const gradients = source.match(/<linearGradient[\s\S]*?<\/linearGradient>/g).filter((g) => used.includes(`url(#${g.match(/id="(\w+)"/)[1]})`)).join('');
const traced = (list) => `<g transform="scale(.230548) translate(-1575 -1180)" fill-rule="evenodd" stroke-width="4" stroke-linejoin="round">${list.map((i) => shapes[i]).join('')}</g>`;

// Each letter is 370 tall and upright. It is slanted and turned with the rest of its word.
const STEM = 'Q20 185 0 0Z';
const LETTERS = {
  A: [286, 'M88 0H200L292 370H180L168 300H120L108 370H-6ZM143 118L159 216H127Z'],
  B: [262, `M0 0H146C220 0 252 36 252 94C252 140 234 166 204 180C242 194 262 222 262 270C262 338 222 370 148 370H0${STEM}M99 80H130C150 80 156 90 156 110C156 132 150 142 130 142H99ZM99 222H134C156 222 162 234 162 256C162 278 156 290 134 290H99Z`],
  C: [250, 'M247 132L150 138C150 100 146 84 128 84C104 84 98 110 98 185C98 260 104 286 128 286C147 286 152 268 152 230L250 236C247 330 206 376 126 376C35 376 0 310 0 185C0 60 35 -6 126 -6C206 -6 246 40 247 132Z'],
  D: [264, `M0 0H138C232 0 264 70 264 185C264 300 232 370 138 370H0${STEM}M100 86H126C156 86 164 122 164 185C164 248 156 284 126 284H100Z`],
  E: [226, `M0 0H224L216 94L100 88V142L194 138V228L100 224V282L228 276L220 370H0${STEM}`],
  I: [112, `M0 0H112Q92 185 112 370H0${STEM}`],
  K: [286, `M0 0H108L101 132L170 0H288L188 174L294 370H174L112 240L100 262L108 370H0${STEM}`],
  Q: [262, 'M130 -6C222 -6 262 60 262 185C262 246 253 294 233 326L274 362L216 422L166 373Q149 376 130 376C40 376 0 310 0 185C0 60 40 -6 130 -6ZM131 84C106 84 98 112 98 185C98 258 106 286 131 286C156 286 164 258 164 185C164 112 156 84 131 84Z'],
  R: [272, `M0 0H150C228 0 260 45 260 118C260 172 238 206 206 222L278 370H164L114 246H100L108 370H0${STEM}M99 82H134C154 82 161 95 161 120C161 146 154 160 134 160H99Z`],
  S: [250, 'M240 120L146 126C145 92 140 78 122 78C106 78 98 86 98 100C98 122 114 131 152 150C214 182 250 208 250 266C250 336 206 376 124 376C42 376 2 336 0 248L97 242C98 278 106 292 126 292C144 292 152 284 152 270C152 246 134 238 98 220C40 190 4 162 4 104C4 36 46 -6 122 -6C200 -6 238 36 240 120Z'],
  T: [254, 'M0 0H256L249 95L177 90Q166 230 180 370H68Q84 230 77 90L3 95Z'],
  U: [258, 'M0 0H106Q95 120 98 240C98 274 106 288 129 288C152 288 160 274 160 240Q163 120 152 0H258Q247 120 256 245C256 335 210 376 128 376C46 376 2 335 2 245Q11 120 0 0Z'],
  V: [292, 'M-2 0H112L146 214L182 0H294L202 370H92Z'],
};
// How close some pairs sit, on top of the usual gap.
const KERN = { VE: -8, UA: -12 };

function word(text, x, y, sx, sy, id) {
  let at = 0;
  const glyphs = [...text].map((c, i) => {
    const [w, d] = LETTERS[c];
    const g = { d, at, id: `${id}${i}` };
    at += w + 34 + (KERN[c + text[i + 1]] ?? 0);
    return g;
  });
  const each = (f) => glyphs.map((g) => `<g transform="translate(${g.at} 0)">${f(g)}</g>`).join('');
  const place = `transform="translate(${x} ${y}) rotate(-8.3) skewX(-19) scale(${sx} ${sy})"`;
  const p = (g, more) => `<path d="${g.d}" fill-rule="evenodd" stroke-linejoin="round" ${more}/>`;
  const depth = [0, 8, 16, 24, 32, 40, 48];
  return {
    back: `<g ${place}>${each((g) => depth.map((s) => p(g, `transform="translate(${s * 0.7} ${s})" fill="${NAVY}" stroke="${NAVY}" stroke-width="80"`)).join(''))}</g>`,
    front: `<g ${place}>
      ${each((g) => p(g, `transform="translate(27 40)" fill="none" stroke="url(#glint)" stroke-width="46" stroke-linecap="round" stroke-dasharray="190 90 120 100"`))}
      ${each((g) => p(g, `transform="translate(14 22)" fill="${NAVY}" stroke="${NAVY}" stroke-width="42"`))}
      ${each((g) => p(g, `fill="url(#rim)" stroke="url(#rim)" stroke-width="30"`))}
      ${each((g) => `<clipPath id="${g.id}"><path d="${g.d}" clip-rule="evenodd"/></clipPath><g clip-path="url(#${g.id})">
        <path d="${g.d}" fill="#fffbd0" fill-rule="evenodd"/>
        ${p(g, 'transform="translate(9 9)" fill="url(#letter)"')}
        <path d="M-20 232Q70 196 150 190Q100 214 60 222Q170 210 310 158V176Q190 226 90 240Q40 244 -20 262Z" transform="translate(9 9)" fill="#ff8a45" opacity=".5"/></g>`)}
    </g>`,
  };
}

const POD = 'M702 500C760 250 1010 98 1310 98C1420 98 1520 120 1620 160L2165 375C2300 430 2312 560 2200 660C2150 700 1950 812 1760 930C1600 1040 1450 1075 1300 1072C960 1060 640 800 702 500Z';
const band = (w, c) => `<path d="${POD}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const badge = `<path d="${POD}" fill="${NAVY}" stroke="${NAVY}" stroke-width="128" stroke-linejoin="round" transform="translate(4 8)"/>
  <path d="${POD}" fill="url(#pod)"/>${band(62, '#25a9ab')}${band(50, '#50ecd9')}${band(24, '#27aeb9')}
  <path d="${POD}" fill="none" stroke="#6cf0fb" stroke-width="17" transform="translate(1455 585) scale(.965) translate(-1455 -585)"/>
  <path d="M1010 226Q1110 150 1270 152Q1130 172 1010 226Z" fill="${ORANGE}"/>
  <path d="M2122 434C2260 500 2230 570 2074 652C2190 560 2205 520 2122 434Z" fill="#f5a63f"/>
  <path d="M1376 1010Q1480 976 1545 962Q1500 1004 1376 1010Z" fill="${ORANGE}"/>`;
const smoke = `<path d="M620 850C730 830 800 900 792 975C862 985 905 1060 880 1130H700L560 1000Z" fill="#56bad1" stroke="#27749f" stroke-width="16"/>
  <path d="M330 545C236 600 208 690 238 775C222 860 246 940 330 985L560 1010C650 1010 706 960 712 880V560L640 470Z" fill="#a4ebf5" stroke="#27749f" stroke-width="18"/>
  <path d="M262 660C236 720 246 770 268 800C250 870 268 920 330 955" fill="none" stroke="#6bf0ea" stroke-width="22" stroke-linecap="round"/>${traced(SMOKE)}`;
const swooshes = `${traced(SWOOSHES)}<path d="M1484 1165Q1740 1110 1946 921L1890 938Q1730 1090 1484 1165Z" fill="${PINK}"/>
  <path d="M1098 1196Q1180 1192 1302 1108Q1190 1130 1098 1196Z" fill="#49c7ea"/>`;

// The three trails behind a mascot, with their ends at x and the middle one at y.
function trails(x, y, s = 1, c = PINK, c2 = '#fdd35a') {
  const bars = [[-215, -86, 250], [-345, 0, 380], [-120, 86, 160]];
  const line = (a, b, w, col) => `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  return `<g transform="translate(${x} ${y}) rotate(-14) scale(${s})">
    <path d="M-560 -66L-240 -112V-84Z" fill="url(#streak)"/><path d="M-560 88L-150 62V100Z" fill="url(#streak)"/>
    <path d="M-390 -150L40 -166V-150Z" fill="${LIME}" opacity=".85"/><path d="M-330 156L60 140V158Z" fill="${LIME}" opacity=".85"/>
    ${bars.map(([a, b, l]) => line([a, b], [a + l, b], 92, NAVY)).join('')}
    ${bars.map(([a, b, l]) => line([a, b], [a + l, b], 46, c)).join('')}
    ${bars.map(([a, b, l]) => line([a + l * 0.35, b - 4], [a + l * 0.78, b - 4], 17, c2)).join('')}</g>`;
}
const eye = (x, y, r) => `<g transform="translate(${x} ${y}) scale(${r / 100})">
  <circle r="106" fill="${NAVY}"/><circle r="92" fill="#c8c6ea"/><circle cx="4" cy="-9" r="83" fill="#fff"/>
  <circle cx="28" cy="-14" r="47" fill="#101b45"/><circle cx="40" cy="-36" r="15" fill="#fff"/></g>`;
// The pod from the Tapbits logo, pointing right.
const pod = (x, y, r, light, dark, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${r / 170})">
  <path id="p" d="M-20 -165C60 -172 180 -88 184 -40C186 10 100 176 -20 170C-120 165 -172 90 -172 0C-172 -90 -110 -158 -20 -165Z" fill="${NAVY}" stroke="${NAVY}" stroke-width="56" stroke-linejoin="round"/>
  <path d="M-20 -165C60 -172 180 -88 184 -40C186 10 100 176 -20 170C-120 165 -172 90 -172 0C-172 -90 -110 -158 -20 -165Z" fill="${dark}"/>
  <path d="M-14 -160C62 -166 178 -86 180 -40C180 0 90 142 -14 138C-108 134 -160 76 -160 -8C-160 -92 -100 -154 -14 -160Z" fill="${light}"/>
  <path d="M50 -128Q112 -100 152 -58" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" opacity=".75"/>
  <path d="M-106 -72Q-66 -134 14 -126M106 60Q64 132 -26 126" fill="none" stroke="${NAVY}" stroke-width="22" stroke-linecap="round"/></g>
  ${eye(x - 2 * r / 170, y - 2 * r / 170, r * 0.52)}`;

const arc = (r, a, b) => {
  const q = (t) => `${(r * Math.cos(t * Math.PI / 180)).toFixed(1)} ${(r * Math.sin(t * Math.PI / 180)).toFixed(1)}`;
  return `M${q(a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${q(b)}`;
};
const MASCOTS = {
  // A record on a lime platter, with the eye for its label.
  deck: trails(560, 700) + `<g transform="translate(660 670)"><circle r="226" fill="${NAVY}"/><circle r="200" fill="#8fc92e"/><circle cx="3" cy="-8" r="191" fill="${LIME}"/>
    <circle r="166" fill="${NAVY}"/>
    ${[152, 138, 124].map((r) => `<circle r="${r}" fill="none" stroke="#26336f" stroke-width="5"/>`).join('')}
    <g fill="none" stroke-linecap="round" stroke-width="11"><path d="${arc(145, 200, 258)}" stroke="${CYAN}"/><path d="${arc(145, 20, 78)}" stroke="${PINK}"/><path d="${arc(124, 210, 246)}" stroke="${CYAN}"/><path d="${arc(124, 30, 66)}" stroke="${PINK}"/></g>
    <path d="${arc(181, 285, 325)}" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" opacity=".8"/></g>${eye(660, 670, 98)}`,
  // A steering wheel with the eye in the middle, turned a little as if it is going round a corner.
  drive: trails(560, 700) + `<g transform="translate(660 670) rotate(-14)"><circle r="230" fill="${NAVY}"/>
    <circle r="177" fill="#18307c"/>
    <g stroke-linecap="butt">${[[NAVY, 92], ['#8fc92e', 58], [LIME, 44]].map(([c, w]) => `<path d="M-180 8H180M0 0V182" stroke="${c}" stroke-width="${w}"/>`).join('')}</g>
    <circle r="179" fill="none" stroke="${NAVY}" stroke-width="72"/><circle r="181" fill="none" stroke="#8fc92e" stroke-width="48"/><circle cx="2" cy="-5" r="181" fill="none" stroke="${LIME}" stroke-width="36"/>
    <g fill="none" stroke-width="50"><path d="${arc(181, 252, 288)}" stroke="${PINK}"/></g>
    <path d="${arc(188, 300, 335)}" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" opacity=".8"/>
    <circle r="112" fill="${NAVY}"/></g>${eye(660, 670, 100)}`,
  // Four pods, one for each figure in a squad.
  squad: trails(330, 540, 0.5, '#2fb6e6', '#c9f6ff') + trails(290, 760, 0.5, PINK) + trails(470, 950, 0.5, ORANGE, '#fff0a0')
    + pod(470, 505, 98, CYAN, '#2b93d6', -6) + pod(400, 725, 98, '#ff6fa5', '#d02a6c', -6) + pod(590, 905, 98, '#ffb75a', '#ea7a2c', -6)
    + pod(700, 670, 158, LIME, '#8fd04a'),
};

const LOGOS = {
  deckbit: { title: 'Deckbit', mascot: 'deck', words: [['DECK', 975, 250, 0.93, 0.96], ['BIT', 965, 672, 1.12, 0.96]] },
  drivebit: { title: 'Drivebit', mascot: 'drive', words: [['DRIVE', 975, 262, 0.79, 0.96], ['BIT', 965, 672, 1.12, 0.96]] },
  squadbits: { title: 'Squadbits', mascot: 'squad', words: [['SQUAD', 975, 266, 0.76, 0.93], ['BITS', 970, 680, 0.95, 0.93]] },
};

function logo({ title, mascot, words }) {
  const w = words.map((a, i) => word(...a, `${mascot}${i}`));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="1200" height="619" role="img" aria-label="${title}"><title>${title}</title>
<defs>${gradients}
<linearGradient id="letter" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="40" y2="370"><stop offset=".12" stop-color="#dcfd28"/><stop offset=".34" stop-color="#e8dc30"/><stop offset=".52" stop-color="#f6ab3c"/><stop offset=".6" stop-color="#ff7a4c"/><stop offset=".8" stop-color="#fc3b6b"/><stop offset="1" stop-color="#fb2872"/></linearGradient>
<linearGradient id="rim" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="370"><stop stop-color="#e6a15e"/><stop offset="1" stop-color="#f8985c"/></linearGradient>
<linearGradient id="glint" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="400"><stop stop-color="#173a68"/><stop offset=".7" stop-color="#1f5f8c"/><stop offset="1" stop-color="#36a9cd"/></linearGradient>
<linearGradient id="streak"><stop stop-color="#e8307c"/><stop offset="1" stop-color="#fbb04c"/></linearGradient>
<radialGradient id="pod" gradientUnits="userSpaceOnUse" cx="1350" cy="560" r="800"><stop stop-color="#1b3a94"/><stop offset="1" stop-color="#13297a"/></radialGradient></defs>
${badge}${smoke}${swooshes}${w.map((x) => x.back).join('')}${MASCOTS[mascot]}${w.map((x) => x.front).join('')}</svg>`.replace(/ id="p"/g, '').replace(/\n\s+/g, '\n');
}

const browser = await chromium.launch({ channel: 'chrome' });
const out = mkdtempSync(join(tmpdir(), 'tapbits-'));
await Promise.all(Object.entries(LOGOS).map(async ([name, l]) => {
  const svg = logo(l);
  writeFileSync(`assets/${name}-logo.svg`, svg);
  const page = await browser.newPage({ viewport: { width: 1200, height: 619 }, deviceScaleFactor: 2 });
  await page.setContent(`<style>body{margin:0;overflow:hidden}svg{display:block}</style>${svg}`);
  await page.screenshot({ path: `assets/${name}-logo.png`, omitBackground: true });
  const small = join(out, `${name}.png`);
  await page.setViewportSize({ width: 1200, height: 619 });
  await page.screenshot({ path: small, omitBackground: true, scale: 'css' });
  execFileSync('python3', ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],quality=90,method=6)', small, `site/img/${name}-logo.webp`]);
}));
await browser.close();
