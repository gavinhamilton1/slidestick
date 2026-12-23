// Draws the artwork for Puck Duel, as SVGs in assets/duel. The game loads those files directly.
// Run it after changing anything here: node scripts/duel-art.mjs
//
// Sizes are in mm on the glass, apart from the logo, the badges and the cover. Everything points up,
// and (0, 0) is the middle of the piece or the puck. The game turns it all.
import { mkdirSync, writeFileSync } from 'node:fs';

const TO = 'assets/duel/';
// These have to match src/config.ts, because players judge their bounces by them.
const RING = 27, HALF = 40, PUCK = 4;
const INNER = 20.5; // leaves room for the real piece, which is 18 mm from its middle to its sides
const BODY = { r: 18, length: 41.5, nose: 5.5, trigger: 17.2 };

const TEAMS = {
  blue: { main: '#5fd4ff', light: '#c9f5ff', mid: '#2b9fe0', deep: '#124f80', dark: '#0b2c4a', other: '#ffa64d' },
  orange: { main: '#ffa64d', light: '#ffe6b0', mid: '#f07f22', deep: '#86410f', dark: '#46210a', other: '#5fd4ff' },
};
const OPEN = '#b6ff6b', ICE = '#dcecff';

/** One of the three curved arms on a puck. */
const SWIRL = 'M0 0C-1.3-.15-2-1.05-1.55-1.95A2.5 2.5 0 0 1 .95-2.3C1.15-1.75.75-1.5.3-1.45C-.35-1.35-.45-.7 0 0Z';

const n = (v) => String(+v.toFixed(2));
const P = (x, y) => `${n(x)} ${n(y)}`;
/** A point at a distance and an angle in degrees, clockwise from straight up. */
const at = (r, deg) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)];
const pt = (r, deg) => P(...at(r, deg));
const arc = (r, a, b) => `M${pt(r, a)}A${n(r)} ${n(r)} 0 ${b - a > 180 ? 1 : 0} 1 ${pt(r, b)}`;
/** Part of a ring, between two distances and two angles. */
const band = (r0, r1, a, b) => `${arc(r1, a, b)}L${pt(r0, b)}A${n(r0)} ${n(r0)} 0 ${b - a > 180 ? 1 : 0} 0 ${pt(r0, a)}Z`;
const stops = (list) => list.map(([o, c, a = 1]) => `<stop offset="${n(o)}" stop-color="${c}"${a === 1 ? '' : ` stop-opacity="${n(a)}"`}/>`).join('');
const radial = (id, r, list, x = 0, y = 0) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${n(x)}" cy="${n(y)}" r="${n(r)}">${stops(list)}</radialGradient>`;
const linear = (id, [x1, y1, x2, y2], list) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}">${stops(list)}</linearGradient>`;
const path = (d, attrs) => `<path d="${d}" ${attrs}/>`;
/** A light tube: soft wide strokes with a bright one on top. */
const neon = (d, colour, core, w, reach = 4) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${
  [[reach, 0.1], [reach * 0.6, 0.2], [1.6, 0.6]].map(([k, a]) => path(d, `stroke="${colour}" stroke-width="${n(w * k)}" opacity="${a}"`)).join('')
}${path(d, `stroke="${core}" stroke-width="${n(w)}"`)}</g>`;
/** The same random numbers every time, so running this again changes nothing. */
function random(seed) {
  let s = seed;
  return (a = 0, b = 1) => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return a + (b - a) * (((t ^ (t >>> 14)) >>> 0) / 4294967296);
  };
}

let total = 0;
mkdirSync(TO, { recursive: true });
function save(name, title, [x, y, w, h], defs, body) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}"><title>${title}</title><defs>${defs}</defs>${body}</svg>\n`;
  total += svg.length;
  writeFileSync(`${TO}${name}.svg`, svg);
}
const square = (half) => [-half, -half, 2 * half, 2 * half];

// ---- the rings ----

const STEEL = [[0, '#6f7f98'], [0.3, '#e3eaf4'], [0.55, '#a5b3c8'], [1, '#56647c']];
/** The clamp on each side of the goal. It stops exactly at the opening. */
const clamps = (fill, edge, light) => [1, -1].map((s) => `<g transform="rotate(${s * HALF}) scale(${s} 1)">`
  + `<rect x="0" y="-26.8" width="3" height="6.9" rx=".5" fill="${fill}" stroke="${edge}" stroke-width=".3"/>`
  + `<path d="M.5-25.9H2.5M.5-20.8H2.5" stroke="${edge}" stroke-width=".25" opacity=".6"/>`
  + `<circle cx="1.5" cy="-23.4" r="1.35" fill="${light}" opacity=".45"/><circle cx="1.5" cy="-23.4" r=".85" fill="#fff"/></g>`).join('');

