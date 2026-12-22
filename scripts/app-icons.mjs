// Draws the app icons in public/icons from the mascot. Run it with: node scripts/app-icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const mascot = `data:image/svg+xml;base64,${readFileSync('site/img/mascot.svg').toString('base64')}`;
const browser = await chromium.launch({ channel: 'chrome' });
// How wide the mascot is, as a part of the icon. Android can crop a maskable one to a circle.
for (const [name, size, width] of [['icon-192', 192, 0.86], ['icon-512', 512, 0.86], ['icon-maskable-512', 512, 0.66], ['apple-touch-icon', 180, 0.8]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;height:100vh;display:grid;place-items:center;background:radial-gradient(#26357c,#10123d 75%)"><img src="${mascot}" style="width:${width * 100}%"></body>`);
  await page.locator('img').evaluate((img) => img.decode());
  await page.screenshot({ path: `public/icons/${name}.png` });
  await page.close();
}
await browser.close();
