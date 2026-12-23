// Draws everything in Rocket Blaster as SVGs, which the game loads as they are.
// Run it after changing something here: node scripts/rocket-art.mjs
// Ten units are 1 mm on the glass. Everything points up, and 0,0 is the point it turns round.
import { mkdirSync, writeFileSync } from 'node:fs';

const TO = 'assets/rocket/';
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const GAP = 70; // degrees, the same as boss.openingRad in src/config.ts
const n = (v) => Number(v.toFixed(1));
const at = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const poly = (points) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
const many = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');

/** The same numbers every time, so that running this again changes nothing. */
function random(seed) {
  let s = seed;
  return (min = 0, max = 1) => {
    s = (s * 16807) % 2147483647;
    return min + ((s - 1) / 2147483646) * (max - min);
  };
}

/** A closed curve through some points. */
function curve(points) {
  const p = (i) => points[(i + points.length) % points.length];
  return `M${n(p(0)[0])} ${n(p(0)[1])}${points.map((_, i) => {
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    return `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]].map(n).join(' ')}`;
  }).join('')}Z`;
}

const stops = (list) => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('');
const linear = (id, [x1, y1, x2, y2], ...list) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;
const radial = (id, [cx, cy, r], ...list) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`;
const blur = (id, by) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${by}"/></filter>`;

const mix = (a, b, t) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`;

const parts = {}; // name: { box: [x, y, w, h], body }
const add = (name, box, body) => { parts[name] = { box, body }; };

// ---- the rocket ----

const hull = 'M0 -210C44 -168 74 -92 74 -14C74 46 64 92 48 122H-48C-64 92 -74 46 -74 -14C-74 -92 -44 -168 0 -210Z';
const side = (flip) => `<g${flip ? ' transform="scale(-1 1)"' : ''}>
<path d="M58 8C92 26 112 56 122 96L104 122C88 104 70 98 54 100Z" fill="url(#rocket-fin${flip ? '2' : ''})"/>
<path d="M66 34C88 46 100 64 108 88" fill="none" stroke="#d6f6ff" stroke-width="4" opacity=".55"/>
<path d="M110 146H130L127 158H113Z" fill="#59677d"/>
<path d="M120 30C136 56 141 88 138 120C137 134 134 143 130 148H110C106 143 103 134 102 120C99 88 104 56 120 30Z" fill="url(#rocket-pod)"/>
<path d="M114 60C109 82 108 104 110 126" fill="none" stroke="#eafcff" stroke-width="5" opacity=".8"/></g>`;
add('rocket', [-200, -240, 400, 480], `<defs>
${linear('rocket-hull', [-74, -60, 74, 20], [0, '#c9f4ff'], [0.32, '#8fe2fb'], [0.68, '#4fb4dd'], [1, '#2b77aa'])}
${linear('rocket-fin', [54, 20, 122, 120], [0, '#4fb0d8'], [1, '#2f7fb2'])}${linear('rocket-fin2', [54, 20, 122, 120], [0, '#7bd3f0'], [1, '#4aa4cf'])}
${linear('rocket-pod', [100, 60, 142, 80], [0, '#b5efff'], [0.5, '#66c6e8'], [1, '#2f7fb2'])}
${linear('rocket-metal', [-46, 0, 46, 0], [0, '#aab6c6'], [0.35, '#dfe6ef'], [0.7, '#76849a'], [1, '#4a566b'])}
${linear('rocket-glass', [-24, -104, 26, -34], [0, '#5fb2f2'], [0.5, '#1f5fae'], [1, '#0e2f6b'])}
<clipPath id="rocket-clip"><path d="${hull}"/></clipPath></defs>
<g stroke="#0b1e36" stroke-width="7" stroke-linejoin="round">${side(false)}${side(true)}
<path d="M-38 118H38L46 152H-46Z" fill="url(#rocket-metal)"/><path d="M-41 134H41" stroke-width="4"/>
<path d="${hull}" fill="url(#rocket-hull)"/></g>
<g clip-path="url(#rocket-clip)"><path d="M0 -210C44 -168 74 -92 74 -14C74 46 64 92 48 122H22C44 60 48 -40 34 -108C26 -150 12 -184 0 -210Z" fill="#1c5f95" opacity=".32"/>
<path d="M-70 -138Q0 -112 70 -138V-215H-70Z" fill="#2f8fc6" opacity=".55"/>
<g fill="none" stroke="#12466f" stroke-width="4" opacity=".75"><path d="M-70 -138Q0 -112 70 -138M-80 22Q0 48 80 22M-80 88Q0 112 80 88M-46 36V92M46 36V92"/></g>
<path d="M-56 -52C-52 -106 -34 -150 -12 -178" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".85"/>
<path d="M-60 -20Q-60 -6 -59 6" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".7"/></g>
<g fill="#12466f" opacity=".7">${many(4, (i) => `<circle cx="${-30 + i * 20}" cy="${i === 0 || i === 3 ? 101 : 105}" r="3"/>`)}</g>
<g stroke="#0b1e36" stroke-width="6"><circle cy="-66" r="40" fill="url(#rocket-metal)"/><circle cy="-66" r="29" fill="url(#rocket-glass)" stroke-width="5"/></g>
<path d="M-20 -72A21 21 0 0 1 2 -87" fill="none" stroke="#e6f8ff" stroke-width="7" stroke-linecap="round"/><circle cx="12" cy="-54" r="4" fill="#9fdcff" opacity=".8"/>
<path d="M0 22C12 50 14 92 8 128H-8C-14 92 -12 50 0 22Z" fill="url(#rocket-pod)" transform="translate(0 6)" stroke="#0b1e36" stroke-width="6" stroke-linejoin="round"/>
<path d="M-3 60C-6 82 -5 104 -4 122" fill="none" stroke="#eafcff" stroke-width="4" opacity=".8"/>`);

// Which way shots go, at the front of the ring.
add('pointer', [-50, -45, 100, 90], `<defs>${linear('pointer-fill', [0, -25, 0, 25], [0, '#fff'], [1, '#7fe3ff'])}${blur('pointer-glow', 6)}</defs>
<path d="M0 -26L32 20 0 9 -32 20Z" fill="#7fe3ff" opacity=".7" filter="url(#pointer-glow)"/>
<path d="M0 -26L32 20 0 9 -32 20Z" fill="url(#pointer-fill)" stroke="#0b1e36" stroke-width="4" stroke-linejoin="round"/>`);

// ---- rings of energy ----

/** A band of light with threads of lightning in it, all the way round or with a gap at the top. */
function band(id, inner, outer, gap, c, seed, gaps = 1) {
  const r = random(seed), half = (gap / 2) * DEG, from = -Math.PI / 2 + half, sweep = TAU / gaps - half * 2, big = sweep > Math.PI ? 1 : 0;
  const mid = (inner + outer) / 2, wide = outer - inner, closed = gap === 0;
  const arc = (rad) => {
    if (closed) return `M${-rad} 0A${rad} ${rad} 0 1 1 ${rad} 0A${rad} ${rad} 0 1 1 ${-rad} 0Z`;
    const [x0, y0] = at(rad, from), [x1, y1] = at(rad, from + sweep);
    return `M${n(x0)} ${n(y0)}A${rad} ${rad} 0 ${big} 1 ${n(x1)} ${n(y1)}`;
  };
  const threads = many(3, (k) => {
    const count = 54, points = Array.from({ length: closed ? count : count + 1 }, (_, i) => {
      const a = from + (i / count) * sweep;
      return at(mid + Math.sin(i * 0.9 + k * 2.1) * wide * 0.22 + r(-0.16, 0.16) * wide, a);
    });
    const d = closed ? curve(points) : `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
    return `<path d="${d}" fill="none" stroke="${k === 0 ? c.pale : c.light}" stroke-width="${n(wide * [0.12, 0.08, 0.06][k])}" stroke-linejoin="round" opacity="${[0.95, 0.75, 0.6][k]}"/>`;
  });
  const sparks = many(Math.round(sweep * 1.9), (i) => {
    const a = from + ((i + r(0.2, 0.8)) / Math.round(sweep * 1.9)) * sweep, long = r(0.05, 0.13), rad = mid + r(-0.2, 0.2) * wide;
    const p = [at(rad, a - long), at(rad + wide * 0.17, a), at(rad, a + long), at(rad - wide * 0.17, a)];
    return `<path d="${poly(p)}" fill="${c.pale}" opacity="${n(r(0.5, 0.95))}"/>`;
  });
  // The ends are square and bright, so the way in is easy to see.
  const ends = closed ? '' : [from, from + sweep].map((a) => {
    const [x0, y0] = at(inner - 1, a), [x1, y1] = at(outer + 1, a);
    return `<path d="M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`;
  }).join('');
  const piece = `<path d="${arc(mid)}" fill="none" stroke="${c.main}" stroke-width="${n(wide * 1.25)}" opacity=".6" filter="url(#${id}-glow)"/>
<path d="${arc(mid)}" fill="none" stroke="${c.deep}" stroke-width="${wide}" opacity=".9"/>
<path d="${arc(mid)}" fill="none" stroke="${c.main}" stroke-width="${n(wide * 0.62)}" opacity=".55"/>${threads}${sparks}
<path d="${arc(inner + 1.5)}" fill="none" stroke="${c.light}" stroke-width="3.5"/><path d="${arc(outer - 1.5)}" fill="none" stroke="${c.pale}" stroke-width="3.5"/>${ends}`;
  return `<defs>${blur(`${id}-glow`, wide * 0.36)}</defs>${many(gaps, (i) => (i === 0 ? piece : `<g transform="rotate(${(i * 360) / gaps})">${piece}</g>`))}`;
}
const ICE = { deep: '#1a5f86', main: '#4fc6ee', light: '#7fe3ff', pale: '#eaffff' };
const RED = { deep: '#8a1d2b', main: '#ff5d5d', light: '#ff9a8f', pale: '#ffe9e2' };
const VIOLET = { deep: '#4c2f9c', main: '#9a78ff', light: '#b9a3ff', pale: '#f3ecff' };
add('shield', [-310, -310, 620, 620], band('shield', 258, 280, 0, ICE, 11));
add('shield-hurt', [-310, -310, 620, 620], band('shield-hurt', 258, 280, 0, RED, 23));
add('station-ring', [-260, -260, 520, 520], band('station-ring', 190, 220, GAP, VIOLET, 5));
add('station-ring-angry', [-260, -260, 520, 520], band('station-ring-angry', 190, 220, GAP, RED, 8));