for (const [name, c] of Object.entries(TEAMS)) {
  const a = HALF, b = 360 - HALF, tube = (INNER + RING) / 2;
  const defs = radial('g', 32, [[INNER / 32 - 0.12, c.main, 0], [INNER / 32, c.main, 0.4], [RING / 32, c.main, 0.45], [0.96, c.main, 0]])
    + radial('b', RING, [[INNER / RING, c.dark], [0.82, c.deep], [0.885, c.mid], [0.95, c.deep], [1, c.dark]])
    + linear('s', [0, 0, 3, 0], STEEL);
  let body = path(band(INNER - 3.8, 32, a, b), 'fill="url(#g)"') + path(band(INNER, RING, a, b), 'fill="url(#b)"');
  // Orange is ridged and Blue is smooth, for anybody who can't tell the colours apart.
  if (name === 'orange') {
    let d = '';
    for (let k = a + 9; k < b - 8; k += 5) d += `M${pt(21.3, k)}L${pt(22.5, k)}M${pt(25, k)}L${pt(26.2, k)}`;
    body += path(d, `stroke="${c.dark}" stroke-width=".7"`);
  }
  body += path(arc(RING - 0.25, a, b) + arc(INNER + 0.25, a, b), `fill="none" stroke="${c.main}" stroke-width=".5"`);
  body += neon([[a + 11, 141], [149, 211], [219, b - 11]].map(([p, q]) => arc(tube, p, q)).join(''), c.main, c.light, 1.5, 3);
  save(`ring-${name}`, `${name} ring`, square(32), defs, body + clamps('url(#s)', '#26334a', c.main));
}

{
  const rand = random(7), a = HALF, b = 360 - HALF;
  const outer = [], inner = [], facets = [], cracks = [];
  // Spikes point inwards and the outside stops at the wall, so that bounces still look right.
  for (let k = a; k <= b + 0.01; k += 7) {
    const tip = outer.length % 2 === 0;
    outer.push(pt(tip ? RING : RING - rand(0.5, 1.2), k));
    inner.push(pt(tip ? INNER + rand(0.2, 0.7) : INNER - rand(0.2, 1.7), k));
  }
  for (let k = a + 6; k < b - 6; k += 9) {
    const j = k + rand(-2, 2);
    facets.push(`M${pt(rand(25.4, 26.4), j)}L${pt(rand(22.5, 24), j + rand(2, 5))}L${pt(rand(21, 22), j + rand(-1, 2))}Z`);
    cracks.push(`M${pt(26, j + 4)}L${pt(24.6, j + rand(2, 5))}L${pt(23.2, j + rand(3, 6))}L${pt(21.4, j + rand(2, 7))}`);
  }
  let frost = '';
  for (let i = 0; i < 60; i++) { const [x, y] = at(rand(17.5, 19.6), rand(a + 5, b - 5)); frost += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(rand(0.08, 0.24))}"/>`; }
  save('ring-frozen', 'frozen ring', square(32),
    radial('g', 32, [[0.5, ICE, 0], [INNER / 32, ICE, 0.35], [RING / 32, ICE, 0.4], [1, ICE, 0]])
      + radial('b', RING, [[0.7, '#eaf6ff'], [0.8, '#8fbfe0'], [0.885, '#c8e6f8'], [0.95, '#7fb2d8'], [1, '#e6f4ff']])
      + linear('s', [0, 0, 3, 0], [[0, '#9db9d2'], [0.35, '#fff'], [1, '#86a6c4']]),
    path(band(INNER - 4, 32, a, b), 'fill="url(#g)"')
      + path(`M${outer.join('L')}L${inner.reverse().join('L')}Z`, `fill="url(#b)" stroke="#f4fbff" stroke-width=".35" stroke-linejoin="round"`)
      + path(arc(23.75, a + 10, b - 10), 'fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".55"')
      + path(facets.join(''), 'fill="#fff" opacity=".45"') + path(cracks.join(''), 'fill="none" stroke="#5f97c2" stroke-width=".22" opacity=".8"')
      + `<g fill="#fff" opacity=".7">${frost}</g>` + clamps('url(#s)', '#6f93b3', ICE));
}

// ---- the opening ----

save('goal-glow', 'open goal', [-28, -42, 56, 30],
  radial('w', 41, [[0.46, OPEN, 0], [0.5, OPEN, 0.95], [0.66, OPEN, 0.55], [1, OPEN, 0]]) + radial('e', 41, [[0.46, '#eaffd0', 0], [0.5, '#eaffd0'], [1, OPEN, 0]]),
  path(band(18.8, 41, -HALF, HALF), 'fill="url(#w)"')
    + path(`M${pt(19.5, -HALF + 0.8)}L${pt(41, -HALF + 0.4)}M${pt(19.5, HALF - 0.8)}L${pt(41, HALF - 0.4)}`, 'stroke="url(#e)" stroke-width=".7"')
    + path(arc(20.4, -HALF + 1, HALF - 1), 'fill="none" stroke="#eaffd0" stroke-width=".5" opacity=".8"'));

{
  const chevron = (y) => `M-4 ${n(y)}L0 ${n(y - 3)}L4 ${n(y)}V${n(y + 2)}L0 ${n(y - 1)}L-4 ${n(y + 2)}Z`;
  const d = chevron(2) + chevron(-1.6);
  save('turn-arrow', 'turn this way', square(6.5), linear('a', [0, -5, 0, 4], [[0, '#d9ffab'], [1, '#86e03a']]),
    path(d, `fill="${OPEN}" stroke="${OPEN}" stroke-width="2" stroke-linejoin="round" opacity=".18"`)
      + path(d, 'fill="url(#a)" stroke="#e6ffc8" stroke-width=".25" stroke-linejoin="round"'));
}

// ---- the piece and the pucks ----

