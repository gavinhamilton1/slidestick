import { expect, test, type Page } from '@playwright/test';

test.use({ hasTouch: true });

const V3 = [[13, 0], [-6.5, 11.26], [-6.5, -11.26], [0, 0]];
const V4 = [[-13, 0], [4.4, -13.1], [4.4, 13.1], [0, 0]];

/** Put a piece down at 5.2 px per mm, or take it off with no pads. */
async function place(page: Page, pads: number[][]): Promise<void> {
  await page.evaluate((pads) => {
    const target = document.querySelector('.surface')!;
    const touches = pads.map(([x, y], identifier) => new Touch({
      identifier, target, clientX: 300 + x! * 5.2, clientY: 350 + y! * 5.2,
    }));
    target.dispatchEvent(new TouchEvent(pads.length ? 'touchstart' : 'touchend', {
      cancelable: true, bubbles: true, touches, targetTouches: touches, changedTouches: touches,
    }));
  }, pads);
}

async function toMeasure(page: Page, piece: string): Promise<void> {
  await page.goto('/play/?sim=0');
  await page.getByRole('button', { name: 'Setup' }).click();
  await page.getByRole('button', { name: piece }).click();
  await page.getByRole('button', { name: 'I understand' }).click();
  const done = page.getByRole('button', { name: 'Done' });
  if (await done.isVisible()) await done.click();
  await expect(page.getByRole('heading', { name: 'Measure the screen' })).toBeVisible();
}

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

for (const [name, pads] of [['v3, no button', V3], ['v4, with a button', V4]] as const) {
  test(`setup measures a ${name.slice(0, 2)}`, async ({ page }) => {
    await toMeasure(page, name);
    await place(page, pads);
    await expect(page.getByRole('heading', { name: 'Try the controls' })).toBeVisible();
  });
}

test('a v3 on the screen with v4 chosen is recognised, and can be switched', async ({ page }) => {
  await toMeasure(page, 'v4, with a button');
  await place(page, V3);
  await expect(page.getByText('This looks like a v3, and you chose v4.')).toBeVisible();
  await page.getByRole('button', { name: 'Use v3' }).click();
  await expect(page.getByRole('heading', { name: 'Try the controls' })).toBeVisible();
});

test('a centre pad that is not touching is pointed out', async ({ page }) => {
  await toMeasure(page, 'v4, with a button');
  await place(page, [...V4.slice(0, 3), [-35, 10]]);
  await expect(page.getByText('the centre pad is not touching')).toBeVisible();
});

test('v3 can be chosen on the title screen', async ({ page }) => {
  await page.goto('/play/?sim=0');
  await page.getByRole('button', { name: 'Slidestick v3' }).click();
  await expect(page.getByRole('button', { name: 'Slidestick v3' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Play Puck Duel' })).toBeDisabled();
  await page.getByRole('button', { name: 'Slidestick v4' }).click();
  await expect(page.getByRole('button', { name: 'Play Puck Duel' })).toBeEnabled();
});
