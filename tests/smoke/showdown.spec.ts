import { expect, test, type Page } from '@playwright/test';
import type { ShowdownLayout } from '../../src/showdown/render';
import type { ShowdownWorld } from '../../src/showdown/world';

declare global {
  interface Window {
    showdownWorld: () => ShowdownWorld;
    showdownLayout: () => ShowdownLayout;
  }
}

const says = (page: Page) => page.locator('header p');
const stage = (page: Page) => page.locator('.showdown');
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/showdown-${name}.png` });
};
const state = (page: Page) => page.evaluate(() => window.showdownWorld().state);
const card = (page: Page, side: 0 | 1, name: string) =>
  page.locator(`.half[data-side="${side}"] .card`).filter({ has: page.locator('strong', { hasText: name }) });
const middle = (page: Page, side: 0 | 1, box: number) => page.evaluate(([s, b]) => {
  const r = window.showdownLayout().box(s as 0 | 1, b!);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}, [side, box]);

async function clickBox(page: Page, side: 0 | 1, box: number): Promise<void> {
  const surface = (await page.locator('.surface').boundingBox())!;
  const { x, y } = await middle(page, side, box);
  await page.mouse.click(surface.x + x, surface.y + y);
}

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

test('two people with a mouse: each chooses in secret, then the lines are drawn', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1&seed=7');
  await page.getByRole('button', { name: 'Play Showdown' }).click();
  await page.getByRole('group', { name: 'Opponent' }).getByRole('button', { name: 'Person' }).click();
  // The intro card shows how to play.
  await expect(page.locator('.menu .steps li')).toHaveCount(4);
  await expect(page.locator('.menu .fighters li')).toHaveCount(4);
  await shot(page, 'menu');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'pick');
  await expect(says(page)).toContainText('Teal: choose a piece');

  // The guard stays home.
  await card(page, 0, 'Guard').click();
  await expect(says(page)).toContainText('The guard stays home');
  await card(page, 0, 'Scout').click();
  await expect(card(page, 0, 'Scout')).toHaveAttribute('aria-pressed', 'true');
  await clickBox(page, 0, 1);
  // Teal's choice is hidden from Orange.
  await expect(card(page, 0, 'Scout')).toHaveAttribute('aria-pressed', 'false');
  await expect(says(page)).toContainText('Orange: choose a piece');
  await shot(page, 'secret');
  await card(page, 1, 'Dragon').click();
  await clickBox(page, 1, 2);
  await expect(stage(page)).toHaveAttribute('data-phase', 'draw');
  await page.waitForTimeout(1200);
  await shot(page, 'lines');
  await expect(stage(page)).toHaveAttribute('data-phase', 'show');
  const s = await state(page);
  expect(s.rounds[0]!.picks).toEqual([{ id: 3, box: 1 }, { id: 6, box: 2 }]);
  await shot(page, 'result');

  // The scout can't go again, but Teal's next line is sure to land.
  await expect(stage(page)).toHaveAttribute('data-phase', 'pick', { timeout: 5000 });
  await expect(says(page)).toContainText('Teal played the scout');
  await card(page, 0, 'Scout').click();
  await expect(says(page)).toContainText('can’t go two rounds running');
});

test('against the computer, all the way to the end', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1&fast=1&seed=11#showdown');
  await page.getByRole('group', { name: 'Opponent' }).getByRole('button', { name: 'Computer' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  // Play every round from inside the page, choosing a card and clicking a box as a person would.
  await page.evaluate(async () => {
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const canvas = document.querySelector('canvas')!;
    for (let i = 0; i < 400 && !window.showdownWorld().state.over; i++) {
      if (document.querySelector('.showdown')!.getAttribute('data-phase') !== 'pick') { await wait(20); continue; }
      document.querySelector<HTMLButtonElement>('.half[data-side="0"] .card:is([data-state="ready"], [data-state="chosen"])')?.click();
      const b = window.showdownLayout().box(0, i % 3), r = canvas.getBoundingClientRect();
      canvas.dispatchEvent(new PointerEvent('pointerup', {
        clientX: r.left + b.x + b.w / 2, clientY: r.top + b.y + b.h / 2, isPrimary: true, pointerType: 'mouse', bubbles: true,
      }));
      await wait(20);
    }
  });
  await expect(page.locator('.menu h1')).toHaveText(/wins|draw/, { timeout: 5000 });
  await shot(page, 'over');
  await expect(page.locator('.menu')).toContainText(/took the crystal|were knocked out/);
});

test.describe('on a small touchscreen with printed pieces', () => {
  test.use({ hasTouch: true, viewport: { width: 780, height: 690 } }); // about a folding phone, opened out

  test('both hold a piece in a box at once, and the round starts', async ({ page }) => {
    const { boardSet } = await import('../../src/piece/profiles');
    await page.goto('/play/?sim=0&debug=1&fast=1&seed=7#showdown');
    await expect(page.locator('.menu')).toContainText(/The boxes are \d+ mm on this screen/);
    // Everything to choose from is in view, without scrolling.
    await expect(page.getByRole('group', { name: 'Opponent' })).toBeInViewport({ ratio: 1 });
    await shot(page, 'fold-menu');
    await page.getByRole('group', { name: 'Opponent' }).getByRole('button', { name: 'Person' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(stage(page)).toHaveAttribute('data-phase', 'pick');

    const pxPerMm = 132 / 25.4; // the iPad guess, until it is calibrated
    let nextId = 0;
    const send = (type: string, points: number[][], first: number) => page.evaluate(({ type, points, first }) => {
      const target = document.querySelector('.surface')!, b = target.getBoundingClientRect();
      const touches = points.map(([x, y], i) => new Touch({ identifier: first + i, target, clientX: b.left + x!, clientY: b.top + y! }));
      const now = type === 'touchend' ? [] : touches;
      target.dispatchEvent(new TouchEvent(type, { cancelable: true, bubbles: true, touches: now, targetTouches: now, changedTouches: touches }));
    }, { type, points, first });
    const pads = (base: number, { x, y }: { x: number; y: number }) =>
      boardSet[base]!.pads.map((p) => [x + p.x * pxPerMm, y + p.y * pxPerMm]);

    // The Teal Hero (base 3) and the Orange Dragon (base 7), held at the same time.
    const both = [...pads(2, await middle(page, 0, 0)), ...pads(6, await middle(page, 1, 1))];
    await send('touchstart', both, nextId);
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(100);
      await send('touchmove', both, nextId);
    }
    await expect.poll(async () => (await state(page)).rounds.length).toBe(1);
    await shot(page, 'fold-round');
    expect((await state(page)).rounds[0]!.picks).toEqual([{ id: 2, box: 0 }, { id: 6, box: 1 }]);
    await send('touchend', both, nextId);
    nextId += 20;

    // Fingers work too, once a piece is chosen from the cards.
    await expect(stage(page)).toHaveAttribute('data-phase', 'pick');
    const alive = (await state(page)).pieces;
    const teal = alive[0]!.defence > 0 ? 'Dragon' : 'Scout', orange = alive[7]!.defence > 0 ? 'Hero' : 'Scout';
    await card(page, 0, teal).click();
    await card(page, 1, orange).click();
    const fingers = [[(await middle(page, 0, 2)).x, (await middle(page, 0, 2)).y], [(await middle(page, 1, 0)).x, (await middle(page, 1, 0)).y]];
    await send('touchstart', fingers, nextId);
    await page.waitForTimeout(1300);
    await send('touchmove', fingers, nextId);
    await expect.poll(async () => (await state(page)).rounds.length).toBe(2);
    expect((await state(page)).rounds[1]!.picks.map((p) => p.box)).toEqual([2, 0]);
    await send('touchend', fingers, nextId);
  });
});