/** A round body with a narrow, rounded nose, grown or shrunk by `by`. */
function teardrop(by) {
  const r = BODY.r + by, nr = BODY.nose + by, y = BODY.length - BODY.r - BODY.nose;
  const lean = (Math.acos((r - nr) / y) * 180) / Math.PI;
  const [ax, ay] = at(nr, lean);
  return `M${pt(r, lean)}A${n(r)} ${n(r)} 0 1 1 ${pt(r, -lean)}L${P(-ax, ay - y)}A${n(nr)} ${n(nr)} 0 0 1 ${P(ax, ay - y)}Z`;
}
const dome = (x, y, r, c, id) => `<circle cx="${x}" cy="${y}" r="${n(r + 0.8)}" fill="#0a1220"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})" stroke="${c.dark}" stroke-width=".3"/>`
  + `<ellipse cx="${x}" cy="${n(y - r * 0.45)}" rx="${n(r * 0.55)}" ry="${n(r * 0.28)}" fill="#fff" opacity=".35"/>`;
for (const [name, c] of Object.entries(TEAMS)) {
  const shade = [[0, c.light], [0.35, c.main], [1, c.mid]];
  save(`piece-${name}`, `${name} Slidestick`, [-20, -26, 40, 46],
    linear('r', [0, -23.5, 0, 18], [[0, c.light], [0.3, c.main], [1, c.mid]]) + linear('b', [0, -21, 0, 16], [[0, '#3a4763'], [1, '#1b2437']])
      + radial('d', 7, shade, 0, -2) + radial('t', 3.6, shade, 0, -BODY.trigger - 1),
    path(teardrop(0), `fill="${c.dark}"`) + path(teardrop(-0.3), 'fill="url(#r)"') + path(teardrop(-2.2), `fill="url(#b)" stroke="${c.dark}" stroke-width=".5"`)
      + dome(0, 0, 6.6, c, 'd') + dome(0, -BODY.trigger, 2.1, c, 't'));

  // Three commas, so that it can be seen to spin.
  const blade = SWIRL;
  save(`puck-${name}`, `${name} puck`, square(5.2),
    radial('g', 5.2, [[PUCK / 5.2, c.main, 0.5], [1, c.main, 0]]) + linear('r', [0, -PUCK, 0, PUCK], [[0, c.light], [0.35, c.main], [1, c.mid]])
      + radial('d', 3, [[0, '#34415a'], [1, '#172033']]),
    `<circle r="5.2" fill="url(#g)"/><circle r="${PUCK}" fill="url(#r)"/><circle r="3.35" fill="none" stroke="${c.light}" stroke-width=".2" opacity=".7"/>`
      + `<circle r="3" fill="url(#d)" stroke="${c.dark}" stroke-width=".35"/><g fill="${c.main}">${[0, 120, 240].map((d) => path(blade, `transform="rotate(${d})"`)).join('')}</g>`);

  const streak = (x, w, len, id) => path(`M${P(x - w, 0)}Q${P(x * 0.8 - w * 0.6, len * 0.5)} ${P(x * 0.35, len)}Q${P(x * 0.8 + w * 0.6, len * 0.5)} ${P(x + w, 0)}Z`, `fill="url(#${id})"`);
  save(`trail-${name}`, `${name} puck trail`, [-5, 0, 10, 24],
    linear('t', [0, 0, 0, 24], [[0, c.main, 0.6], [0.5, c.mid, 0.3], [1, c.mid, 0]]) + linear('u', [0, 0, 0, 24], [[0, c.light, 0.9], [1, c.main, 0]]),
    streak(0, 3.8, 24, 't') + streak(-2.5, 0.5, 17, 'u') + streak(0.4, 0.7, 21, 'u') + streak(2.7, 0.4, 14, 'u'));
}

// ---- bursts, with their frames in a row ----

/** A splinter of light, thickest a third of the way along. */
function splinter(r0, r1, deg, w) {
  const m = r0 + (r1 - r0) * 0.35, turn = (w / m) * 57.3;
  return `M${pt(r0, deg)}L${pt(m, deg - turn)}L${pt(r1, deg)}L${pt(m, deg + turn)}Z`;
}
const frames = (count, size, draw) => Array.from({ length: count }, (_, f) => `<g transform="translate(${n(size * (f + 0.5))} ${n(size / 2)})">${draw(f, f / (count - 1))}</g>`).join('');

