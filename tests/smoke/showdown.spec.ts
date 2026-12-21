import { expect, test, type Page } from '@playwright/test';
import type { ShowdownLayout } from '../../src/showdown/render';
import type { ShowdownWorld } from '../../src/showdown/world';

declare global {
  interface Window {
    showdownWorld: () => ShowdownWorld;
    showdownLayout: () => ShowdownLayout;
    showdownStars: () => { x: number; y: number }[];
  }
}

const says = (page: Page) => page.locator('header p');
const stage = (page: Page) => page.locator('.showdown');
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/showdown-${name}.png` });
};
const state = (page: Page) => page.evaluate(() => window.showdownWorld().state);

async function tap(page: Page, cell: number): Promise<void> {
  const box = (await page.locator('.surface').boundingBox())!;
  const { x, y } = await page.evaluate((c) => window.showdownLayout().middle(c), cell);
  await page.mouse.click(box.x + x, box.y + y);
}

/** Picks the first card on offer and gives it to the first piece, until the cards run out. */
async function draft(page: Page): Promise<void> {
  const menu = page.locator('.menu');
  for (let i = 0; i < 6; i++) {
    await expect(menu.locator('h1')).toHaveText(/picks a power card|who fights first/);
    if (/who fights first/.test(await menu.locator('h1').innerText())) return;
    await menu.locator('button.power').first().click();
    await menu.getByRole('button', { name: /^Dragon|^Guard/ }).first().click();
  }
}

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

test('two people: catch stars, pick powers, choose blind, move, attack and undo', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1&seed=7');
  await page.getByRole('button', { name: 'Play Showdown' }).click();
  await page.getByRole('group', { name: 'Opponent' }).getByRole('button', { name: 'Person' }).click();
  await shot(page, 'menu');
  await page.getByRole('button', { name: 'Start' }).click();

  // Teal's training camp: catch a couple of stars.
  await page.getByRole('button', { name: 'Go!' }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'camp');
  const box = (await page.locator('.surface').boundingBox())!;
  for (let caught = 0; caught < 2;) {
    const star = await page.evaluate(() => window.showdownStars()[0]);
    if (!star) { await page.waitForTimeout(100); continue; }
    await page.mouse.click(box.x + star.x, box.y + star.y);
    caught++;
  }
  await expect(says(page)).toContainText('2 stars caught');
  await shot(page, 'camp');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Carry on' }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'camp');
  // Orange skips theirs, so Teal picks first.
  await expect(page.getByRole('heading', { name: 'Orange: training camp' })).toBeVisible({ timeout: 25_000 });
  await page.getByRole('button', { name: 'Skip the training' }).click();
  await expect(page.locator('.menu')).toContainText('Teal caught 2 stars and Orange 0, so Teal picks first.');
  await expect(page.getByRole('heading', { name: 'Teal picks a power card' })).toBeVisible();
  await shot(page, 'draft');
  await draft(page);
  const powers = (await state(page)).pieces.map((p) => p.powers.length + p.max + p.attack + p.defence);
  expect(powers.reduce((a, b) => a + b)).toBeGreaterThan(0);

  // Each side chooses its first fighter without seeing the other's.
  await expect(page.getByRole('heading', { name: 'Teal: who fights first?' })).toBeVisible();
  await page.locator('.menu').getByRole('button', { name: /^Scout/ }).click();
  await expect(page.getByRole('heading', { name: 'Orange: who fights first?' })).toBeVisible();
  await page.locator('.menu').getByRole('button', { name: /^Guard/ }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(says(page)).toContainText('Move, swap or attack');
  await shot(page, 'start');

  // Teal's Scout walks up, and Orange's Guard can then attack it.
  const s = await state(page);
  const scout = s.pieces[3]!.at, guard = s.pieces[5]!.at;
  const to = await page.evaluate(([g]) => {
    const w = window.showdownWorld();
    return w.moves().sort((a, b) => w.steps(a, g!) - w.steps(b, g!))[0]!;
  }, [guard]);
  await tap(page, to);
  expect((await state(page)).pieces[3]!.at).toBe(to);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect((await state(page)).pieces[3]!.at).toBe(scout);
  await tap(page, to);
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(stage(page)).toHaveAttribute('data-turn', '1');

  // Swap the Guard for the Dragon, which is strong against Guards but not Scouts, then attack.
  await page.locator('.team .card').filter({ has: page.locator('strong', { hasText: /^Dragon/ }) })
    .getByRole('button', { name: 'Swap in' }).click();
  expect((await state(page)).pieces[6]!.at).toBe(guard);
  await tap(page, to);
  await expect(page.getByRole('heading', { name: 'Attack?' })).toBeVisible();
  await expect(page.locator('.menu .cards')).toContainText('Orange Dragon');
  await shot(page, 'attack');
  const life = (await state(page)).pieces[3]!.life;
  await page.getByRole('button', { name: 'Attack!' }).click();
  expect((await state(page)).pieces[3]!.life).toBeLessThan(life);
  await expect(says(page)).toContainText('Turn over');
  // The turn passes by itself.
  await expect(stage(page)).toHaveAttribute('data-turn', '0', { timeout: 4000 });
  await shot(page, 'after');
});

test('against the computer, which plays its own turns to the end', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/play/?sim=1&debug=1&fast=1&seed=11#showdown');
  await page.getByRole('group', { name: 'Opponent' }).getByRole('button', { name: 'Computer' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: 'Skip the training' }).click();
  await draft(page);
  await page.locator('.menu').getByRole('button', { name: /^Hero/ }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  // Teal attacks whenever it can and otherwise just ends its turn, so a whole game gets played.
  for (let turn = 0; turn < 400; turn++) {
    const s = await state(page);
    if (s.over) break;
    if (s.turn === 1) { await page.waitForTimeout(50); continue; }
    if (await page.locator('.team').getByRole('button', { name: 'Bring on' }).first().isVisible()) {
      await page.locator('.team').getByRole('button', { name: 'Bring on' }).first().click();
    }
    const attack = await page.evaluate(() => window.showdownWorld().actions().some((a) => a.type === 'attack'));
    if (attack) {
      const them = await page.evaluate(() => { const w = window.showdownWorld(); return w.state.pieces[w.fighter(1)]!.at; });
      await tap(page, them);
      await page.getByRole('button', { name: 'Attack!' }).click();
    }
    if (!(await state(page)).over && (await state(page)).turn === 0) await page.getByRole('button', { name: 'End turn' }).click();
  }
  await expect(stage(page)).toHaveAttribute('data-phase', 'over', { timeout: 10_000 });
  await expect(page.locator('.menu h1')).toHaveText(/wins|draw/, { timeout: 5000 });
  await shot(page, 'over');
});

test.describe('on a small touchscreen with printed pieces', () => {
  test.use({ hasTouch: true, viewport: { width: 780, height: 690 } }); // about a folding phone, opened out

  test('put a piece down to swap it in, and lift the fighter to move it', async ({ page }) => {
    const { boardSet } = await import('../../src/piece/profiles');
    await page.goto('/play/?sim=0&debug=1&seed=7#showdown');
    await expect(page.locator('.menu')).toContainText(/The squares are \d+ mm on this screen/);
    await shot(page, 'fold-menu');
    await page.getByRole('group', { name: 'Opponent' }).getByRole('button', { name: 'Person' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await page.getByRole('button', { name: 'Skip the training' }).click(); // for both of them
    await draft(page);
    await page.locator('.menu').getByRole('button', { name: /^Hero/ }).click();
    await page.locator('.menu').getByRole('button', { name: /^Hero/ }).click();
    await expect(stage(page)).toHaveAttribute('data-phase', 'playing');

    const square = await page.evaluate(() => window.showdownLayout().square);
    const pxPerMm = 132 / 25.4; // the iPad guess, until it is calibrated
    let nextId = 0;
    const send = (type: string, points: number[][]) => page.evaluate(({ type, points, first }) => {
      const target = document.querySelector('.surface')!, b = target.getBoundingClientRect();
      const touches = points.map(([x, y], i) => new Touch({ identifier: first + i, target, clientX: b.left + x!, clientY: b.top + y! }));
      const now = type === 'touchend' ? [] : touches;
      target.dispatchEvent(new TouchEvent(type, { cancelable: true, bubbles: true, touches: now, targetTouches: now, changedTouches: touches }));
    }, { type, points, first: nextId });
    const pads = (base: number, { x, y }: { x: number; y: number }) =>
      boardSet[base]!.pads.map((p) => [x + p.x * pxPerMm, y + p.y * pxPerMm]);
    const middle = (cell: number) => page.evaluate((c) => window.showdownLayout().middle(c), cell);
    expect(square / pxPerMm).toBeGreaterThan(20);

    // Lift the Teal Hero (base 3) over to a lit square.
    const to = await page.evaluate(() => window.showdownWorld().moves()[0]!);
    await send('touchstart', pads(2, await middle(to)));
    await page.waitForTimeout(300);
    await send('touchend', pads(2, await middle(to)));
    await expect.poll(async () => (await state(page)).pieces[2]!.at).toBe(to);
    await shot(page, 'fold-moved');
    await page.getByRole('button', { name: 'End turn' }).click();

    // Orange puts its Dragon (base 7) down, and it swaps in for the Hero.
    nextId += 10;
    const hero = (await state(page)).pieces[7]!.at;
    await send('touchstart', pads(6, { x: 60, y: 60 }));
    await expect.poll(async () => (await state(page)).pieces[6]!.at).toBe(hero);
    await expect(says(page)).toContainText('Take your Hero off, and put the Dragon in its place');
    await send('touchend', pads(6, { x: 60, y: 60 }));
    await shot(page, 'fold-swap');
  });
});
