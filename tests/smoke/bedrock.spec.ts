import { expect, test, type Page } from '@playwright/test';
import type { BoardLayout } from '../../src/bedrock/layout';
import type { BedrockWorld } from '../../src/bedrock/world';

declare global { interface Window { bedrockWorld: BedrockWorld; bedrockLayout: () => BoardLayout } }

const says = (page: Page) => page.locator('header p');
const stage = (page: Page) => page.locator('.bedrock');
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bedrock-${name}.png` });
};

/** Taps a square. The board lies on its side on a wide screen. */
async function tap(page: Page, cell: number): Promise<void> {
  const box = (await page.locator('.surface').boundingBox())!;
  const wide = box.width >= box.height;
  const [across, down] = wide ? [8, 6] : [6, 8];
  const size = Math.min(box.width / (across + 0.4), box.height / (down + 0.4));
  const c = cell % 6, r = Math.floor(cell / 6);
  const [x, y] = wide ? [7 - r, c] : [c, r];
  await page.mouse.click(box.x + (box.width - across * size) / 2 + (x + 0.5) * size,
    box.y + (box.height - down * size) / 2 + (y + 0.5) * size);
}
const state = (page: Page) => page.evaluate(() => window.bedrockWorld.state);

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

test('two people: move, dig, build, undo, fight and light a beacon', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1&seed=4');
  await page.getByRole('button', { name: 'Play Bedrock' }).click();
  await page.getByRole('group', { name: 'Opponent' }).getByRole('button', { name: 'Person' }).click();
  await expect(page.getByRole('group', { name: 'Computer' })).toBeHidden();
  await shot(page, 'menu');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(says(page)).toContainText('Choose a piece');

  // The Guard starts in front of the beacon, and can go two squares.
  const guard = (await state(page)).pieces[1]!.at;
  await tap(page, guard);
  const to = await page.evaluate(() => window.bedrockWorld.moves(1)[0]!);
  await shot(page, 'moves');
  await tap(page, to);
  expect((await state(page)).pieces[1]!.at).toBe(to);
  await page.getByRole('button', { name: /^Earth/ }).click();
  const spot = await page.evaluate(() => window.bedrockWorld.actions(1).find((a) => a.type === 'build')!.at);
  await shot(page, 'build');
  const before = (await state(page)).cells[spot]!.length;
  await tap(page, spot);
  expect((await state(page)).cells[spot]!.length).toBe(before + 1);
  await expect(says(page)).toContainText('Turn over, unless you undo');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  expect((await state(page)).pieces[1]!.at).toBe(guard);

  // Undoing stops the turn from passing.
  await page.waitForTimeout(2000);
  await expect(stage(page)).toHaveAttribute('data-turn', '0');

  // A turn with something left to do waits for the player.
  await tap(page, guard);
  await tap(page, to);
  await page.waitForTimeout(4000);
  await expect(stage(page)).toHaveAttribute('data-turn', '0');
  await expect(says(page)).toContainText('Now do one thing, or end your turn');
  await page.getByRole('button', { name: 'Undo' }).click();

  await page.getByRole('button', { name: 'Hint (3)' }).click();
  await expect(says(page)).toContainText('Try the');
  await shot(page, 'hint');
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(stage(page)).toHaveAttribute('data-turn', '1');

  // Put two Heroes face to face.
  await page.evaluate(() => {
    const { pieces, cells } = window.bedrockWorld.state;
    cells[20] = ['earth']; cells[26] = ['earth', 'earth'];
    Object.assign(pieces[2]!, { at: 20, life: 4, crystal: true });
    Object.assign(pieces[7]!, { at: 26 });
  });
  await tap(page, 26);
  await shot(page, 'attack');
  await tap(page, 20);
  expect((await state(page)).pieces[2]!.at).toBe(-1);
  await expect(says(page)).toContainText('Teal Hero is beaten');
  // Nothing is left to do, so the turn passes by itself.
  await expect(stage(page)).toHaveAttribute('data-turn', '0', { timeout: 6000 });
  await expect(says(page)).toContainText('Teal Hero is beaten');
  await expect(page.locator('footer p')).toContainText('Teal Hero back in');

  await page.evaluate(() => {
    const { pieces, beacons } = window.bedrockWorld.state;
    beacons[0].crystals = 2;
    Object.assign(pieces[3]!, { crystal: true });
  });
  await tap(page, (await state(page)).pieces[3]!.at);
  await tap(page, 44); // the beacon is next to where the Scout starts
  await expect(page.getByRole('heading', { name: 'Teal wins' })).toBeVisible();
  await expect(page.locator('.menu')).toContainText('The beacon is lit');
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
});

test('the computer takes its turn, and the board fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/play/?sim=1&debug=1&seed=9#bedrock');
  await page.getByRole('group', { name: 'Computer' }).getByRole('button', { name: 'Medium' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(stage(page)).toHaveAttribute('data-turn', '1');
  await expect(stage(page)).toHaveAttribute('data-turn', '0', { timeout: 10_000 });
  expect((await state(page)).turnNumber).toBe(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shot(page, 'phone');
  await page.evaluate(() => { window.bedrockWorld.state.turnNumber = 39; });
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.menu')).toContainText('Night fell');
});

test.describe('on a small touchscreen', () => {
  test.use({ hasTouch: true, viewport: { width: 780, height: 690 } }); // about a folding phone, opened out

  const box = (page: Page, cell: number) => page.evaluate((c) => {
    const l = window.bedrockLayout(), b = l.box(c);
    return { x: b.x * l.scale, y: b.y * l.scale, w: (b.w * l.scale) / l.pxPerMm, h: (b.h * l.scale) / l.pxPerMm };
  }, cell);

  test('the squares a piece can use grow, and printed pieces play on them', async ({ page }) => {
    await page.goto('/play/?sim=0&debug=1&seed=4#bedrock');
    await expect(page.locator('.menu')).toContainText(/The squares are \d+ mm on this screen/);
    await shot(page, 'fold-menu');
    await page.getByRole('group', { name: 'Opponent' }).getByRole('button', { name: 'Person' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await page.waitForTimeout(300);
    const HERO = [[12, 9], [-14.98, 0.79], [-1.13, -11.95], [0, 0]]; // base 3
    const mm = await page.evaluate(() => window.bedrockLayout().pxPerMm);
    let nextId = 0;
    const send = (type: string, points: number[][]) => page.evaluate(({ type, points, first }) => {
      const target = document.querySelector('.surface')!, b = target.getBoundingClientRect();
      const touches = points.map(([x, y], i) => new Touch({ identifier: first + i, target, clientX: b.left + x!, clientY: b.top + y! }));
      const now = type === 'touchend' ? [] : touches;
      target.dispatchEvent(new TouchEvent(type, { cancelable: true, bubbles: true, touches: now, targetTouches: now, changedTouches: touches }));
    }, { type, points, first: nextId });
    const pads = (x: number, y: number) => HERO.map(([px, py]) => [x + px! * mm, y + py! * mm]);

    // Put the Hero down in the middle, and its square opens up.
    const at = (await state(page)).pieces[2]!.at, before = await box(page, at);
    await send('touchstart', pads(390, 270));
    await expect(says(page)).toContainText('Slide or lift it to a lit square');
    await page.waitForTimeout(700);
    const own = await box(page, at);
    expect(before.h).toBeLessThan(25);
    expect(Math.min(own.w, own.h)).toBeGreaterThan(37.5);
    await shot(page, 'fold-hero');
    await send('touchend', pads(390, 270));
    await page.waitForTimeout(600);
    expect((await state(page)).moved).toBe(false);

    // Lift it over to a lit square.
    nextId += 10;
    const to = await page.evaluate(() => window.bedrockWorld.moves(2)[0]!), there = await box(page, to);
    await send('touchstart', pads(there.x, there.y));
    await page.waitForTimeout(300);
    await send('touchend', pads(there.x, there.y));
    await expect.poll(async () => (await state(page)).pieces[2]!.at).toBe(to);
    await expect(says(page)).toContainText('Now do one thing');
    await page.waitForTimeout(700);
    await shot(page, 'fold-moved');

    // A finger does the digging.
    nextId += 10;
    const dig = await page.evaluate(() => window.bedrockWorld.actions(2).find((a) => a.type === 'dig')!.at);
    const high = (await state(page)).cells[dig]!.length, spot = await box(page, dig);
    await send('touchstart', [[spot.x, spot.y]]);
    await page.waitForTimeout(40);
    await send('touchend', [[spot.x, spot.y]]);
    expect((await state(page)).cells[dig]!.length).toBeLessThan(high);
    await expect(stage(page)).toHaveAttribute('data-turn', '1', { timeout: 6000 });

    // The wrong side's piece is turned away.
    nextId += 10;
    await send('touchstart', pads(390, 270));
    await expect(says(page)).toContainText('That is the Teal Hero');
    await send('touchend', pads(390, 270));

    // The Dragon reaches furthest, and a finger can play it.
    nextId += 10;
    const dragon = await box(page, (await state(page)).pieces[6]!.at);
    await send('touchstart', [[dragon.x, dragon.y]]);
    await page.waitForTimeout(40);
    await send('touchend', [[dragon.x, dragon.y]]);
    await page.waitForTimeout(900);
    await shot(page, 'fold-dragon');
  });
});