for (const [name, c] of Object.entries(TEAMS)) {
  const rand = random(name === 'blue' ? 11 : 23), other = TEAMS[name === 'blue' ? 'orange' : 'blue'];
  const rays = Array.from({ length: 16 }, (_, i) => ({ a: i * 22.5 + (i % 2 ? rand(-5, 5) : 0), long: i % 4 === 0 ? 1 : i % 2 === 0 ? 0.85 : rand(0.45, 0.65), c: i % 4 === 2 ? other : c }));
  const bits = Array.from({ length: 34 }, () => ({ a: rand(0, 360), v: rand(0.45, 1), w: rand(0.25, 0.6), c: rand() < 0.35 ? other : c, spin: rand(0, 180), paper: rand() < 0.4 }));
  save(`goal-${name}`, `${name} scores, 8 frames`, [0, 0, 640, 80],
    radial('f', 1, [[0, '#fff'], [0.3, '#fff', 0.95], [0.5, c.main, 0.6], [1, c.main, 0]]),
    frames(8, 80, (f, t) => {
      const go = 1 - (1 - t) ** 2.2, fade = Math.min(1, (1 - t) * 1.5 + 0.06);
      const size = [12, 24, 27, 24, 19, 13, 8, 0][f];
      let s = `<circle r="${n(8 + 30 * go)}" fill="none" stroke="${c.main}" stroke-width="${n(3.2 * (1 - t) + 0.3)}" opacity="${n(0.75 * fade)}"/>`;
      if (size) s += `<circle r="1" transform="scale(${size})" fill="url(#f)" opacity="${n(fade)}"/>`;
      s += rays.map((r) => {
        const r1 = Math.min(39, 14 + 30 * go) * r.long, r0 = Math.max(0.5, r1 * (t * 1.25 - 0.3));
        return r0 >= r1 - 1 ? '' : path(splinter(r0, r1, r.a, 2.1 * (1 - t * 0.75)), `fill="${r.c.main}" opacity="${n(0.45 * fade)}"`)
          + path(splinter(r0, r1 * 0.92, r.a, 0.9 * (1 - t * 0.7)), `fill="${r.c.light}" opacity="${n(fade)}"`);
      }).join('');
      return s + bits.map((b) => {
        const d = 5 + 33 * go * b.v, [x, y] = at(d, b.a);
        return b.paper ? `<rect x="-.9" y="-.5" width="1.8" height="1" transform="translate(${P(x, y)}) rotate(${n(b.spin + t * 300)})" fill="${b.c.main}" opacity="${n(fade)}"/>`
          : path(splinter(d, d + 4.5 * (1 - t) + 0.8, b.a, b.w), `fill="${b.c.light}" opacity="${n(fade)}"`);
      }).join('');
    }));
}

{
  const rand = random(5);
  const star = Array.from({ length: 9 }, (_, i) => [i * 40 + rand(-7, 7), rand(0.6, 1)]);
  const bits = Array.from({ length: 11 }, (_, i) => [i * 33 + rand(-9, 9), rand(0.6, 1), rand(0.2, 0.42)]);
  save('hit', 'a puck hits a ring, 5 frames', [0, 0, 75, 15], radial('f', 4.5, [[0, '#fff'], [0.4, '#fff', 0.8], [1, '#fff', 0]]),
    `<g fill="#fff">${frames(5, 15, (f, t) => (f < 3 ? `<circle r="4.5" fill="url(#f)" opacity="${[1, 0.9, 0.4][f]}"/>` + `<circle r="${[1.6, 1.4, 0.6][f]}"/>` + path(star.map(([a, l]) => splinter(0.2, [4.5, 6, 4.5][f] * l, a, [0.9, 0.8, 0.35][f])).join(''), '') : '')
      + path(bits.map(([a, l, w]) => splinter((1.8 + 4.2 * t) * l, Math.min(7.3, (3.6 + 4.4 * t) * l), a, w * (1 - t * 0.6))).join(''), `opacity="${n(1 - t * 0.7)}"`))}</g>`);
}