// ---- fire and shots ----

for (let f = 0; f < 4; f++) {
  const r = random(40 + f);
  // Licks down each side of a teardrop, with the end at the bottom.
  const tongue = (w, l, licks) => {
    const right = [], left = [];
    for (let i = 1; i <= licks; i++) {
      const t = i / (licks + 1), edge = w * (1 - t ** 1.5);
      right.push(`L${n(edge + w * r(0.02, 0.22))} ${n(l * (t + r(0.02, 0.09)))}L${n(edge * 0.78)} ${n(l * (t - 0.03))}`);
      left.unshift(`L${n(-edge * 0.78)} ${n(l * (t - 0.03))}L${n(-edge - w * r(0.02, 0.22))} ${n(l * (t + r(0.02, 0.09)))}`);
    }
    return `M0 -14C${n(w * 0.7)} -14 ${n(w)} 6 ${n(w)} 24${right.join('')}L${n(r(-3, 3))} ${n(l)}${left.join('')}L${n(-w)} 24C${n(-w)} 6 ${n(-w * 0.7)} -14 0 -14Z`;
  };
  add(`flame-${f + 1}`, [-60, -30, 120, 260], `<defs>${linear('flame-outer', [0, 0, 0, 200], [0, '#ffb347'], [0.5, '#ff8a2a'], [1, '#f2541b', 0.85])}
${linear('flame-inner', [0, 0, 0, 150], [0, '#fff3b8'], [0.6, '#ffd15c'], [1, '#ffab3a', 0.9])}${blur('flame-glow', 9)}</defs>
<path d="${tongue(34, 185, 2)}" fill="#ff8a2a" opacity=".55" filter="url(#flame-glow)"/>
<path d="${tongue(33, 200 - (f % 2) * 14, 3)}" fill="url(#flame-outer)" stroke-linejoin="round"/>
<path d="${tongue(22, 138 + (f % 3) * 9, 2)}" fill="url(#flame-inner)"/><path d="${tongue(12, 78 + (f % 2) * 12, 1)}" fill="#fffbe6"/>`);
}

add('shot', [-34, -34, 68, 150], `<defs>${linear('shot-tail', [0, -10, 0, 98], [0, '#c9f7ff'], [0.45, '#5fd4ff', 0.85], [1, '#2f8fff', 0])}${blur('shot-glow', 7)}</defs>
<path d="M0 -14C16 -14 17 4 13 22L0 86 -13 22C-17 4 -16 -14 0 -14Z" fill="#4fc6ff" opacity=".8" filter="url(#shot-glow)"/>
<path d="M0 -13C12 -13 15 0 13 14L17 34 9 30 11 56 4 46 0 98 -4 50 -10 62 -8 32 -16 40 -13 14C-15 0 -12 -13 0 -13Z" fill="url(#shot-tail)"/>
<path d="M0 -12C9 -12 11 -2 9 9L0 46 -9 9C-11 -2 -9 -12 0 -12Z" fill="#eaffff"/><circle cy="-2" r="7" fill="#fff"/>`);

add('enemy-shot', [-50, -50, 100, 100], `<defs>${radial('enemy-shot-glow', [0, 0, 48], [0, '#ff5d5d', 0.9], [0.5, '#ff3b3b', 0.45], [1, '#ff2a2a', 0])}
${radial('enemy-shot-ball', [0, 0, 25], [0, '#fff6ee'], [0.34, '#ffd2c4'], [0.55, '#ff6a5e'], [1, '#d3202f'])}</defs>
<circle r="48" fill="url(#enemy-shot-glow)"/><circle r="24" fill="url(#enemy-shot-ball)" stroke="#ffb3a8" stroke-width="3"/>
<circle r="17" fill="none" stroke="#ffe3da" stroke-width="2.5" stroke-dasharray="9 17.7" opacity=".9"/>`);

/** Puffs of fire that spread out, cool down and turn to smoke. */
for (let f = 0; f < 8; f++) {
  const t = f / 7, r = random(77), size = 100 * (1 - (1 - t) ** 2.4) * 0.8 + 22, cool = Math.max(0, (t - 0.4) / 0.6);
  const puffs = Array.from({ length: 15 }, (_, i) => ({ a: i * 2.4 + r(-0.3, 0.3), d: Math.sqrt((i + 0.4) / 15), s: r(0.26, 0.42) }));
  const layer = (reach, scale, colour, alpha = 1) => `<g fill="${colour}" opacity="${n(alpha * 100) / 100}">${puffs.map(({ a, d, s }) => {
    const [x, y] = at(d * size * reach, a);
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(Math.max(0.5, s * size * scale))}"/>`;
  }).join('')}</g>`;
  const spikes = t > 0.72 ? '' : `<g fill="#ffb347" opacity="${n(1 - t)}">${many(9, (i) => {
    const a = (i / 9) * TAU + r(-0.2, 0.2), long = size * r(1.15, 1.6), wide = 0.24 * (1 - t * 0.7);
    return `<path d="${poly([at(size * 0.5, a - wide), at(Math.min(136, long), a), at(size * 0.5, a + wide)])}"/>`;
  })}</g>`;
  const fire = 1 - cool;
  add(`explosion-${f + 1}`, [-140, -140, 280, 280], `<defs>${radial('explosion-glow', [0, 0, 138], [0, '#ffd98a', 0.9], [0.5, '#ff8a2a', 0.4], [1, '#ff6a1a', 0])}</defs>
