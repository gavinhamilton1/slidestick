import { expect, test } from '@playwright/test';

test('three pieces are told apart, and a released one stays where it was', async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
  await page.goto('/play/?sim=1#lab');
  await page.getByRole('button', { name: 'Piece identifier' }).click();
  await page.getByRole('button', { name: 'Slidesticks' }).click();
  const row = (n: number) => page.locator('.pieces li').nth(n - 1);
  for (const n of [1, 2, 3]) await expect(row(n)).toContainText(`Piece ${n}Held, facing 0°`);

  await page.keyboard.press('2');
  await page.mouse.move(430, 250);
  await page.mouse.wheel(0, 360);
  await expect(row(2)).toContainText(/facing (89|90|91)°/);
  await expect(row(1)).toContainText('facing 0°');
  await page.keyboard.down('Space');
  await expect(row(2)).toContainText('Trigger pressed');
  await page.keyboard.up('Space');
  await page.waitForTimeout(100);

  await page.keyboard.press('r');
  await expect(row(2)).toContainText('Let go, left here');
  await page.keyboard.press('3');
  await page.keyboard.press('l');
  await expect(row(3)).toContainText('Lifted off');
  await expect(row(1)).toContainText('Held');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pieces.png` });
  await page.keyboard.press('l');
  await expect(row(3)).toContainText('Held');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('link', { name: 'Play Rocket Blaster' })).toBeVisible();
});

test('the eight board game bases are named, and stay where they are left', async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
  await page.goto('/play/?sim=1#lab');
  await page.getByRole('button', { name: 'Piece identifier' }).click();
  const row = (n: number) => page.locator('.pieces li').nth(n - 1);
  const names = ['A1 Flyer', 'A2 Attacker', 'A3 Scout', 'A4 Defender', 'B1 Flyer', 'B2 Attacker', 'B3 Scout', 'B4 Defender'];
  await expect(row(1)).toContainText('A1 FlyerA squadHeld');
  for (let n = 2; n <= 8; n++) {
    await page.keyboard.press(String(n));
    await expect(row(n)).toContainText(`${names[n - 1]}${n > 4 ? 'B' : 'A'} squadHeld, 0.0 mm out`);
    await expect(row(n - 1)).toContainText('Let go, left here');
  }
  await expect(page.locator('.pieces li[data-status="RELEASED"]')).toHaveCount(7);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/board.png` });
  await page.keyboard.press('l');
  await expect(row(8)).toContainText('Lifted off');
  await page.keyboard.press('1');
  await expect(row(1)).toContainText('Held');
});