{
  const rand = random(3);
  const shards = Array.from({ length: 24 }, (_, i) => [i * 15 + rand(-4, 4), i % 3 === 0 ? 1 : rand(0.55, 0.85), rand(1, 2)]);
  const dust = Array.from({ length: 40 }, () => [rand(0, 360), rand(0.5, 1), rand(0.2, 0.55)]);
  let arm = 'M0 0V-31';
  for (const [y, l] of [[9, 6], [16, 8], [23, 5.5]]) arm += `M${P(-l * 0.8, -y - l * 0.6)}L0 ${-y}L${P(l * 0.8, -y - l * 0.6)}`;
  const flake = [0, 45, 90, 135, 180, 225, 270, 315].map((d) => path(arm, `transform="rotate(${d})"`)).join('');
  save('freeze', 'a player freezes, 6 frames', [0, 0, 420, 70], radial('f', 1, [[0, '#cfe8ff', 0.45], [0.4, '#8fc4ee', 0.2], [1, ICE, 0]]),
    frames(6, 70, (f, t) => {
      let s = '';
      if (f < 4) {
        s += `<circle r="1" transform="scale(${[14, 26, 30, 24][f]})" fill="url(#f)" opacity="${[1, 0.9, 0.6, 0.25][f]}"/>`;
        s += `<g fill="none" stroke-linecap="round" stroke-linejoin="round" transform="scale(${[0.45, 0.85, 1, 1.05][f]})" opacity="${[1, 1, 0.9, 0.35][f]}"><g stroke="#7fc4ee" stroke-width="2.6" opacity=".45">${flake}</g><g stroke="#f2faff" stroke-width="1">${flake}</g></g>`;
      }
      if (f > 1) {
        const go = (f - 1) / 4, fade = [0.9, 1, 0.75, 0.4][f - 2];
        const ice = shards.map(([a, l, w]) => splinter(12 + 14 * go, Math.min(34.5, (12 + 14 * go) + 11 * l), a, w * (1.1 - go * 0.5))).join('');
        s += path(ice, `fill="${ICE}" stroke="#7fc4ee" stroke-width=".35" stroke-linejoin="round" opacity="${fade}"`);
      }
      return s + `<g fill="#fff" opacity="${n(1 - t * 0.7)}">${dust.map(([a, v, r]) => { const [x, y] = at((6 + 28 * (1 - (1 - t) ** 2)) * v, a); return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`; }).join('')}</g>`;
    }));
}

// ---- the table ----

{
  const W = 158, H = 227;
  save('table-floor', 'arena floor', [0, 0, W, H],
    linear('f', [0, 0, 0, H], [[0, '#17181d'], [0.25, '#0e1622'], [0.5, '#0a131f'], [0.75, '#0b1a2a'], [1, '#0d2233']])
      + linear('o', [0, 0, 0, H * 0.4], [[0, TEAMS.orange.main, 0.13], [1, TEAMS.orange.main, 0]]) + linear('u', [0, H, 0, H * 0.6], [[0, TEAMS.blue.main, 0.13], [1, TEAMS.blue.main, 0]])
      + linear('s', [38, 85, 120, 142], [[0, '#a9c4ea', 0.07], [0.5, '#a9c4ea', 0.03], [1, '#a9c4ea', 0.07]]),
    `<path fill="url(#f)" d="M0 0H${W}V${H}H0Z"/><path fill="url(#o)" d="M0 0H${W}V${H}H0Z"/><path fill="url(#u)" d="M0 0H${W}V${H}H0Z"/>`
      // The same when it is turned round, like everything else here.
      + `<path fill="url(#s)" d="M104 0H146L54 ${H}H12Z"/>`);

  // The game stretches the plain parts of this to fit the screen: see SLICES in src/duel/art.ts.
  const cx = W / 2, cy = H / 2, wall = 2, line = 4.4, gap = 13, mouth = 20;
  const end = (c) => {
    const lights = `M${wall} ${cy - gap}V11Q${wall} ${wall} 11 ${wall}H${cx - mouth - 3.6}M${W - wall} ${cy - gap}V11Q${W - wall} ${wall} ${W - 11} ${wall}H${cx + mouth + 3.6}`;
    const floor = `M${line} ${cy - gap}V13Q${line} ${line} 13 ${line}H${W - 13}Q${W - line} ${line} ${W - line} 13V${cy - gap}`;
    let mesh = '';
    for (let x = cx - mouth; x < cx + mouth; x += 2) mesh += `M${n(x)} 0L${n(x + 2)} 2M${n(x + 2)} 0L${n(x)} 2`;
    return path(`M0 0H18L16.5 ${wall}H11Q${wall} ${wall} ${wall} 11V16.5L0 18ZM${W} 0H${W - 18}L${W - 16.5} ${wall}H${W - 11}Q${W - wall} ${wall} ${W - wall} 11V16.5L${W} 18Z`, 'fill="#46536f" stroke="#1a2336" stroke-width=".3"')
      + `<g opacity=".6">${neon(floor, c.main, c.main, 0.4, 7)}</g>` + `<g opacity=".4">${neon(`M${cx - mouth} ${line}A${mouth} ${mouth} 0 0 0 ${cx + mouth} ${line}`, c.main, c.main, 0.4, 5)}</g>`
      + neon(lights, c.main, c.light, 0.6, 6)
      + `<rect x="${cx - mouth}" width="${2 * mouth}" height="2" fill="${c.dark}"/>` + path(mesh, `stroke="${c.main}" stroke-width=".25" opacity=".8"`)
      + [cx - mouth - 3, cx + mouth].map((x) => `<rect x="${x}" y="-.5" width="3" height="3.3" rx=".5" fill="url(#m)" stroke="#1a2336" stroke-width=".3"/>`).join('');
  };
  const box = (c) => `<rect x="-1" y="${cy - 11}" width="4.2" height="22" rx=".8" fill="url(#k)" stroke="#1a2336" stroke-width=".3"/><rect x=".5" y="${cy - 8}" width="1.9" height="16" rx=".5" fill="#0c1424"/>${neon(`M1.45 ${cy - 6.3}V${cy + 6.3}`, c.main, c.light, 0.6, 3)}`;
  save('table-frame', 'arena walls and lines', [0, 0, W, H],
    linear('m', [0, -0.5, 0, 2.8], [[0, '#56647c'], [0.4, '#dbe3ef'], [1, '#6f7f98']]) + linear('k', [0, 0, 3.2, 0], [[0, '#4b5872'], [0.7, '#94a3bb'], [1, '#56647c']]),
    path(`M0 0H${W}V${H}H0ZM${wall} ${wall}V${H - wall}H${W - wall}V${wall}Z`, 'fill="#303c57"')
      + `<g fill="none" stroke="#8fa3c4" stroke-width=".55" opacity=".5"><path d="M${line} ${cy}H${W - line}"/><circle cx="${cx}" cy="${cy}" r="18"/></g><circle cx="${cx}" cy="${cy}" r="1.6" fill="#8fa3c4" opacity=".6"/>`
      + end(TEAMS.orange) + `<g transform="rotate(180 ${cx} ${cy})">${end(TEAMS.blue)}</g>`
      + box(TEAMS.blue) + `<g transform="rotate(180 ${cx} ${cy})">${box(TEAMS.orange)}</g>`);
}

// ---- the winner's badge ----

for (const [name, c] of Object.entries(TEAMS)) {
  const wing = [[30, 24, 5, 14, 33], [30, 39, 11, 31, 47], [33, 54, 18, 48, 60]]
    .map(([x, y, tx, ty, by]) => `M${x + 6} ${y}L${tx} ${ty}Q${tx + 1} ${by - 4} ${tx + 9} ${by}L${x + 8} ${y + 14}Z`).join('');
  const shield = (k) => `M75 ${12 + k}Q92 ${22 + k * 0.7} ${112 - k} ${22 + k * 0.8}V56Q${112 - k} ${86 - k * 0.6} 75 ${106 - k}Q${38 + k} ${86 - k * 0.6} ${38 + k} 56V${22 + k * 0.8}Q58 ${22 + k * 0.7} 75 ${12 + k}Z`;
  const wings = path(wing, `fill="url(#w)" stroke="${c.dark}" stroke-width="2.5" stroke-linejoin="round"`);
  save(`badge-${name}`, `${name} wins`, [0, 6, 150, 114],
    linear('w', [0, 10, 0, 70], [[0, c.light], [0.5, c.main], [1, c.mid]]) + linear('r', [0, 10, 0, 106], [[0, c.light], [0.5, c.main], [1, c.mid]])
      + linear('s', [38, 0, 112, 0], [[0, c.main], [0.5, c.main], [0.5, c.mid], [1, c.mid]]),
    `${wings}<g transform="translate(150) scale(-1 1)">${wings}</g>`
      + path('M46 90L75 104L104 90L108 102L88 108L75 116L62 108L42 102Z', `fill="url(#r)" stroke="${c.dark}" stroke-width="2.5" stroke-linejoin="round"`)
      + path(shield(0), `fill="url(#r)" stroke="${c.dark}" stroke-width="3" stroke-linejoin="round"`) + path(shield(7), `fill="${c.deep}"`) + path(shield(9.5), 'fill="url(#s)"')
      + path('M54 34Q66 32 75 26V40Q64 46 54 47Z', 'fill="#fff" opacity=".3"'));
}

// ---- the logo ----

{
  // Each letter is a line, drawn thick. They are 100 high, and the numbers are their widths.
  const T = 27, a = T / 2, b = 100 - a;
  const letters = {
    P: [76, `M${a} ${b}V${a}H42A20.5 20.5 0 0 1 42 54.5H${a}`],
    U: [80, `M${a} ${a}V60A26.5 26.5 0 0 0 66.5 60V${a}`],
    C: [80, `M66 29A30 36.5 0 1 0 66 71`],
    K: [84, `M${a} ${a}V${b}M66 ${a}L30 54M38 46L68 ${b}`],
    D: [82, `M${a} ${a}H36A32 36.5 0 0 1 36 ${b}H${a}Z`],
    E: [68, `M54 ${a}H${a}V${b}H54M${a} 50H48`],
    L: [66, `M${a} ${a}V${b}H52`],
  };
  const word = (text, x0) => {
    let x = x0, out = '';
    for (const l of text) { out += `<path transform="translate(${x} 0)" d="${letters[l][1]}"/>`; x += letters[l][0] + 9; }
    return [out, x - 9];
  };
  const [puck, end] = word('PUCK', 0), [duel, width] = word('DUEL', end + 42);
  let defs = `<filter id="blur" filterUnits="userSpaceOnUse" x="-70" y="-70" width="${width + 140}" height="250"><feGaussianBlur stdDeviation="8"/></filter>`, body = '';
  for (const [id, word, c] of [['p', puck, TEAMS.blue], ['d', duel, TEAMS.orange]]) {
    // Letters move sideways, but their shading only runs downwards, so one gradient does them all.
    defs += linear(id, [0, 0, 0, 100], [[0, c.light], [0.12, c.main], [0.52, c.main], [0.52, c.mid], [1, c.main]]);
    const layer = (w, colour, extra = '', join = 'round') => `<g fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="${join === 'round' ? 'round' : 'square'}" stroke-linejoin="${join}" ${extra}>${word}</g>`;
    body += layer(T + 30, c.main, 'opacity=".5" filter="url(#blur)" transform="translate(0 4)"') + layer(T + 28, c.main, 'transform="translate(0 5)"') + layer(T + 23, c.dark, 'transform="translate(0 5)"')
      + layer(T + 9, c.deep, 'transform="translate(0 7)"') + layer(T + 9, c.dark, 'transform="translate(0 2)"')
      + layer(T, c.light, '', 'miter') + layer(T - 5, `url(#${id})`, '', 'miter');
  }
  save('logo', 'Puck Duel', [-52, -48, width + 104, 204], defs, body);
}

