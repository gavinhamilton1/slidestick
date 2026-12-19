import { expect, test, type Page } from '@playwright/test';
import type { World } from '../../src/game/world';

declare global { interface Window { rocketWorld: World } }

const phase = (page: Page, name: string) =>
  expect(page.locator('.play')).toHaveAttribute('data-phase', name, { timeout: 5000 });

/** Move beside the nearest target, on its left, and fire to the right. */
async function shootNearest(page: Page): Promise<void> {
  const at = await page.evaluate(() => {
    const w = window.rocketWorld;
    const e = w.enemies.find((o) => o.entered && o.x > 80);
    const box = document.querySelector('.surface')!.getBoundingClientRect();
    const s = box.width / w.width;
    return e ? { x: (e.x - 50) * s, y: (e.y + e.vy * 0.15) * s } : null;
  });
  if (!at) return;
  await page.mouse.move(at.x, at.y);
  await page.keyboard.press('Space');
}

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => { throw e; });
});

test('first run: setup, then play, destroy a target, lift and place', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/play/?sim=1&debug=1');
  await page.getByRole('button', { name: 'Play Rocket Blaster' }).click();
  await expect(page.getByRole('heading', { name: 'Try the controls' })).toBeVisible();
  await page.mouse.move(200, 200);
  await page.mouse.move(500, 400, { steps: 10 });
  await page.keyboard.down('e');
  await page.waitForTimeout(700);
  await page.keyboard.up('e');
  await page.keyboard.press('Space');
  await page.keyboard.press('l');
  await expect(page.locator('.skills .done')).toHaveCount(4);
  await page.getByRole('button', { name: 'Play', exact: true }).click();

  await phase(page, 'countdown');
  await phase(page, 'playing');
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.rocketWorld.fired)).toBe(1);

  await expect.poll(async () => {
    await shootNearest(page);
    return Number(await page.locator('.play').getAttribute('data-score'));
  }, { timeout: 20_000, intervals: [150] }).toBeGreaterThan(0);

  await page.keyboard.press('r');
  await phase(page, 'slow');
  await page.keyboard.press('r');
  await phase(page, 'playing');
  await page.keyboard.press('l');
  await phase(page, 'paused');
  await expect(page.getByRole('heading', { name: 'Place your Slidestick' })).toBeVisible();
  const frozen = await page.evaluate(() => window.rocketWorld.time);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.rocketWorld.time)).toBe(frozen);
  await page.keyboard.press('l');
  await phase(page, 'playing');
});

test('losing and winning both lead to another game', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1#play');
  await phase(page, 'playing');
  await page.evaluate(() => {
    const w = window.rocketWorld;
    w.shields = 1;
    w.enemyShots[0]!.active = true;
    Object.assign(w.enemyShots[0]!, {
      x: w.rocket.x, y: w.rocket.y, px: w.rocket.x, py: w.rocket.y, vx: 0, vy: 0,
    });
  });
  await expect(page.getByRole('heading', { name: 'Rocket destroyed' })).toBeVisible();
  await page.getByRole('button', { name: 'Play again' }).click();
  await phase(page, 'playing');

  await page.evaluate(() => {
    const w = window.rocketWorld;
    w.score = 1234;
    w.wave = w.level.waves.length - 1;
    w.entries = [];
    w.enemies = [];
  });
  await expect(page.getByRole('heading', { name: 'Station destroyed' })).toBeVisible();
  await expect(page.getByText('A new best score')).toBeVisible();
  await page.getByRole('button', { name: 'Quit' }).click();
  await expect(page.getByText('Best score 1,234')).toBeVisible();
});
