import { expect, test } from '@playwright/test';

for (const [hash, name] of [['play', 'Rocket Blaster'], ['duel', 'Puck Duel'], ['ember', 'Ember'], ['bedrock', 'Bedrock'], ['showdown', 'Showdown']]) {
  test(`the cursor stays visible in ${name}`, async ({ page }) => {
    await page.goto(`/play/?sim=1#${hash}`);
    const stage = page.locator('.play'), board = stage.locator('canvas.surface');
    await expect(board).toBeVisible();
    // Whatever the game is doing, so the check doesn't depend on getting that far.
    for (const phase of ['countdown', 'playing']) {
      const cursor = await stage.evaluate((el, p) => {
        (el as HTMLElement).dataset.phase = p;
        return getComputedStyle(el.querySelector('canvas')!).cursor;
      }, phase);
      expect(cursor).toBe('default');
    }
  });
}