// ---- the cover, which is the only thing here in perspective ----

{
  const rand = random(42), B = TEAMS.blue, O = TEAMS.orange;
  const ellipse = (x, y, rx, ry) => `M${n(x - rx)} ${n(y)}A${n(rx)} ${n(ry)} 0 1 1 ${n(x + rx)} ${n(y)}A${n(rx)} ${n(ry)} 0 1 1 ${n(x - rx)} ${n(y)}Z`;
  let crowd = '';
  for (const [y0, y1, rows] of [[64, 104, 3], [150, 268, 7]]) for (let r = 0; r < rows; r++) {
    const y = y0 + ((y1 - y0) * r) / (rows - 1), size = 6 + (y / 268) * 5;
    for (let x = rand(0, 12); x < 1200; x += size * rand(1.9, 2.5)) {
      if (Math.abs(((x + y * 0.5) % 300) - 150) < 14) continue; // the stairs
      const fill = ['#2b3a63', '#3a3560', '#24506b', '#5b3a4a', '#6b4a35', '#2f6a6a'][Math.floor(rand(0, 6))];
      crowd += `<path fill="${fill}" d="M${n(x - size)} ${n(y + size * 2)}q0-${n(size * 1.3)} ${n(size)}-${n(size * 1.3)}t${n(size)} ${n(size * 1.3)}z"/><circle fill="${fill}" cx="${n(x)}" cy="${n(y)}" r="${n(size * 0.55)}"/>`;
    }
  }
  const lamps = [130, 410, 850, 1120].map((x) => `<path fill="url(#beam)" d="M${x - 40} 10H${x + 40}L${x + (x < 600 ? 190 : -190) + 90} 330H${x + (x < 600 ? 190 : -190) - 90}Z"/>${[-32, 0, 32].map((d) => `<ellipse cx="${x + d}" cy="12" rx="11" ry="8" fill="#d9f6ff"/>`).join('')}`).join('');
  const signs = [[0, 105, B], [205, 130, O], [390, 100, B], [545, 72, B], [660, 80, O], [1010, 60, B], [1130, 70, O]].map(([x, w, c]) => `<rect x="${x}" y="116" width="${w}" height="13" fill="${c.main}" opacity=".85"/>`).join('');
  // A ring lying flat: its side, its top, and the light tube round the middle.
  const ring = (c, rx, ry, deep) => {
    const mid = ellipse(0, 0, rx * 0.86, ry * 0.86);
    const panel = (from, to) => { let d = ''; for (let k = from; k <= to; k += 4) d += `${d ? 'L' : 'M'}${P(rx * 0.995 * Math.cos((k * Math.PI) / 180), ry * 0.995 * Math.sin((k * Math.PI) / 180) + deep * 0.55)}`; return d; };
    const clip = ([kx, ky, turn]) => `<g transform="translate(${n(rx * 0.86 * kx)} ${n(ry * 0.86 * ky)}) rotate(${turn})"><path d="M-24-26L24-26L27 20V${deep + 24}L-21 ${deep + 24}L-24 18Z" fill="url(#clip)" stroke="#1b263c" stroke-width="3" stroke-linejoin="round"/><path d="M-24-26L24-26L27 18L-24 18Z" fill="#dfe7f2" opacity=".55"/></g>`;
    return path(`M${-rx} 0V${deep}A${rx} ${ry} 0 0 0 ${rx} ${deep}V0A${rx} ${ry} 0 0 1 ${-rx} 0Z`, 'fill="#2a3650" stroke="#141c2e" stroke-width="3"')
      + neon([[20, 48], [66, 104], [122, 160]].map(([p, q]) => panel(p, q)).join(''), c.main, c.light, 7, 3)
      + `<path fill-rule="evenodd" d="${ellipse(0, 0, rx, ry)}${ellipse(0, 0, rx * 0.72, ry * 0.7)}" fill="${c.deep}" stroke="${c.main}" stroke-width="3"/>`
      + path(`M${n(-rx * 0.72)} 0A${n(rx * 0.72)} ${n(ry * 0.7)} 0 0 1 ${n(rx * 0.72)} 0V${n(deep * 0.6)}A${n(rx * 0.72)} ${n(ry * 0.7)} 0 0 0 ${n(-rx * 0.72)} ${n(deep * 0.6)}Z`, 'fill="#1c2740"')
      + neon(mid, c.main, c.light, 13, 4) + [[-0.72, -0.7, -8], [0.76, 0.64, -8]].map(clip).join('');
  };
  const spark = (x, y, size, c, o) => {
    let d = '', e = '';
    for (let i = 0; i < 14; i++) d += splinter(1, size * rand(0.35, 1), i * 25.7 + rand(-8, 8), size * 0.035);
    for (let i = 0; i < 16; i++) { const r = size * rand(0.7, 1.2); e += splinter(r, r + size * rand(0.12, 0.3), rand(0, 360), size * 0.018); }
    return `<g transform="translate(${x} ${y})"><circle r="1" transform="scale(${size * 0.9})" fill="url(#${o})"/>${path(d, `fill="${c.light}"`)}${path(e, `fill="${c.main}"`)}<circle r="${size * 0.13}" fill="#fff"/></g>`;
  };
  const flare = (id, c) => radial(id, 1, [[0, '#fff'], [0.18, c.light, 0.9], [0.45, c.main, 0.35], [1, c.main, 0]]);
  const swirl = [0, 120, 240].map((d) => `<path d="${SWIRL}" transform="rotate(${d})"/>`).join('');
  // Where the top edges of the walls and the floor meet, from the near left corner round to the near right.
  const wallTop = 'M-20 372L260 316L560 246L1080 268L1200 312', floorEdge = 'M-20 452L370 338L560 288L1060 318L1160 356L1168 372L872 850';
  save('cover', 'Puck Duel', [0, 0, 1200, 834],
    '<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>'
      + linear('sky', [0, 0, 0, 330], [[0, '#0c1226'], [1, '#1e2444']]) + linear('beam', [0, 0, 0, 330], [[0, '#8fdcff', 0.45], [1, '#8fdcff', 0]])
      + linear('ice', [200, 250, 900, 850], [[0, '#22344c'], [0.5, '#132136'], [1, '#0d1829']]) + linear('clip', [-24, 0, 27, 0], [[0, '#6c7b94'], [0.4, '#c5cfde'], [1, '#77869f']])
      + linear('go', [505, 520, 872, 262], [[0, '#fff'], [0.3, O.main, 0.8], [0.6, O.main, 0.55], [1, O.light]]) + linear('lit', [900, 0, 1130, 0], [[0, O.main, 0], [0.5, O.main, 0.4], [1, O.main, 0]])
      + flare('fb', B) + flare('fo', O),
    `<path fill="url(#sky)" d="M0 0H1200V400H0Z"/>${crowd}<path fill="#10172c" d="M0 106H1200V139H0Z"/>${signs}${lamps}`
      + '<path fill="#1f2745" d="M0 300Q300 268 560 222Q900 206 1200 262V400H0Z"/><path fill="none" stroke="#3a4570" stroke-width="4" d="M0 300Q300 268 560 222Q900 206 1200 262"/>'
      // floor, and what is painted on it
      + `<path fill="url(#ice)" d="M-20 452L370 338L560 288L1060 318L1160 356L1168 372L872 850H-20Z"/>`
      + `<path fill="#9fc0ea" opacity=".05" d="M560 288L800 302L420 850H60Z"/>`
      + `<g fill="none" stroke="#93a8c8" stroke-width="5" opacity=".6"><path d="M345 346L1090 498M-20 500L900 826"/><ellipse cx="668" cy="420" rx="140" ry="50" transform="rotate(8 668 420)"/><path d="M752 299A126 48 6 0 0 1000 314"/></g>`
      + `<g opacity=".28" fill="none"><ellipse cx="872" cy="482" rx="150" ry="98" stroke="${O.main}" stroke-width="30" filter="url(#soft)"/><ellipse cx="872" cy="482" rx="150" ry="98" stroke="${O.main}" stroke-width="14"/></g>`
      // walls
      + `<path fill="#34415e" stroke="#141c2e" stroke-width="3" d="M-20 372L260 316L560 246L1080 268L1200 312V372L1168 372L1060 318L560 288L370 338L-20 452Z"/><path fill="#4d5b7a" d="M-20 340L260 296L560 232L1080 252L1220 300L1200 316L1080 270L560 248L260 318L-20 374Z"/>`
      + `<path fill="#34415e" stroke="#141c2e" stroke-width="3" d="M1168 372L1220 330V850H872Z"/><path fill="#4d5b7a" d="M1200 372L1220 360V850H960Z"/>`
      + neon('M-10 412L240 344M-10 366L170 330', B.main, B.light, 8) + neon('M385 322L560 276L1058 304L1150 344M400 288L540 254M700 250L900 259', O.main, O.light, 6) + neon('M1150 392L890 838', O.main, O.light, 8) + neon('M1120 620L1030 790', B.main, B.light, 11) + neon('M1185 420L1160 466', O.main, O.light, 9)
      + '<path fill="url(#clip)" stroke="#141c2e" stroke-width="3" d="M218 318L340 292L362 306V346L262 372L250 336Z"/><path fill="#17213a" d="M264 342L350 320V340L270 361Z"/>' + neon('M258 320L320 307', B.main, B.light, 5)
      + '<path fill="url(#clip)" stroke="#141c2e" stroke-width="3" d="M1106 452L1186 470L1150 560L1066 538Z"/><path fill="#17213a" d="M1112 470L1166 482L1140 540L1086 526Z"/>' + neon('M1140 488L1120 526', O.main, O.light, 7)
      // Orange, in the air
      + `<path fill="url(#lit)" d="M900 0H1130L1060 240H760Z"/><g transform="translate(884 160) rotate(17)"><path d="${ellipse(0, 10, 185, 100)}" fill="none" stroke="${O.main}" stroke-width="40" opacity=".4" filter="url(#soft)"/>${ring(O, 188, 98, 22)}</g>`
      // Blue, on the table
      + `<g transform="translate(366 600)"><path d="${ellipse(0, 24, 262, 136)}" fill="none" stroke="${B.main}" stroke-width="50" opacity=".4" filter="url(#soft)"/>${ring(B, 262, 128, 44)}</g>`
      // the shot
      + `<path d="M498 506L868 250L876 262L700 430L512 528Z" fill="${O.main}" opacity=".45" filter="url(#soft)"/><path d="M502 512L640 366L872 256L700 432Z" fill="url(#go)" opacity=".75"/>`
      + spark(864, 262, 105, O, 'fo') + spark(505, 520, 125, B, 'fb')
      + `<g transform="translate(672 384) rotate(-14)"><ellipse cy="4" rx="78" ry="54" fill="${O.main}" opacity=".6" filter="url(#soft)"/><path d="M-62-8V14A62 38 0 0 0 62 14V-8Z" fill="#1f2839" stroke="${O.main}" stroke-width="4"/><ellipse cy="-8" rx="62" ry="38" fill="#3b465c" stroke="${O.light}" stroke-width="4"/><ellipse cy="-8" rx="46" ry="27" fill="#1a2233"/><g fill="${O.main}" transform="translate(0 -8) scale(16 9.4)">${swirl}</g></g>`);
}

console.log(`Puck Duel artwork, ${Math.round(total / 1024)} KB`);