<circle r="138" fill="url(#explosion-glow)" opacity="${n(Math.max(0, 1 - t * 1.15))}"/>${spikes}
${layer(0.86, 1.04, mix('#a8401a', '#3a2c3a', cool), 1 - cool * 0.75)}${layer(0.8, 0.86, mix('#f2761f', '#5d4250', cool), 1 - cool * 0.7)}
${fire > 0.05 ? layer(0.68, 0.74 * (0.4 + 0.6 * fire), '#ffb347', fire) : ''}${t < 0.7 ? layer(0.5, 0.66 * (1 - t), '#ffe08a') : ''}${t < 0.5 ? layer(0.3, 0.6 * (1 - t * 1.6), '#fffbe6') : ''}`);
}

add('warning', [-50, -50, 100, 100], `<defs>${linear('warning-fill', [0, -38, 0, 34], [0, '#ffb0a0'], [0.4, '#ff5d5d'], [1, '#c62436'])}${blur('warning-glow', 5)}</defs>
<path d="M0 -36L36 8V34L0 -2 -36 34V8Z" fill="#ff3b3b" opacity=".8" filter="url(#warning-glow)"/>
<path d="M0 -36L36 8V34L0 -2 -36 34V8Z" fill="url(#warning-fill)" stroke="#3d0912" stroke-width="4" stroke-linejoin="round"/>
<path d="M-29 10L0 -26 29 10" fill="none" stroke="#ffe3da" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>`);

// ---- rocks ----

/** Lit from the top left: how light a face that points this way is. */
const rockColour = (light) => (light > 0 ? mix('#a8957a', '#e6d9c0', light) : mix('#a8957a', '#58493a', -light));

function rock(id, seed, size, corners, craters) {
  const r = random(seed);
  const edge = Array.from({ length: corners }, (_, i) => at(size * (0.98 - (i % 2) * r(0.02, 0.13)), ((i + r(-0.22, 0.22)) / corners) * TAU));
  const top = edge.map(([x, y]) => [x * r(0.5, 0.68) - size * 0.09, y * r(0.5, 0.68) - size * 0.1]);
  const lightOf = (x, y) => (-(x * 0.62 + y * 0.78) / Math.hypot(x, y)) * 0.85;
  const faces = edge.map((p, i) => {
    const j = (i + 1) % corners, q = edge[j];
    return `<path d="${poly([p, q, top[j], top[i]])}" fill="${rockColour(lightOf(p[0] + q[0], p[1] + q[1]) + r(-0.1, 0.1))}"/>`;
  }).join('');
  const holes = craters.map(([x, y, w, turn = 0]) => `<g transform="translate(${x} ${y}) rotate(${turn})">
<ellipse rx="${n(w * 1.16)}" ry="${n(w * 0.98)}" fill="#e9dcc3" opacity=".75" transform="translate(${n(w * 0.1)} ${n(w * 0.13)})"/>
<ellipse rx="${w}" ry="${n(w * 0.82)}" fill="#5f4f3f"/><ellipse cx="${n(w * 0.16)}" cy="${n(w * 0.2)}" rx="${n(w * 0.78)}" ry="${n(w * 0.56)}" fill="#8f7c64"/></g>`).join('');
  const pits = many(Math.round(size / 11), () => {
    const [x, y] = at(size * r(0.1, 0.78), r(0, TAU));
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r(0.018, 0.04) * size + 0.6)}" fill="#6b5a48" opacity=".8"/>`;
  });
  const line = size > 60 ? 6 : 5;
  return `<defs><clipPath id="${id}-clip"><path d="${poly(edge)}"/></clipPath></defs>
<g stroke-width="1.2" stroke-linejoin="round">${faces}<path d="${poly(top)}" fill="${rockColour(0.42)}"/></g>
<g clip-path="url(#${id}-clip)">${holes}${pits}<path d="${poly(edge)}" fill="none" stroke="#f6ead2" stroke-width="${line * 2.4}" opacity=".3" transform="translate(${n(size * 0.03)} ${n(size * 0.035)})"/></g>
<path d="${poly(edge)}" fill="none" stroke="#241a14" stroke-width="${line}" stroke-linejoin="round"/>`;
}
[
  [101, 20, [[-34, -40, 24, -25], [38, -34, 15, 30], [30, 32, 21, 10], [-46, 26, 16, -15], [-4, 62, 9]]],
  [218, 18, [[14, -44, 25, 10], [-48, -6, 18, -35], [-6, 38, 19, 5], [52, 16, 13, 60]]],
  [342, 22, [[-22, 8, 29, -15], [36, -40, 17, 25], [44, 30, 14, 50], [-32, -58, 11], [-8, 64, 12]]],
].forEach(([seed, corners, craters], i) => add(`asteroid-large-${i + 1}`, [-115, -115, 230, 230], rock(`asteroid-large-${i + 1}`, seed, 100, corners, craters)));
[
  [55, 8, [[-10, -12, 12, -20]]], [612, 9, [[4, -14, 10, 15], [18, 14, 6]]], [733, 7, [[-14, 2, 11, -40]]], [864, 8, []],
].forEach(([seed, corners, craters], i) => add(`asteroid-small-${i + 1}`, [-60, -60, 120, 120], rock(`asteroid-small-${i + 1}`, seed, 50, corners, craters)));

/** Hot cracks for a large asteroid that has been hit, once and then twice. */
for (const [k, starts] of [[1, [0.4, 2.6]], [2, [0.4, 1.5, 2.6, 3.9, 5.2]]]) {
  const r = random(9);
  const d = starts.map((a) => {
    let bend = a, d = `M${at(8, a).map(n).join(' ')}`;
    for (let i = 1; i <= 5; i++) {
      bend += r(-0.3, 0.3);
      d += `L${at(8 + i * (k === 1 ? 13 : 16), bend).map(n).join(' ')}`;
      if (i === 3) { const [x, y] = at(8 + i * 15 + 18, bend + 0.45), [bx, by] = at(8 + i * (k === 1 ? 13 : 16), bend); d += `M${n(bx)} ${n(by)}L${n(x)} ${n(y)}M${n(bx)} ${n(by)}`; }
    }
    return d;
  }).join('');
  add(`crack-${k}`, [-115, -115, 230, 230], `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="#2a1410" stroke-width="10"/><path d="${d}" stroke="#ff8a2a" stroke-width="5"/><path d="${d}" stroke="#ffe9a8" stroke-width="2"/></g>`);
}

// ---- the aliens ----

