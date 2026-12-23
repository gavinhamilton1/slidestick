// Draws the magic and military champions, their portraits and their shots, in both colours.
// They are 3D models made in code, posed like the printed figures and painted to match the
// other artwork. Only this script needs three.js, so the project doesn't depend on it:
//   npm install --no-save three
//   node scripts/champions/render.mjs            (or only some: ... render.mjs phoenix face-jet)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const HERE = new URL('.', import.meta.url).pathname, THREE = process.env.THREE ?? 'node_modules/three', TO = 'src/clash/art/';
const views = JSON.parse(readFileSync(`${HERE}views.json`, 'utf8'));
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(views);
const page = '<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>';

mkdirSync(TO, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
let total = 0;
async function draw([name, team]) {
  const p = await browser.newPage();
  p.on('pageerror', (e) => { throw e; });
  await p.route('http://art/**', (r) => {
    const { pathname } = new URL(r.request().url());
    if (pathname === '/') return r.fulfill({ contentType: 'text/html', body: page });
    const file = pathname.startsWith('/three/') ? THREE + pathname.slice(6) : HERE + pathname.slice(1);
    return r.fulfill({ contentType: 'text/javascript', body: readFileSync(file) });
  });
  await p.goto('http://art/');
  const { file, ...view } = views[name];
  const [data, marks] = await p.evaluate(async ({ file, model, view }) => {
    const [kit, models] = await Promise.all([import('/kit.js'), import(`/${file}.js`)]);
    const canvas = kit.paint(models[model], view);
    return [canvas.toDataURL('image/webp', 0.88).split(',')[1], canvas.marks];
  }, { file, model: name.replace('face-', ''), view: { ...view, team } });
  const out = Buffer.from(data, 'base64');
  total += out.length;
  writeFileSync(`${TO}${name}-${team}.webp`, out);
  // Where the parts of each champion are in its picture, for puppet.ts.
  if (team === 'teal' && Object.keys(marks).length) console.log(name, JSON.stringify(marks));
  await p.close();
}
const jobs = names.flatMap((n) => [[n, 'teal'], [n, 'orange']]);
for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map(draw));
await browser.close();
console.log(`${jobs.length} pictures, ${Math.round(total / 1024)} KB`);
