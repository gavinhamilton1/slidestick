import { expect, test, type Page } from '@playwright/test';
import type { BedrockWorld } from '../../src/bedrock/world';

declare global { interface Window { bedrockWorld: BedrockWorld } }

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
