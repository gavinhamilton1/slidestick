import { expect, test, type Page } from '@playwright/test';
import type { DuelWorld } from '../../src/duel/world';

declare global { interface Window { duelWorld: DuelWorld } }

test.use({ hasTouch: true, viewport: { width: 820, height: 1180 } });

/** Finger positions in px. Upper case is the hand at the bottom, lower case the one at the top. */
const POINTS: Record<string, [number, number]> = {
  T: [235, 1050], M: [460, 680], R: [575, 740], I: [340, 720],
  t: [585, 130], m: [360, 500], r: [245, 440], i: [480, 460],
};

async function send(page: Page, type: 'touchstart' | 'touchend', down: string): Promise<void> {
  await page.evaluate(({ type, down, POINTS }) => {
    const w = window as unknown as { was?: string };
    const before = w.was ?? '';
    w.was = down;
    const target = document.querySelector('.surface')!;
    const touch = (k: string) => new Touch({
      identifier: k.charCodeAt(0), target, clientX: POINTS[k]![0], clientY: POINTS[k]![1],
    });
    const active = [...down].map(touch);
    const changed = (type === 'touchstart' ? [...down].filter((k) => !before.includes(k))
      : [...before].filter((k) => !down.includes(k))).map(touch);
    target.dispatchEvent(new TouchEvent(type, {
      cancelable: true, bubbles: true, touches: active, targetTouches: active, changedTouches: changed,
    }));
  }, { type, down, POINTS });
}

test('fingers can be chosen in the settings and play Rocket Blaster', async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
  await page.goto('/play/?sim=0&debug=1');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Fingers' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('link', { name: 'Play Rocket Blaster' }).click();
  await expect(page.getByRole('heading', { name: 'Place your fingers' })).toBeVisible();
  const stage = page.locator('.play');
  await send(page, 'touchstart', 'TMR');
  await expect(stage).toHaveAttribute('data-phase', 'playing', { timeout: 6000 });
  const fired = () => page.evaluate(() =>
    (window as unknown as { rocketWorld: { shots: { active: boolean }[] } })
      .rocketWorld.shots.filter((s) => s.active).length);
  expect(await fired()).toBe(0);
  await send(page, 'touchstart', 'TMRI');
  await expect.poll(fired).toBe(1);
  await send(page, 'touchend', '');
  await expect(stage).toHaveAttribute('data-phase', 'paused');
  await page.goto('/play/?sim=0');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('button', { name: 'Fingers' })).toHaveAttribute('aria-pressed', 'true');
});

test('two hands play Puck Duel', async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
  await page.goto('/play/?sim=0&debug=1');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Fingers' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('link', { name: 'Play Puck Duel' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await send(page, 'touchstart', 'TMR');
  await expect(page.getByText('Waiting for Orange')).toBeVisible();
  await send(page, 'touchstart', 'TMRtmr');
  const stage = page.locator('.duel');
  await expect(stage).toHaveAttribute('data-phase', 'playing', { timeout: 6000 });
  const players = () => page.evaluate(() =>
    window.duelWorld.players.map((p) => ({ puck: p.puck.active, locked: p.locked })));
  await send(page, 'touchstart', 'TMRtmrIi');
  expect((await players()).map((p) => p.puck)).toEqual([true, true]);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await send(page, 'touchend', 'TMRI');
  await expect.poll(async () => (await players()).map((p) => p.locked)).toEqual([false, true]);
});