const wing = (flip) => `<g${flip ? ' transform="scale(-1 1)"' : ''}><path d="M12 -6C32 -8 46 10 47 40C38 30 26 26 12 28Z" fill="url(#drone-wing${flip ? '2' : ''})"/><path d="M20 3C31 5 38 13 42 26" fill="none" stroke="#ffd0f1" stroke-width="2.5" opacity=".8"/></g>`;
add('drone', [-62, -62, 124, 124], `<defs>${linear('drone-body', [-22, -20, 22, 20], [0, '#ffb3ea'], [0.45, '#f373cf'], [1, '#a83192'])}
${linear('drone-wing', [12, 0, 46, 36], [0, '#e05cbd'], [1, '#9c2d8a'])}${linear('drone-wing2', [12, 0, 46, 36], [0, '#ff8fdc'], [1, '#c748a8'])}
${radial('drone-eye', [-1, -7, 13], [0, '#fff'], [0.35, '#ff9df0'], [0.75, '#b51ee0'], [1, '#5b0f86'])}</defs>
<g stroke="#2b0a2e" stroke-width="4" stroke-linejoin="round">${wing(false)}${wing(true)}
<path d="M-13 24H13L9 36H-9Z" fill="#4a3a5e"/>
<path d="M0 -49C15 -32 24 -14 23 5C22 18 17 26 12 30H-12C-17 26 -22 18 -23 5C-24 -14 -15 -32 0 -49Z" fill="url(#drone-body)"/>
<path d="M-23 12L-14 9V28M23 12L14 9V28" fill="none" stroke-width="3"/>
<ellipse cy="-7" rx="11" ry="15" fill="url(#drone-eye)" stroke-width="3.5"/></g>
<path d="M-16 -8C-14 -20 -9 -30 -3 -38" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".85"/><circle cx="-3.5" cy="-13" r="3" fill="#fff"/>`);

add('turret-base', [-84, -84, 168, 168], `<defs>${linear('turret-plate', [-50, -50, 50, 50], [0, '#ffc27a'], [0.45, '#f08e35'], [1, '#a8531a'])}
${linear('turret-foot', [-14, -60, 14, -40], [0, '#ffb866'], [1, '#b45f20'])}${radial('turret-well', [0, 0, 36], [0, '#1c2130'], [1, '#3d465a'])}</defs>
<g stroke="#2a1408" stroke-width="5" stroke-linejoin="round">${[45, 135, 225, 315].map((a) => `<g transform="rotate(${a})"><path d="M-17 -66L-12 -72H12L17 -66V-44H-17Z" fill="url(#turret-foot)"/></g>`).join('')}
<path d="M-30 -56H30L56 -30V30L30 56H-30L-56 30V-30Z" fill="url(#turret-plate)"/>
<path d="M-23 -43H23L43 -23V23L23 43H-23L-43 23V-23Z" fill="#c96d22" stroke-width="4"/><circle r="33" fill="url(#turret-well)" stroke-width="4"/></g>
<path d="M-50 -26L-28 -50H24" fill="none" stroke="#ffe7c2" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>
<circle r="26" fill="none" stroke="#ffa54d" stroke-width="3" stroke-dasharray="12 8.4" opacity=".9"/>
<g fill="#5b2c0e">${[45, 135, 225, 315].map((a) => { const [x, y] = at(59, (a - 90) * DEG); return `<circle cx="${n(x)}" cy="${n(y)}" r="4.5"/>`; }).join('')}</g>`);

const gun = (x) => `<path d="M${x - 7} -86H${x + 7}V-8H${x - 7}Z" fill="url(#turret-steel)"/><path d="M${x - 9} -102H${x + 9}V-82H${x - 9}Z" fill="url(#turret-tip)"/><path d="M${x - 7} -56H${x + 7}" stroke-width="3"/>`;
add('turret-barrel', [-84, -120, 168, 240], `<defs>${linear('turret-steel', [-20, 0, 20, 0], [0, '#b9c4d4'], [0.5, '#7b879b'], [1, '#4b566a'])}
${linear('turret-tip', [-20, -100, 20, -84], [0, '#ffd08f'], [1, '#e07d28'])}${linear('turret-house', [-20, -26, 22, 26], [0, '#8e9bb0'], [1, '#3e485c'])}</defs>
<g stroke="#1a1410" stroke-width="4.5" stroke-linejoin="round">${gun(-12)}${gun(12)}
<path d="M-22 -30H22L27 -22V20L18 29H-18L-27 20V-22Z" fill="url(#turret-house)"/><path d="M-13 -14H13V14H-13Z" fill="#232a3a" stroke-width="3.5"/></g>
<path d="M-20 -18V14" stroke="#dfe7f2" stroke-width="3.5" stroke-linecap="round" opacity=".8"/><path d="M-7 -7H7M-7 0H7M-7 7H7" stroke="#ffa54d" stroke-width="3" stroke-linecap="round"/>
<path d="M-17 -82V-62M7 -82V-62" stroke="#eef3fa" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>`);

// ---- the mining station ----

const hex = (r) => Array.from({ length: 6 }, (_, i) => at(r, (i / 6) * TAU - Math.PI / 2));
const [big, small] = [hex(92), hex(50)];
const FACETS = ['#a6f560', '#6ccf3c', '#3fa02c', '#358c2a', '#62c238', '#c6ff8a'];
add('station-core', [-130, -130, 260, 260], `<defs>${radial('station-core-glow', [0, 0, 128], [0, '#b6ff6b', 0.85], [0.55, '#7be03c', 0.35], [1, '#5fd02c', 0])}
${linear('station-core-top', [-36, -40, 36, 40], [0, '#f3ffd9'], [0.45, '#b6ff6b'], [1, '#6fd63e'])}</defs>
<circle r="128" fill="url(#station-core-glow)"/><path d="${poly(big)}" fill="#7be03c" stroke="#173a12" stroke-width="8" stroke-linejoin="round"/>
<g stroke="#d9ffb0" stroke-width="2.5" stroke-linejoin="round">${big.map((p, i) => { const j = (i + 1) % 6; return `<path d="${poly([p, big[j], small[j], small[i]])}" fill="${FACETS[(i + 5) % 6]}"/>`; }).join('')}
<path d="${poly(small)}" fill="url(#station-core-top)"/></g>
<path d="M-30 -16L-2 -34 14 -24 -18 4Z" fill="#fff" opacity=".7"/><path d="M8 30L30 16 32 2Z" fill="#fff" opacity=".35"/>
<path d="M-70 -34L-6 -74" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75"/>`);

/** A piece of a ring, in degrees. */
const wedge = (r0, r1, a0, a1) => {
  const p = (r, a) => at(r, a * DEG).map(n).join(' ');
  return `M${p(r0, a0)}L${p(r1, a0)}A${r1} ${r1} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`;
};
const facing = (a) => -(Math.cos(a * DEG) * 0.62 + Math.sin(a * DEG) * 0.78); // light from the top left
const plum = (light) => (light > 0 ? mix('#5b4a7c', '#a192c6', light) : mix('#5b4a7c', '#2f2547', -light));
const arm = (a) => `<g transform="rotate(${a + 90})"><path d="M-13 -150H13V-126H-13Z" fill="#6d7488"/><path d="M-13 -142H13M-13 -134H13" stroke-width="3"/>
<path d="M-19 -176L-15 -182H15L19 -176V-146H-19Z" fill="${plum(facing(a) * 0.7 + 0.15)}"/><path d="M-22 -188H22V-174H-22Z" fill="${plum(facing(a) * 0.7 + 0.35)}"/></g>`;
const block = (a) => `<g transform="rotate(${a + 90})"><path d="M-30 -186H30L24 -118H-24Z" fill="${plum(facing(a) * 0.7 + 0.2)}"/><path d="M-18 -174H18L15 -144H-15Z" fill="${plum(facing(a) * 0.7 - 0.25)}" stroke-width="3.5"/>
<path d="M-9 -134H9" stroke="#b6ff6b" stroke-width="7" stroke-linecap="round"/><circle cy="-159" r="6" fill="#ff7ad9" stroke-width="3"/></g>`;
add('station-body', [-200, -200, 400, 400], `<defs>${linear('station-body-rim', [-110, -110, 110, 110], [0, '#b8abd9'], [0.5, '#6a5a90'], [1, '#33284e'])}
${radial('station-body-hole', [0, 0, 100], [0, '#0b0718'], [0.8, '#140d26'], [1, '#241a3e'])}</defs>
<g stroke="#150e26" stroke-width="5" stroke-linejoin="round"><circle r="168" fill="#2c2243"/>
${many(16, (i) => `<path d="${wedge(122, 164, i * 22.5 + 1.5, i * 22.5 + 21)}" fill="${plum(facing(i * 22.5 + 11) * 0.75)}" stroke-width="3.5"/>`)}
${many(8, (i) => `<path d="${wedge(140, 151, i * 45 + 16, i * 45 + 29)}" fill="${i % 2 ? '#b6ff6b' : '#7be03c'}" stroke-width="3"/>`)}
${[45, 135, 225, 315].map(arm).join('')}${[0, 90, 180, 270].map(block).join('')}
<circle r="122" fill="url(#station-body-rim)"/><circle r="98" fill="url(#station-body-hole)"/></g>
<path d="M${at(116, 170 * DEG).map(n).join(' ')}A116 116 0 0 1 ${at(116, 285 * DEG).map(n).join(' ')}" fill="none" stroke="#e8e0ff" stroke-width="4" stroke-linecap="round" opacity=".7"/>
${many(12, (i) => { const [x, y] = at(110, (i * 30 + 15) * DEG); return `<circle cx="${n(x)}" cy="${n(y)}" r="4.5" fill="#231938" stroke="#9c8dc2" stroke-width="1.5"/>`; })}`);

