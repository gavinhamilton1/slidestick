import { expect, test, type Page } from '@playwright/test';
import type { EmberWorld } from '../../src/ember/world';

declare global { interface Window { emberWorld: EmberWorld } }

const says = (page: Page) => page.locator('.turn-bar p');
const stage = (page: Page) => page.locator('.ember');
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ember-${name}.png` });
};

/** Where a place on the board is on the page, and how many px there are to a mm. */
const layout = (page: Page) => page.evaluate(() => {
  const box = document.querySelector('.surface')!.getBoundingClientRect();
  const { pieces } = window.emberWorld.state;
  return {
    left: box.left, top: box.top, scale: box.width / window.emberWorld.width,
    pieces: pieces.map(({ x, y, out }) => ({ x, y, out })),
  };
});

async function slide(page: Page, id: number, dx: number, dy: number, drop = true): Promise<void> {
  const { left, top, scale, pieces } = await layout(page);
  const p = pieces[id]!;
  await page.mouse.move(left + p.x * scale, top + p.y * scale);
  await page.mouse.down();
  await page.mouse.move(left + (p.x + dx) * scale, top + (p.y + dy) * scale, { steps: 6 });
  if (drop) await page.mouse.up();
}

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

test('two people: move, undo, fight, and bring the ember home', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1');
  await page.getByRole('button', { name: 'Play Ember' }).click();
  await shot(page, 'menu');
  await page.getByRole('group', { name: 'Opponent' }).getByRole('button', { name: 'Person' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(says(page)).toHaveText('1 move left.');

  await slide(page, 3, 60, 0, false);
  await shot(page, 'reach');
  await page.mouse.up();
  await expect(says(page)).toContainText('No moves left');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(says(page)).toHaveText('1 move left.');
  await slide(page, 0, 60, 10);
  await shot(page, 'fire');
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(stage(page)).toHaveAttribute('data-turn', '1');
  // It isn't Teal's turn, so their pieces don't move.
  await slide(page, 2, 40, 0);
  await expect(says(page)).toHaveText('2 moves left.');
  await page.getByRole('button', { name: 'End turn' }).click();

  await page.evaluate(() => {
    const { pieces, ember } = window.emberWorld.state;
    ember.carrier = 7;
    Object.assign(pieces[1]!, { x: 90, y: 30 });
    Object.assign(pieces[3]!, { x: 70, y: 110 });
    Object.assign(pieces[7]!, { x: 130, y: 55 });
  });
  await page.waitForTimeout(600);
  await slide(page, 3, 45, -25, false);
  await page.waitForTimeout(100);
  await shot(page, 'fight');
  await page.mouse.up();
  await expect(says(page)).toContainText('The Orange Hero is knocked out.');

  await page.evaluate(() => {
    const { state } = window.emberWorld;
    Object.assign(state.pieces[2]!, { x: 62, y: 70 });
    state.ember.carrier = 2;
  });
  await page.waitForTimeout(400);
  await slide(page, 2, -35, 0);
  await expect(page.getByRole('heading', { name: 'Teal wins' })).toBeVisible({ timeout: 5000 });
  await shot(page, 'won');
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(says(page)).toHaveText('1 move left.');
});

test('the computer takes its turn', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1#ember');
  await page.getByRole('button', { name: 'Start' }).click();
  await slide(page, 2, 45, 0);
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(stage(page)).toHaveAttribute('data-turn', '1');
  await expect(page.getByRole('button', { name: 'End turn' })).toBeDisabled();
  await expect(stage(page)).toHaveAttribute('data-turn', '0', { timeout: 15_000 });
  const moved = await page.evaluate(() => window.emberWorld.state.pieces.slice(4).filter((p) => p.x < 200).length);
  expect(moved).toBeGreaterThan(0);
  await shot(page, 'computer');
});

test.describe('touch', () => {
  test.use({ hasTouch: true });

  test('real pieces and fingers both move, and a dragon can be lifted over', async ({ page }) => {
    await page.goto('/play/?sim=0&debug=1#ember');
    await page.getByRole('button', { name: 'Start' }).click();
    const scale = await page.evaluate(() => document.querySelector('.surface')!.clientWidth / window.emberWorld.width);
    // Base 1, the dragon, then base 2, the guard.
    const BASES = [[[-0.68, 14.98], [-13.43, -6.67], [13.91, -5.62], [0, 0]], [[-1.2, 11.94], [-8.29, -8.68], [10.97, -4.87], [0, 0]]];
    let nextId = 0;
    const send = (type: string, pads: number[][], first: number) => page.evaluate(({ type, pads, first }) => {
      const target = document.querySelector('.surface')!;
      const box = target.getBoundingClientRect();
      const touches = pads.map(([x, y], i) => new Touch({
        identifier: first + i, target, clientX: box.left + x!, clientY: box.top + y!,
      }));
      const ended = type === 'touchend';
      target.dispatchEvent(new TouchEvent(type, {
        cancelable: true, bubbles: true, touches: ended ? [] : touches,
        targetTouches: ended ? [] : touches, changedTouches: touches,
      }));
    }, { type, pads, first });
    const pads = (base: number, x: number, y: number) => BASES[base]!.map(([px, py]) => [(x + px!) * scale, (y + py!) * scale]);
    const place = (id: number) => page.evaluate((i) => ({ ...window.emberWorld.state.pieces[i]! }), id);

    // Hold the dragon, lift it with the pillar leaving last, and land it somewhere else.
    const from = await place(0);
    await send('touchstart', pads(0, from.x, from.y), nextId);
    await page.waitForTimeout(250);
    await page.evaluate(({ xs, first }) => {
      const target = document.querySelector('.surface')!;
      const box = target.getBoundingClientRect();
      const all = xs.map(([x, y], i) => new Touch({ identifier: first + i, target, clientX: box.left + x!, clientY: box.top + y! }));
      const left = [all[3]!];
      target.dispatchEvent(new TouchEvent('touchend', { cancelable: true, bubbles: true, touches: left, targetTouches: left, changedTouches: all.slice(0, 3) }));
    }, { xs: pads(0, from.x, from.y), first: nextId });
    await page.waitForTimeout(60);
    await send('touchend', [pads(0, from.x, from.y)[3]!], nextId + 3);
    await expect(says(page)).toContainText('The Dragon is flying');
    nextId += 10;
    await page.waitForTimeout(500);
    const land = pads(0, from.x + 55, from.y + 8);
    await send('touchstart', land, nextId);
    await page.waitForTimeout(300);
    await send('touchend', land, nextId);
    await expect(says(page)).toContainText('No moves left', { timeout: 2000 });
    expect((await place(0)).x).toBeCloseTo(from.x + 55, 0);

    await page.getByRole('button', { name: 'End turn' }).click();
    await page.getByRole('button', { name: 'End turn' }).click();

    // A guard put down in the wrong place doesn't move, and the game says where it goes.
    nextId += 10;
    const guard = await place(1);
    await send('touchstart', pads(1, guard.x + 60, guard.y), nextId);
    await expect(says(page)).toHaveText('Put the Teal Guard on its outline.');
    await send('touchend', pads(1, guard.x + 60, guard.y), nextId);
    expect((await place(1)).x).toBe(guard.x);
    nextId += 10;
    await send('touchstart', pads(1, guard.x, guard.y), nextId);
    await expect(says(page)).toContainText('2 moves left.');
    for (let i = 1; i <= 10; i++) {
      await send('touchmove', pads(1, guard.x + i * 3, guard.y), nextId);
      await page.waitForTimeout(20);
    }
    await page.waitForTimeout(150);
    await send('touchend', pads(1, guard.x + 30, guard.y), nextId);
    await expect(says(page)).toContainText('1 move left.', { timeout: 2000 });
    expect((await place(1)).x).toBeGreaterThan(guard.x + 25);

    // The scout isn't printed, so it is dragged with a finger.
    nextId += 10;
    const scout = await place(3);
    await send('touchstart', [[scout.x * scale, scout.y * scale]], nextId);
    await page.waitForTimeout(250);
    await send('touchmove', [[(scout.x + 40) * scale, scout.y * scale]], nextId);
    await send('touchend', [[(scout.x + 40) * scale, scout.y * scale]], nextId);
    await expect(says(page)).toContainText('No moves left');
    await shot(page, 'touch');
  });
});
