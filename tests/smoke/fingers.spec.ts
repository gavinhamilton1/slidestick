import { expect, test, type Page } from '@playwright/test';
import type { DuelWorld } from '../../src/duel/world';

declare global { interface Window { duelWorld: DuelWorld } }

test.use({ hasTouch: true });

/** Finger positions in px. Upper case is the left hand, lower case the right. */
const POINTS: Record<string, [number, number]> = {
  T: [130, 235], M: [500, 460], R: [440, 575], I: [460, 340],
  t: [1050, 585], m: [680, 360], r: [740, 245], i: [720, 480],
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

test('fingers can be chosen in setup and play Rocket Blaster', async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
  await page.goto('/play/?sim=0&debug=1');
  await page.getByRole('button', { name: 'Play Rocket Blaster' }).click();
  await page.getByRole('button', { name: 'use my fingers' }).click();
  // Chrome on a Mac looks like an iPad, which has gestures to turn off.
  const done = page.getByRole('button', { name: 'Done' });
  if (await done.isVisible()) await done.click();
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
  await expect(page.getByRole('button', { name: 'Fingers' })).toHaveAttribute('aria-pressed', 'true');
});

test('two hands play Puck Duel', async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
  await page.goto('/play/?sim=0&debug=1');
  await page.getByRole('button', { name: 'Fingers' }).click();
  await page.getByRole('button', { name: 'Play Puck Duel' }).click();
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