// ---- level 2: the nebula, where everything is alive ----

const fin = (flip) => `<g${flip ? ' transform="scale(-1 1)"' : ''}><path d="M10 -14C36 -22 60 -2 66 34C54 24 44 22 36 28C30 18 20 18 10 26Z" fill="url(#weaver-wing${flip ? '2' : ''})"/>
<path d="M18 -9C38 -12 52 2 59 20M16 6C28 4 38 10 44 18" fill="none" stroke="#c8fff0" stroke-width="2.5" opacity=".75"/><circle cx="50" cy="13" r="4.5" fill="#eaff8a" stroke-width="2.5"/></g>`;
add('weaver', [-78, -78, 156, 156], `<defs>${linear('weaver-body', [-18, -40, 18, 40], [0, '#c8fff0'], [0.4, '#45d6b4'], [1, '#12695f'])}
${linear('weaver-wing', [10, -10, 60, 34], [0, '#22a890'], [1, '#0c5550'])}${linear('weaver-wing2', [10, -10, 60, 34], [0, '#5fe8c8'], [1, '#1b8a7a'])}</defs>
<g stroke="#04231f" stroke-width="4" stroke-linejoin="round">${fin(false)}${fin(true)}
<path d="M0 26C9 40 4 52 0 68C-4 52 -9 40 0 26Z" fill="#1b8a7a"/>
<path d="M0 -52C10 -44 18 -22 17 2C16 20 10 32 0 38C-10 32 -16 20 -17 2C-18 -22 -10 -44 0 -52Z" fill="url(#weaver-body)"/>
<path d="M-12 -56C-10 -46 -7 -42 -3 -40M12 -56C10 -46 7 -42 3 -40" fill="none" stroke-width="5" stroke-linecap="round"/>
<path d="M-11 -18L-3 -10V0L-12 -6ZM11 -18L3 -10V0L12 -6Z" fill="#eaff8a" stroke-width="2.5"/></g>
<path d="M-10 6C-9 16 -6 23 -2 28M-9 -28C-7 -36 -5 -40 -3 -43" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>`);

add('mine', [-84, -84, 168, 168], `<defs>${radial('mine-ball', [-14, -16, 62], [0, '#d9a6ff'], [0.45, '#7d3fc0'], [1, '#2d1258'])}
${radial('mine-heart', [0, 0, 20], [0, '#fff'], [0.4, '#ffe08a'], [1, '#ff7a2a'])}${linear('mine-spike', [0, -74, 0, -36], [0, '#ffd9b0'], [0.35, '#e08a4a'], [1, '#5a2a70'])}</defs>
<g stroke="#1a0930" stroke-width="4" stroke-linejoin="round">${many(8, (i) => `<path d="M-9 -38L0 -${i % 2 ? 66 : 76}L9 -38Z" fill="url(#mine-spike)" transform="rotate(${i * 45})"/>`)}
<circle r="44" fill="url(#mine-ball)"/>${many(4, (i) => `<path d="M-10 -40Q0 -28 10 -40" fill="none" stroke-width="3" transform="rotate(${i * 90 + 22.5})"/>`)}
<circle r="23" fill="#241046"/><circle r="16" fill="url(#mine-heart)" stroke-width="3"/></g>
<path d="M-33 -14A36 36 0 0 1 -12 -34" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75"/>`);

add('pod', [-84, -84, 168, 168], `<defs>${radial('pod-skin', [-16, -18, 74], [0, '#ffd9f0'], [0.35, '#f06ab8'], [0.75, '#8c1f78'], [1, '#430a48'])}${radial('pod-eye', [-4, -4, 26], [0, '#fff'], [0.3, '#eaff8a'], [0.7, '#7ed321'], [1, '#2c6a0a'])}</defs>
<g stroke="#2a0630" stroke-width="4.5" stroke-linejoin="round">${many(5, (i) => `<path d="M-16 -46C-20 -64 -8 -76 0 -78C8 -76 20 -64 16 -46Z" fill="#a82c8c" transform="rotate(${i * 72})"/>`)}
<circle r="56" fill="url(#pod-skin)"/><ellipse rx="29" ry="27" fill="#2a0630"/><circle r="21" fill="url(#pod-eye)" stroke-width="3"/><ellipse rx="5" ry="15" fill="#12240a" stroke="none"/></g>
<path d="M-44 -14A46 46 0 0 1 -16 -43" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".75"/><circle cx="-8" cy="-10" r="4.5" fill="#fff"/>`);

const flesh = (light) => (light > 0 ? mix('#8f2f86', '#f49ad6', light) : mix('#8f2f86', '#3a0d4a', -light));
add('hive-body', [-270, -270, 540, 540], `<defs>${radial('hive-hole', [0, 0, 118], [0, '#1a0420'], [0.75, '#34083e'], [1, '#6a1a66'])}${radial('hive-sac', [-8, -10, 30], [0, '#f6ffc0'], [0.5, '#b6e83a'], [1, '#4c8a12'])}</defs>
<g stroke="#23062c" stroke-width="6" stroke-linejoin="round">${many(9, (i) => { const a = i * 40 + 20; return `<path d="M-34 -168C-42 -206 -22 -232 ${i % 2 ? 14 : -14} -256C${i % 2 ? 26 : 10} -228 44 -206 34 -168Z" fill="${flesh(facing(a - 90) * 0.7 - 0.15)}" transform="rotate(${a})"/>`; })}
${many(9, (i) => { const a = i * 40; return `<g transform="rotate(${a})"><path d="M-66 -120C-78 -176 -44 -214 0 -218C44 -214 78 -176 66 -120Z" fill="${flesh(facing(a - 90) * 0.75)}"/><path d="M-34 -138C-40 -172 -22 -190 0 -192C22 -190 40 -172 34 -138" fill="none" stroke-width="4" opacity=".6"/><circle cy="-166" r="15" fill="url(#hive-sac)" stroke-width="4"/></g>`; })}
<circle r="132" fill="#54145a"/><circle r="116" fill="url(#hive-hole)"/></g>
${many(18, (i) => { const [px, py] = at(124, i * 20 * DEG); return `<circle cx="${n(px)}" cy="${n(py)}" r="6" fill="#ff9adf" opacity=".85"/>`; })}
<path d="M${at(206, 196 * DEG).map(n).join(' ')}A206 206 0 0 1 ${at(206, 262 * DEG).map(n).join(' ')}" fill="none" stroke="#ffe3f6" stroke-width="6" stroke-linecap="round" opacity=".55"/>`);

