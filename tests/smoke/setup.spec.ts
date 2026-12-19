import { expect, test, type Page } from '@playwright/test';

test.use({ hasTouch: true });

const PADS = [[-13, 0], [4.4, -13.1], [4.4, 13.1], [0, 0]];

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

async function toMeasure(page: Page): Promise<void> {
  await page.goto('/play/?sim=0');
  await page.getByRole('button', { name: 'Setup' }).click();
  await page.getByRole('button', { name: 'Slidestick', exact: true }).click();
  await page.getByRole('button', { name: 'I understand' }).click();
  const done = page.getByRole('button', { name: 'Done' });
  if (await done.isVisible()) await done.click();
  await expect(page.getByRole('heading', { name: 'Measure the screen' })).toBeVisible();
}

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

test('setup measures the Slidestick', async ({ page }) => {
  await toMeasure(page);
  await place(page, PADS);
  await expect(page.getByRole('heading', { name: 'Try the controls' })).toBeVisible();
});

test('a centre pad that is not touching is pointed out', async ({ page }) => {
  await toMeasure(page);
  await place(page, [...PADS.slice(0, 3), [-35, 10]]);
  await expect(page.getByText('the centre pad is not touching')).toBeVisible();
});

test('the title offers a Slidestick, fingers or a mouse, and no versions', async ({ page }) => {
  // The test browser reports no mouse while it has touch, unlike a touchscreen laptop.
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q.includes('any-pointer') ? { matches: true } as MediaQueryList : real(q));
  });
  await page.goto('/play/?sim=0');
  const choices = page.locator('[data-controls]');
  await expect(choices).toHaveText(['Slidestick', 'Fingers', 'Mouse']);
  await expect(page.locator('body')).not.toContainText(/\bv\d\b/);
  await choices.nth(2).click();
  await expect(choices.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Play Puck Duel' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.duel')).toHaveAttribute('data-phase', 'playing', { timeout: 9000 });
});

test('a tablet without a mouse is not offered one', async ({ page }) => {
  await page.goto('/play/?sim=0');
  await expect(page.locator('[data-controls]')).toHaveText(['Slidestick', 'Fingers']);
});

test('without a touchscreen there is only the mouse', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: false });
  await page.goto('/play/?sim=1');
  await expect(page.locator('.controls')).toBeHidden();
  await expect(page.getByText('Play with your mouse and keyboard.')).toBeVisible();
});

test('calibration shows which pads are touching', async ({ page }) => {
  await toMeasure(page);
  await expect(page.getByText('Put the Slidestick on the glass')).toBeVisible();
  await place(page, PADS.slice(0, 3));
  await expect(page.getByText('3 of 4 pads touching. Missing the centre pad.')).toBeVisible();
  await place(page, PADS.slice(1));
  await expect(page.getByText('3 of 4 pads touching. Missing an outer pad.')).toBeVisible();
  await place(page, PADS);
  await expect(page.getByText('All 4 pads are touching. Hold it still.')).toBeVisible();
});
