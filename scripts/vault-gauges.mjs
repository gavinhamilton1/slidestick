// Draws the vault gauges for Portal Clash, with one part for each hit it takes to fill.
// Run it after changing `vault` in src/config.ts, then turn them into pictures:
//   node scripts/vault-gauges.mjs && node scripts/clash-art.mjs energy
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const TO = 'assets/showdown/gauges/';
const parts = Number(readFileSync('src/config.ts', 'utf8').match(/^ {2}vault: (\d+)/m)[1]);
// The row of parts. scene.ts uses the same numbers to send the energy to the right one.
const LEFT = 88, WIDTH = 876, GAP = 10, pitch = WIDTH / parts, wide = pitch - GAP;
const COLOURS = {
  teal: { glow: '#7ff0f5', lit: '#35b6c9', main: '#4fd0de', pale: '#e9feff', light: '#8ff1f4', dark: '#2ba3b8', deep: '#1d7f96' },
  orange: { glow: '#ffb457', lit: '#f08a24', main: '#ffab45', pale: '#fff6dc', light: '#ffd68a', dark: '#e07d1e', deep: '#b45c12' },
};
const n = (v) => Number(v.toFixed(1));

// One crystal, drawn round the middle of its part.
const crystal = (c) => `<path d="M0 -65L54.4 -37 51.7 36 0 65.2 -51.7 36 -54.4 -37z" fill="${c.main}" stroke="${c.pale}" stroke-width="4" stroke-linejoin="round"/>`
  + `<path d="M0 -65L-54.4 -37 -16.3 -23z" fill="${c.pale}"/><path d="M0 -65L54.4 -37 19 -28.6 -16.3 -23z" fill="${c.light}"/>`
  + `<path d="M-54.4 -37L-16.3 -23 -21.8 30 -51.7 36z" fill="${c.light}"/><path d="M19 -28.6L54.4 -37 51.7 36 24.5 22z" fill="${c.dark}"/>`
  + `<path d="M-21.8 30L24.5 22 51.7 36 0 65.2z" fill="${c.deep}"/><path d="M-21.8 30L0 65.2 -51.7 36z" fill="${c.dark}"/>`
  + `<path d="M-8.2 -11.8L5.4 -14.6 -5.4 16.2z" fill="${c.pale}" opacity=".9"/>`;

function gauge(name, filled) {
  const c = COLOURS[name], squash = Math.min(1, (wide - 8) / 116);
  const cells = Array.from({ length: parts }, (_, i) => {
    const x = LEFT + i * pitch, middle = x + wide / 2;
    const inside = i < filled
      ? `<g class="lit"><rect x="${n(x + 2)}" y="72" width="${n(wide - 4)}" height="136" rx="10" fill="${c.lit}" opacity=".45"/><g transform="translate(${n(middle)} 140.6) scale(${n(squash * 100) / 100} ${n(Math.min(1, squash * 1.4) * 100) / 100})">${crystal(c)}</g></g>`
      : `<path d="M${n(middle - wide / 4)} 86.8H${n(middle + wide / 4)}" stroke="#3a4961" stroke-width="5" stroke-linecap="round"/>`;
    return `<g id="energy-${i + 1}"><rect x="${n(x)}" y="70" width="${n(wide)}" height="140" rx="12" fill="#121a29" stroke="#2e3b50" stroke-width="5"/>${inside}</g>`;
  }).join('');
  const bolts = [[68, 44], [978, 44], [68, 236], [978, 236]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#3f4c58"/>`).join('');
  const glow = filled ? `<rect x="${LEFT}" y="70" width="${n(filled * pitch - GAP)}" height="140" rx="20" fill="${c.glow}" opacity=".35" filter="url(#g)"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1046 280"><title>${name[0].toUpperCase()}${name.slice(1)} vault energy, ${filled} of ${parts}</title>`
    + '<defs><filter id="g" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="14"/></filter></defs>'
    + '<g stroke="#10123e" stroke-width="12" stroke-linejoin="round"><rect x="14" y="84" width="60" height="112" rx="18" fill="#6e7d8b"/><rect x="972" y="84" width="60" height="112" rx="18" fill="#6e7d8b"/><rect x="44" y="24" width="958" height="232" rx="46" fill="#8696a4"/></g>'
    + '<rect x="60" y="38" width="926" height="22" rx="11" fill="#c8d5de" opacity=".8"/><rect x="60" y="222" width="926" height="20" rx="10" fill="#55636f"/><rect x="74" y="58" width="898" height="164" rx="24" fill="#0b111d" stroke="#3b4857" stroke-width="7"/>'
    + `${bolts}${glow}${cells}</svg>\n`;
}

// Leave none behind from a bigger vault.
for (const dir of [TO, 'src/clash/art/']) for (const f of readdirSync(dir)) {
  const m = f.match(/^energy-(?:teal|orange)-(\d+)\.(?:svg|webp)$/);
  if (m && Number(m[1]) > parts) rmSync(dir + f);
}
for (const name of Object.keys(COLOURS)) for (let i = 0; i <= parts; i++) writeFileSync(`${TO}energy-${name}-${i}.svg`, gauge(name, i));
console.log(`2 gauges of ${parts} parts`);