add('hive-core', [-140, -140, 280, 280], `<defs>${radial('hive-core-glow', [0, 0, 138], [0, '#eaff8a', 0.8], [0.55, '#b6e83a', 0.35], [1, '#7ed321', 0])}${radial('hive-core-ball', [-18, -20, 96], [0, '#fffff0'], [0.3, '#eaff8a'], [0.7, '#8fd81e'], [1, '#2c6a0a'])}</defs>
<circle r="138" fill="url(#hive-core-glow)"/><circle r="84" fill="url(#hive-core-ball)" stroke="#1c3a08" stroke-width="7"/>
<g fill="none" stroke="#2c6a0a" stroke-width="4" opacity=".55">${many(7, (i) => `<path d="M0 -30C8 -46 -8 -60 4 -78" transform="rotate(${n(i * 51.4)})"/>`)}</g>
<ellipse rx="17" ry="50" fill="#12240a"/><ellipse cx="-4" cy="-14" rx="5" ry="16" fill="#eaff8a" opacity=".5"/><path d="M-62 -26A68 68 0 0 1 -26 -62" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".85"/>`);

// One of the six lids that close over the hive's eye. The game slides them out of the way.
add('hive-lid', [-90, -150, 180, 170], `<defs>${linear('hive-lid-fill', [-50, -130, 40, 0], [0, '#ffc2ea'], [0.4, '#cf4aa6'], [1, '#5a1264'])}</defs>
<path d="M0 6L-66 -108A126 126 0 0 1 66 -108Z" fill="url(#hive-lid-fill)" stroke="#23062c" stroke-width="6" stroke-linejoin="round"/>
<path d="M0 -26L-38 -96M0 -26L38 -96M0 -26V-112" fill="none" stroke="#3a0d4a" stroke-width="4" opacity=".55"/><path d="M-48 -104A116 116 0 0 1 10 -118" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/>`);

// ---- level 3: the stronghold, which is all armour ----

const steel = (light) => (light > 0 ? mix('#4a5570', '#b9c8e6', light) : mix('#4a5570', '#1c2236', -light));
const armour = (flip) => `<g${flip ? ' transform="scale(-1 1)"' : ''}><path d="M26 -40L64 -22L92 30L84 66L62 40L30 48Z" fill="${steel(flip ? 0.35 : -0.25)}"/><path d="M62 -8L82 34L78 48L60 26Z" fill="#d8323f" stroke-width="3.5"/>
<path d="M46 -58H60V-14H46Z" fill="${steel(flip ? 0.5 : 0)}"/><path d="M44 -72H62V-54H44Z" fill="#ff7a3a"/></g>`;
add('gunship', [-112, -112, 224, 224], `<defs>${linear('gunship-body', [-34, -70, 34, 70], [0, '#c4d2ee'], [0.45, '#6d7c9e'], [1, '#2a3350'])}${linear('gunship-glass', [0, -40, 0, 6], [0, '#ffd9a0'], [0.5, '#ff5a3a'], [1, '#8a1420'])}</defs>
<g stroke="#0d1222" stroke-width="5" stroke-linejoin="round">${armour(false)}${armour(true)}
<path d="M-26 58H-6V78H-26ZM6 58H26V78H6Z" fill="#30394f"/>
<path d="M0 -84L22 -56L34 -10V44L22 66H-22L-34 44V-10L-22 -56Z" fill="url(#gunship-body)"/>
<path d="M0 -58L14 -38V-6L0 8L-14 -6V-38Z" fill="url(#gunship-glass)" stroke-width="4"/><path d="M-20 24H20M-18 38H18" stroke-width="4"/></g>
<path d="M-26 -8V34M-17 -52L-3 -72" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".75"/><circle cx="-6" cy="-34" r="4" fill="#fff"/>
<g fill="#ff5a3a"><circle cx="-20" cy="52" r="3.5"/><circle cx="20" cy="52" r="3.5"/></g>`);

const blade = (flip) => `<g${flip ? ' transform="scale(-1 1)"' : ''}><path d="M8 -20C30 -14 54 10 58 52C44 34 30 30 20 40L8 24Z" fill="url(#phantom-wing${flip ? '2' : ''})"/><path d="M15 -9C32 -2 45 14 52 34" fill="none" stroke="#e6f4ff" stroke-width="2.5" opacity=".8"/></g>`;
add('phantom', [-78, -84, 156, 168], `<defs>${linear('phantom-body', [-16, -50, 16, 40], [0, '#ffffff'], [0.4, '#a9c8ff'], [1, '#3a48a8'])}${linear('phantom-wing', [8, -16, 56, 50], [0, '#5f78e0'], [1, '#232a78'])}${linear('phantom-wing2', [8, -16, 56, 50], [0, '#a3bcff'], [1, '#4150b8'])}</defs>
<g stroke="#0a0e30" stroke-width="4" stroke-linejoin="round">${blade(false)}${blade(true)}
<path d="M0 -70C8 -46 15 -18 14 12L6 46L0 34L-6 46L-14 12C-15 -18 -8 -46 0 -70Z" fill="url(#phantom-body)"/><path d="M0 -34L8 -8L0 12L-8 -8Z" fill="#ff3b6a" stroke-width="3"/></g>
<path d="M-8 -26C-7 -38 -4 -48 -2 -54" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M-2 -20L-4 -8" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`);

const DREAD_GAP = 62; // degrees, the same as dread.openingRad in src/config.ts
add('dread-ring', [-285, -285, 570, 570], band('dread-ring', 210, 240, DREAD_GAP, { deep: '#8a4a10', main: '#ff9a2e', light: '#ffc26a', pale: '#fff3d9' }, 5, 2));
add('dread-ring-angry', [-285, -285, 570, 570], band('dread-ring-angry', 210, 240, DREAD_GAP, RED, 8, 2));
add('dread-body', [-270, -270, 540, 540], `<defs>${linear('dread-rim', [-120, -120, 120, 120], [0, '#d6e2fa'], [0.5, '#667494'], [1, '#232b42'])}${radial('dread-hole', [0, 0, 106], [0, '#1c0408'], [0.8, '#2a0a12'], [1, '#4a1420'])}</defs>
<g stroke="#0b0f1e" stroke-width="6" stroke-linejoin="round"><path d="${poly(Array.from({ length: 12 }, (_, i) => at(176, (i * 30 + 15) * DEG)))}" fill="#262e46"/>
${many(6, (i) => { const a = i * 60, l = facing(a - 90) * 0.75; return `<g transform="rotate(${a})"><path d="M-54 -112L-68 -164L-26 -204H26L68 -164L54 -112Z" fill="${steel(l)}"/><path d="M-30 -122L-38 -160L-16 -182H16L38 -160L30 -122Z" fill="${steel(l - 0.35)}" stroke-width="4"/>
<path d="M0 -176L12 -156L0 -128L-12 -156Z" fill="#ff4a3a" stroke-width="3.5"/></g>`; })}
${many(6, (i) => { const a = i * 60 + 30, l = facing(a - 90) * 0.75; return `<g transform="rotate(${a})"><path d="M-9 -204H9V-150H-9Z" fill="${steel(l + 0.25)}" stroke-width="4"/><path d="M-13 -214H13V-196H-13Z" fill="#ff9a2e" stroke-width="4"/><path d="M-22 -160H22L18 -118H-18Z" fill="${steel(l + 0.1)}"/></g>`; })}
<circle r="124" fill="url(#dread-rim)"/><circle r="102" fill="url(#dread-hole)"/></g>
<path d="M${at(118, 170 * DEG).map(n).join(' ')}A118 118 0 0 1 ${at(118, 285 * DEG).map(n).join(' ')}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>
${many(12, (i) => { const [px, py] = at(113, (i * 30 + 15) * DEG); return `<circle cx="${n(px)}" cy="${n(py)}" r="4.5" fill="#141a2c" stroke="#a9b8d8" stroke-width="1.5"/>`; })}`);
const shard = (r) => Array.from({ length: 8 }, (_, i) => at(i % 2 ? r * 0.72 : r, (i / 8) * TAU - Math.PI / 2));
add('dread-core', [-140, -140, 280, 280], `<defs>${radial('dread-core-glow', [0, 0, 138], [0, '#ff6a4a', 0.85], [0.55, '#ff3b2a', 0.35], [1, '#ff2a2a', 0])}${radial('dread-core-top', [0, 0, 52], [0, '#ffffff'], [0.4, '#ffe08a'], [1, '#ff6a2a'])}</defs>
<circle r="138" fill="url(#dread-core-glow)"/><path d="${poly(shard(94))}" fill="#e0342a" stroke="#3a0608" stroke-width="8" stroke-linejoin="round"/>
<g stroke="#ffd0a8" stroke-width="2.5" stroke-linejoin="round">${shard(94).map((p, i) => { const j = (i + 1) % 8, o = shard(94), q = shard(50); return `<path d="${poly([p, o[j], q[j], q[i]])}" fill="${['#c4241f', '#8f1418', '#7a0f16', '#a51a1a', '#e0402a', '#ff7a4a', '#ff9a6a', '#ff5f3a'][i]}"/>`; }).join('')}<path d="${poly(shard(50))}" fill="url(#dread-core-top)"/></g>
<path d="M-24 -18L-4 -38" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".85"/>`);

