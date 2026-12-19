import { expect, test, type Page } from '@playwright/test';
import type { DuelWorld } from '../../src/duel/world';

declare global { interface Window { duelWorld: DuelWorld } }

const phase = (page: Page, name: string) =>
  expect(page.locator('.duel')).toHaveAttribute('data-phase', name, { timeout: 6000 });

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => { throw e; });
});

test('two people on one keyboard: score, freeze, win, and play again', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/play/?sim=1&debug=1');
  await page.getByRole('button', { name: 'Play Puck Duel' }).click();
  // The spec's defaults.
  const group = (name: string) => page.getByRole('group', { name });
  await expect(group('First to').getByRole('button', { name: '3' })).toHaveAttribute('aria-pressed', 'true');
  await expect(group('Minutes').getByRole('button', { name: '2' })).toHaveAttribute('aria-pressed', 'true');
  await group('Opponent').getByRole('button', { name: 'Person' }).click();
  await group('First to').getByRole('button', { name: '1' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await phase(page, 'countdown');
  await page.mouse.move(230, 410);
  await phase(page, 'playing');

  // Orange lifts off, is frozen for 3 seconds, and comes back.
  const orange = () => page.evaluate(() => {
    const p = window.duelWorld.players[1];
    return { locked: p.locked, y: p.y, heading: p.heading };
  });
  await page.keyboard.press('p');
  await expect.poll(async () => (await orange()).locked).toBe(true);
  await page.keyboard.press('p');
  await page.waitForTimeout(1500);
  expect((await orange()).locked).toBe(true);
  await expect.poll(async () => (await orange()).locked, { timeout: 3000 }).toBe(false);

  const before = (await orange()).y;
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowUp');
  expect((await orange()).y).toBeLessThan(before - 20);
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowDown');

  await page.mouse.move(230, 410);
  await page.keyboard.press('Space');
  await phase(page, 'over');
  await expect(page.locator('.duel')).toHaveAttribute('data-score', '1-0');
  await expect(page.getByRole('heading', { name: 'Blue wins' })).toBeVisible();
  await page.getByRole('button', { name: 'Play again' }).click();
  await phase(page, 'countdown');
});

test('the tie-break decides a level match, and choices are remembered', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1#duel');
  await page.getByRole('group', { name: 'Minutes' }).getByRole('button', { name: '5' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await phase(page, 'playing');
  await page.evaluate(() => {
    const w = window.duelWorld;
    w.players[0].exposure = 60;
    w.players[1].exposure = 20;
    w.clock = 0.1;
  });
  await expect(page.getByRole('heading', { name: 'Blue wins' })).toBeVisible();
  await expect(page.getByText('Tie-break: faced forward for')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Minutes' }).getByRole('button', { name: '5' }))
    .toHaveAttribute('aria-pressed', 'true');
});

test('alone against the computer, letting go for long enough pauses the match', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1#duel');
  await page.getByRole('button', { name: 'Start' }).click();
  await phase(page, 'playing');
  await page.keyboard.press('l');
  await phase(page, 'waiting');
  const clock = await page.evaluate(() => window.duelWorld.clock);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.duelWorld.clock)).toBe(clock);
  await page.keyboard.press('l');
  await phase(page, 'playing');
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test('two Slidesticks are tracked at once, with ten touches down', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('rocket-blaster.scale.touch.slidestick', '5'));
    await page.goto('/play/?debug=1#duel');
    await page.getByRole('button', { name: 'Start' }).click();
    await phase(page, 'waiting');
    const send = (type: string, down: string[]) => page.evaluate(({ type, down }) => {
      const pads = [[-13, 0], [4.4, -13.1], [4.4, 13.1], [0, 0], [17.2, 0]];
      const target = document.querySelector('.surface')!;
      const w = window as unknown as { was?: string[] };
      const before = w.was ?? [];
      w.was = down;
      // "L3" is pad 3 of the left piece. The right one faces the other way.
      const touch = (p: string) => {
        const [x, y] = pads[Number(p[1])]!;
        const s = p[0] === 'L' ? 1 : -1;
        return new Touch({
          identifier: Number(p[1]) + (s === 1 ? 0 : 10), target,
          clientX: (s === 1 ? 250 : 930) + s * x! * 5, clientY: 400 + s * y! * 5,
        });
      };
      const active = down.map(touch);
      const changed = (type === 'touchstart' ? down.filter((p) => !before.includes(p))
        : before.filter((p) => !down.includes(p))).map(touch);
      target.dispatchEvent(new TouchEvent(type, {
        cancelable: true, bubbles: true, touches: active, targetTouches: active, changedTouches: changed,
      }));
    }, { type, down });
    const left = ['L0', 'L1', 'L2', 'L3'], right = ['R0', 'R1', 'R2', 'R3'];
    await send('touchstart', left);
    await expect(page.getByText('Waiting for Orange')).toBeVisible();
    await send('touchstart', [...left, ...right]);
    await phase(page, 'playing');
    await send('touchstart', [...left, ...right, 'L4', 'R4']);
    expect(await page.evaluate(() => window.duelWorld.players.map((p) => p.puck.active))).toEqual([true, true]);
    await send('touchend', [...left, 'L4']);
    await expect.poll(() => page.evaluate(() => window.duelWorld.players.map((p) => p.locked)))
      .toEqual([false, true]);
  });
});
