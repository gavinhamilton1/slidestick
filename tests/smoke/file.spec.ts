import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

test('the built page runs from disk, without a server', async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(`${pathToFileURL('dist/play/index.html').href}?sim=1`);
  // Portal Clash can't run from disk, so it isn't offered.
  await expect(page.getByRole('link', { name: 'Play Portal Clash' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Play Puck Duel' }).click();
  await page.getByRole('group', { name: 'Minutes' }).getByRole('button', { name: '5' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.duel')).toHaveAttribute('data-phase', 'playing', { timeout: 6000 });
  // Choices are still remembered, and nothing else is fetched.
  await page.reload();
  await expect(page.getByRole('group', { name: 'Minutes' }).getByRole('button', { name: '5' }))
    .toHaveAttribute('aria-pressed', 'true');
  expect(requests.filter((u) => !u.startsWith('data:') && !u.includes('dist/play/index.html'))).toEqual([]);
});
