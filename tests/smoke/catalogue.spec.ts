import { expect, test, type Page } from '@playwright/test';

const PADS = [[-13, 0], [4.4, -13.1], [4.4, 13.1], [0, 0]];
/** Not what any tablet is guessed to be, so it has to be measured. */
const REAL = 7.4;

/** Put a Slidebit down at each spot, pointing up or down, or take them all off. */
async function place(page: Page, spots: { x: number; y: number; up: 1 | -1 }[]): Promise<void> {
  await page.evaluate(({ spots, PADS, REAL }) => {
    const target = document.querySelector('.surface')!;
    const touches = spots.flatMap(({ x, y, up }, k) => PADS.map(([a, b], i) => new Touch({
      identifier: k * 10 + i, target, clientX: x + up * b! * REAL, clientY: y - up * a! * REAL,
    })));
    target.dispatchEvent(new TouchEvent(spots.length ? 'touchstart' : 'touchend', {
      cancelable: true, bubbles: true, touches, targetTouches: touches, changedTouches: touches,
    }));
  }, { spots, PADS, REAL });
}
const measured = (page: Page) => page.evaluate(() => Number(localStorage.getItem('rocket-blaster.scale.touch.slidestick')));

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

test('the games page is a poster for each game, and a gear', async ({ page }) => {
  await page.goto('/play/?sim=1');
  await expect(page.getByRole('img', { name: 'Tapbits' })).toBeVisible();
  const posters = page.locator('.posters a');
  await expect(posters).toHaveCount(6);
  for (const img of await posters.locator('img').all()) expect(await img.evaluate((i) => (i as HTMLImageElement).decode().then(() => (i as HTMLImageElement).naturalWidth))).toBe(720);
  await expect(page.getByText(/Setup|Touch Lab/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Piece identifier' })).toBeHidden();
  expect(await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('italic 800 20px "Barlow Condensed"'); })).toBe(true);

  await page.getByRole('button', { name: 'Settings' }).click();
  // Without a touchscreen there is only the mouse.
  await expect(page.getByRole('group', { name: 'Play with' })).toBeHidden();
  await expect(page.getByText('Play with your mouse and keyboard.')).toBeVisible();
  await page.getByRole('button', { name: 'Sound: on' }).click();
  await page.getByRole('button', { name: 'Reduced motion: off' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('button', { name: 'Sound: off' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reduced motion: on' })).toBeVisible();
  await page.getByRole('link', { name: 'Piece identifier' }).click();
  await expect(page.getByRole('heading', { name: 'Piece identifier' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(posters).toHaveCount(6);
  await page.getByRole('link', { name: 'Play Street Shift' }).click();
  await expect(page.getByRole('heading', { name: 'Street Shift' })).toBeVisible();
  await page.goto('/play/?sim=1');
  await page.getByRole('link', { name: 'Play Boot Camp' }).click();
  await expect(page.getByRole('heading', { name: 'Boot Camp' })).toBeVisible();
});

test('settings say which figures each squad is, and Portal Clash uses them', async ({ page }) => {
  await page.goto('/play/?sim=1');
  await page.getByRole('button', { name: 'Settings' }).click();
  const squad = (name: string, set: string) => page.getByRole('group', { name }).getByRole('button', { name: set });
  await expect(squad('A squad', 'Medieval')).toHaveAttribute('aria-pressed', 'true');
  await expect(squad('B squad', 'Robots')).toHaveAttribute('aria-pressed', 'true');
  await squad('A squad', 'Military').click();
  await squad('B squad', 'Magic').click();
  for (const [width, height] of [[1180, 820], [390, 780]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.locator('.settings').evaluate((d) => d.scrollWidth - d.clientWidth), `${width} wide`).toBe(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/settings-${width}.png` });
  }
  await page.goto('/play/clash/?sim=1');
  await expect(page.locator('.cast')).toContainText('Jet and Phoenix');
  // It is the same choice in both places.
  await squad('A squad', 'Robots').click();
  await expect(page.locator('.cast')).toContainText('Drone and Phoenix');
  if (process.env.SHOTS) { await page.setViewportSize({ width: 1180, height: 820 }); await page.screenshot({ path: `${process.env.SHOTS}/clash-menu.png` }); await page.locator('.choices').screenshot({ path: `${process.env.SHOTS}/clash-choices.png` }); }
  await page.goto('/play/?sim=1');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(squad('A squad', 'Robots')).toHaveAttribute('aria-pressed', 'true');
});

test('all of the posters fit without scrolling, and nothing is cut off sideways', async ({ page }) => {
  for (const [width, height] of [[1180, 820], [820, 1180], [768, 1024], [690, 760], [1280, 650], [1440, 900], [390, 780]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/play/?sim=1');
    const room = await page.locator('.catalogue').evaluate((m) => ({ down: m.scrollHeight - m.clientHeight, across: m.scrollWidth - m.clientWidth }));
    expect(room.across, `${width} by ${height}`).toBe(0);
    if (width > 600) expect(room.down, `${width} by ${height}`).toBe(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/games-${width}.png` });
  }
});

test('the posters show under the security rules that the website is served with', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto('http://localhost:5198/play/?sim=1');
  await expect(page.locator('.posters a')).toHaveCount(6);
  await page.evaluate(() => document.fonts.ready);
  expect(problems).toEqual([]);
});

test.describe('on a touchscreen', () => {
  test.use({ hasTouch: true, viewport: { width: 820, height: 1180 } });

  test('settings offer a Slidebit, fingers or a mouse, and no versions', async ({ page }) => {
    await page.goto('/play/?sim=0');
    const choices = page.locator('[data-controls]');
    await expect(choices).toHaveText(['Slidebit', 'Fingers']); // there is no mouse
    // The test browser reports no mouse while it has touch, unlike a touchscreen laptop.
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q.includes('any-pointer') ? { matches: true } as MediaQueryList : real(q));
    });
    await page.reload();
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(choices).toHaveText(['Slidebit', 'Fingers', 'Mouse']);
    await expect(page.getByText('can scratch your screen')).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/\bv\d\b/);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/games-settings.png` });
    await choices.nth(2).click();
    await expect(choices.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('link', { name: 'Play Puck Duel' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.locator('.duel')).toHaveAttribute('data-phase', 'playing', { timeout: 9000 });
  });

  test('Rocket Blaster opens straight away, and measures the screen from the piece', async ({ page }) => {
    await page.goto('/play/?sim=0&debug=1');
    await page.getByRole('link', { name: 'Play Rocket Blaster' }).click();
    await expect(page.getByRole('heading', { name: 'Place your Slidebit' })).toBeVisible();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/waiting-rocket.png` });
    await place(page, [{ x: 410, y: 800, up: 1 }]);
    await expect(page.locator('.play')).toHaveAttribute('data-phase', 'playing', { timeout: 9000 });
    expect(await measured(page)).toBeCloseTo(REAL, 1);
    const w = await page.evaluate(() => (window as unknown as { rocketWorld: { width: number } }).rocketWorld.width);
    expect(w).toBeCloseTo(820 / REAL, 0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/measured-rocket.png` });
  });

  test('Puck Duel measures it too, with both pieces down', async ({ page }) => {
    await page.goto('/play/?sim=0&debug=1#duel');
    await page.getByRole('button', { name: 'Start' }).click();
    await place(page, [{ x: 410, y: 900, up: 1 }, { x: 410, y: 280, up: -1 }]);
    await expect(page.locator('.duel')).toHaveAttribute('data-phase', 'playing', { timeout: 9000 });
    expect(await measured(page)).toBeCloseTo(REAL, 1);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/measured-duel.png` });
  });

  test('a hand resting on the glass is not taken for a piece', async ({ page }) => {
    await page.goto('/play/?sim=0#play');
    await expect(page.getByRole('heading', { name: 'Place your Slidebit' })).toBeVisible();
    await page.evaluate(() => {
      const target = document.querySelector('.surface')!;
      const touches = [[200, 700], [290, 590], [390, 560], [480, 600], [560, 720]].map(([clientX, clientY], identifier) => new Touch({ identifier, target, clientX: clientX!, clientY: clientY! }));
      target.dispatchEvent(new TouchEvent('touchstart', { cancelable: true, bubbles: true, touches, targetTouches: touches, changedTouches: touches }));
    });
    await page.waitForTimeout(2500);
    expect(await measured(page)).toBe(0);
  });

  test('without a Slidebit you can change to fingers from inside the game', async ({ page }) => {
    await page.goto('/play/?sim=0#play');
    await page.getByRole('button', { name: 'Use my fingers' }).click();
    await expect(page.getByRole('heading', { name: 'Place your fingers' })).toBeVisible();
    await page.getByRole('button', { name: 'Use a Slidebit' }).click();
    await expect(page.getByRole('heading', { name: 'Place your Slidebit' })).toBeVisible();
  });
});