// ---- power ups, and what they fire ----

/** The blue bolt again in hotter colours, bigger each time. */
[['shot-2', 1.3, '#8a5cff', '#c9a6ff', '#6a2fff', '#f4eaff'], ['shot-3', 1.6, '#ff4fb0', '#ffb0dd', '#ff2f8f', '#fff0fa']].forEach(([id, k, glow, mid, end, pale]) => add(id, [-60, -60, 120, 240], `<defs>${linear(`${id}-tail`, [0, -10, 0, 98], [0, pale], [0.45, mid, 0.9], [1, end, 0])}${blur(`${id}-glow`, 8)}</defs>
<g transform="scale(${k})"><path d="M0 -16C19 -16 20 4 16 22L0 92 -16 22C-20 4 -19 -16 0 -16Z" fill="${glow}" opacity=".9" filter="url(#${id}-glow)"/><path d="M0 -13C12 -13 15 0 13 14L17 34 9 30 11 56 4 46 0 98 -4 50 -10 62 -8 32 -16 40 -13 14C-15 0 -12 -13 0 -13Z" fill="url(#${id}-tail)"/>
<path d="M0 -12C9 -12 11 -2 9 9L0 46 -9 9C-11 -2 -9 -12 0 -12Z" fill="${pale}"/><circle cy="-2" r="7" fill="#fff"/></g>`));

const missile = `<g stroke="#1a1410" stroke-width="3" stroke-linejoin="round"><path d="M-8 14L-19 30H-8ZM8 14L19 30H8Z" fill="#d8323f"/><path d="M0 -36C8 -26 10 -16 10 -8V28H-10V-8C-10 -16 -8 -26 0 -36Z" fill="url(#missile-body)"/><path d="M0 -36C6 -28 9 -21 9.6 -14H-9.6C-9 -21 -6 -28 0 -36Z" fill="#ff5a3a"/><path d="M-10 6H10"/></g><path d="M-5 -10V22" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>`;
const missileFill = linear('missile-body', [-10, 0, 10, 0], [0, '#ffffff'], [0.5, '#c4d0e2'], [1, '#6f7d96']);
add('missile', [-40, -50, 80, 130], `<defs>${missileFill}${linear('missile-fire', [0, 28, 0, 72], [0, '#fffbe6'], [0.4, '#ffd15c'], [1, '#ff6a1a', 0])}</defs><path d="M-8 28H8L0 74Z" fill="url(#missile-fire)"/>${missile}`);

const bolt = (px, k = 1) => `<g transform="translate(${px} 0) scale(${k})"><path d="M0 -24C9 -24 10 -8 8 2L0 26L-8 2C-10 -8 -9 -24 0 -24Z" fill="#eaffff" stroke="#1a5f86" stroke-width="3"/></g>`;
const PICKUPS = {
  blaster: ['#4fc6ee', '#0d3a56', `${bolt(-17, 0.8)}${bolt(0)}${bolt(17, 0.8)}`],
  plasma: ['#b06aff', '#2d1258', `<circle r="17" fill="#f4eaff" stroke="#6a2fff" stroke-width="4"/><circle r="8" fill="#c9a6ff"/><g fill="none" stroke="#e3ccff" stroke-width="4" stroke-linecap="round"><path d="M-27 -8A28 28 0 0 1 -8 -27M27 8A28 28 0 0 1 8 27"/></g>`],
  missile: ['#ff9a2e', '#4a2208', `<g transform="scale(.82) rotate(35)">${missile}</g>`],
  shield: ['#7ee0a1', '#0d3f2a', '<path d="M0 -26L22 -17V3C20 16 11 24 0 29C-11 24 -20 16 -22 3V-17Z" fill="#dfffe9" stroke="#1f7a4c" stroke-width="4" stroke-linejoin="round"/><path d="M0 -13V15M-14 1H14" stroke="#1f7a4c" stroke-width="7" stroke-linecap="round"/>'],
};
for (const [name, [main, dark, icon]] of Object.entries(PICKUPS)) {
  add(`pickup-${name}`, [-80, -80, 160, 160], `<defs>${name === 'missile' ? missileFill : ''}${radial(`pickup-${name}-glow`, [0, 0, 78], [0.45, main, 0.75], [1, main, 0])}${radial(`pickup-${name}-fill`, [-12, -16, 60], [0, mix(main, '#ffffff', 0.25)], [0.55, dark], [1, mix(dark, '#000000', 0.35)])}</defs>
<circle r="78" fill="url(#pickup-${name}-glow)"/><circle r="47" fill="url(#pickup-${name}-fill)" stroke="${main}" stroke-width="7"/><circle r="52" fill="none" stroke="#fff" stroke-width="2.5" opacity=".85"/>${icon}
<path d="M-34 -18A39 39 0 0 1 -14 -36" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/>`);
}

// ---- space ----

const star = 'M0 -40C2 -8 8 -2 40 0C8 2 2 8 0 40C-2 8 -8 2 -40 0C-8 -2 -2 -8 0 -40Z';
add('star', [-45, -45, 90, 90], `<defs>${radial('star-glow', [0, 0, 44], [0, '#fff', 0.7], [0.4, '#cfe4ff', 0.2], [1, '#cfe4ff', 0])}</defs><circle r="44" fill="url(#star-glow)"/><path d="${star}" fill="#fff"/>`);

/** Clouds that join up with themselves on every side. */
function nebula(id, w, h, clouds, seed) {
  const defs = clouds.map(([, , , , colour, alpha], i) => `<radialGradient id="${id}-${i}">${stops([[0, colour, alpha], [0.5, colour, alpha * 0.45], [1, colour, 0]])}</radialGradient>`).join('');
  const all = clouds.map(([x, y, rx, ry], i) => [-w, 0, w].flatMap((dx) => [-h, 0, h].map((dy) => [x + dx, y + dy]))
    .filter(([cx, cy]) => cx + rx > 0 && cx - rx < w && cy + ry > 0 && cy - ry < h)
    .map(([cx, cy]) => `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${rx}" ry="${ry}" fill="url(#${id}-${i})"/>`).join('')).join('');
  return `<defs>${defs}<filter id="${id}-wisps" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency=".0038 .0031" numOctaves="5" seed="${seed}" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 2.6 1.6 0 0 -1.45"/>
<feComposite in="SourceGraphic" operator="in"/></filter></defs><g filter="url(#${id}-wisps)">${all}</g>`;
}
add('nebula-far', [0, 0, 1580, 2270], nebula('nebula-far', 1580, 2270, [
  [300, 500, 900, 620, '#2a3fa8', 0.75], [1300, 1100, 800, 700, '#5a2a9c', 0.8], [500, 1800, 900, 640, '#23509c', 0.7], [1200, 100, 700, 420, '#3a2a8c', 0.6],
], 4));
add('nebula-near', [0, 0, 1580, 2270], nebula('nebula-near', 1580, 2270, [
  [1250, 700, 560, 420, '#a03aa8', 0.6], [250, 1300, 620, 440, '#2f7fc8', 0.55], [1000, 1950, 560, 380, '#7a35b8', 0.6],
], 19));

// ---- the name ----

const LETTERS = {
  R: 'M0 100V0H46L60 14V46L50 58 62 100H40L31 62H21V100ZM21 18V44H36L39 41V21L36 18Z',
  O: 'M14 0H46L60 14V86L46 100H14L0 86V14ZM21 20V80H39V20Z',
  C: 'M14 0H46L60 14V36H39V20H21V80H39V64H60V86L46 100H14L0 86V14Z',
  K: 'M0 0H21V38L38 0H61L42 48 63 100H40L26 62 21 70V100H0Z',
  E: 'M0 0H54V20H21V40H48V59H21V80H54V100H0Z',
  T: 'M0 0H58V20H40V100H18V20H0Z',
  B: 'M0 0H46L59 13V38L50 49 60 60V87L47 100H0ZM21 18V40H35L38 37V21L35 18ZM21 58V82H36L39 79V61L36 58Z',
  L: 'M0 0H21V80H52V100H0Z',
  A: 'M18 0H44L62 100H41L38 80H24L21 100H0ZM27 62H35L31 30Z',
  S: 'M13 0H46L59 13V33H38V19H21V39L47 41 59 53V87L46 100H13L0 87V66H21V81H38V60L12 57 0 45V13Z',
};
const WIDE = { E: 54, T: 58, L: 52, K: 63, R: 62, A: 62, B: 60, O: 60, C: 60, S: 59 };
let x = 0;
const word = (text) => [...text].map((c) => { const g = `<path d="${LETTERS[c]}" transform="translate(${x} 0)"/>`; x += WIDE[c] + 9; return g; }).join('');
const rocketWord = word('ROCKET');
x += 26;
const blasterWord = word('BLASTER'), long = x - 9;
add('logo', [-48, -34, long + 92, 176], `<defs><g id="logo-a" fill-rule="evenodd">${rocketWord}</g><g id="logo-b" fill-rule="evenodd">${blasterWord}</g>
${linear('logo-ice', [0, 0, 0, 100], [0, '#e6fcff'], [0.46, '#7fe3ff'], [0.5, '#45bdec'], [1, '#2b8fd0'])}${linear('logo-fire', [0, 0, 0, 100], [0, '#fff0b8'], [0.46, '#ffc24d'], [0.5, '#ff9f2e'], [1, '#f0701c'])}${blur('logo-glow', 9)}</defs>
<g transform="translate(17 0) skewX(-10)" stroke-linejoin="round"><g fill="#3fc4ff" stroke="#3fc4ff" stroke-width="26" opacity=".75" filter="url(#logo-glow)"><use href="#logo-a"/><use href="#logo-b"/></g>
<g fill="#0b1a38" stroke="#0b1a38" stroke-width="24"><use href="#logo-a" y="9"/><use href="#logo-b" y="9"/><use href="#logo-a"/><use href="#logo-b"/></g>
<g fill="#1f4f8a" stroke="#1f4f8a" stroke-width="9"><use href="#logo-a" y="5"/><use href="#logo-b" y="5"/></g>
<use href="#logo-a" fill="url(#logo-ice)"/><use href="#logo-b" fill="url(#logo-fire)"/>
<g fill="none" stroke="#fff" stroke-width="2.5" opacity=".75"><use href="#logo-a"/><use href="#logo-b"/></g></g>`);

// ---- the cover, made from the parts ----

const sr = random(3);
const put = (name, px, py, scale, turn = 0, more = '') => `<g transform="translate(${px} ${py}) rotate(${turn}) scale(${scale})"${more}>${parts[name].body}</g>`;
// Two copies of a part share their gradients, which is fine because they are the same.
add('cover', [0, 0, 1200, 834], `<defs>${radial('cover-light', [840, 290, 520], [0, '#7b4fd0', 0.55], [1, '#7b4fd0', 0])}${radial('cover-beam', [840, 290, 400], [0.4, '#b6ff6b', 0.6], [1, '#b6ff6b', 0])}</defs>
<rect width="1200" height="834" fill="#070a1c"/><g transform="translate(0 -300) scale(.76)">${parts['nebula-far'].body}</g><g transform="translate(0 -500) scale(.76)">${parts['nebula-near'].body}</g><rect width="1200" height="834" fill="url(#cover-light)"/>
<g fill="#dbe7ff">${many(150, () => `<circle cx="${n(sr(0, 1200))}" cy="${n(sr(0, 834))}" r="${n(sr(0.6, 2))}" opacity="${n(sr(0.3, 1))}"/>`)}</g>
${[[110, 300], [520, 90], [620, 740], [1130, 520], [330, 560], [1060, 60]].map(([a, b], i) => put('star', a, b, [0.4, 0.55, 0.35][i % 3])).join('')}
${put('asteroid-large-1', 190, 180, 0.95, 10)}${put('asteroid-small-1', 90, 440, 0.8, 30)}${put('asteroid-small-2', 400, 90, 0.6, 80)}${put('asteroid-large-3', 1110, 730, 1.1, 60)}${put('asteroid-small-3', 640, 640, 0.95, 10)}${put('asteroid-small-4', 760, 720, 0.6, 140)}${put('asteroid-small-2', 1140, 330, 0.7, 200)}
<path d="${poly([[840, 290], [440, 420], [560, 610]])}" fill="url(#cover-beam)"/>
${put('station-body', 840, 290, 1.12)}${put('station-core', 840, 290, 1.12, 15)}${put('station-ring', 840, 290, 1.12, -122)}
${put('drone', 480, 230, 1.15, 150)}${put('drone', 600, 120, 0.8, 165)}${put('drone', 1110, 170, 0.95, 215)}
${put('flame-1', 176, 737, 1.8, 57)}${put('rocket', 330, 640, 1.2, 57)}${put('shot', 610, 455, 1.5, 57)}${put('shot', 700, 390, 1.5, 57)}${put('explosion-3', 742, 345, 0.4)}
${put('turret-base', 1085, 690, 0.8, -20)}${put('turret-barrel', 1085, 690, 0.8, -50)}${put('enemy-shot', 985, 610, 0.8)}`);

mkdirSync(TO, { recursive: true });
let total = 0;
for (const [name, { box, body }] of Object.entries(parts)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}">\n${body}\n</svg>\n`;
  total += svg.length;
  writeFileSync(`${TO}${name}.svg`, svg);
}
console.log(`${Object.keys(parts).length} pictures, ${Math.round(total / 1024)} KB`);
