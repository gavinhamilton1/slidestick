import { expect, test, type Page } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => { throw e; });
});
/** Waits until the whole site has been saved. */
const saved = (page: Page) => page.evaluate(async () => { await navigator.serviceWorker.ready; });

test('it can be installed, and opens the games full screen', async ({ page, request }) => {
  for (const path of ['/', '/safety/', '/play/', '/play/clash/', '/play/deck/', '/play/drive/', '/play/camp/']) {
    await page.goto(path);
    expect(await page.locator('link[rel="manifest"]').evaluate((l) => (l as HTMLLinkElement).href), path).toBe('http://localhost:5199/app.webmanifest');
    expect((await request.get(await page.locator('link[rel="apple-touch-icon"]').evaluate((l) => (l as HTMLLinkElement).href))).headers()['content-type']).toBe('image/png');
  }
  const cdp = await page.context().newCDPSession(page);
  const { errors, data } = await cdp.send('Page.getAppManifest');
  expect(errors).toEqual([]);
  const app = JSON.parse(data!) as { display: string; start_url: string; icons: { src: string; sizes: string }[] };
  expect(app.display).toBe('fullscreen');
  expect(app.start_url).toBe('./play/');
  for (const { src, sizes } of app.icons) {
    const size = await page.evaluate(async (s) => { const i = new Image(); i.src = s; await i.decode(); return `${i.naturalWidth}x${i.naturalHeight}`; }, new URL(src, 'http://localhost:5199/').href);
    expect(size).toBe(sizes);
  }
  // An incognito window can't install anything, and that should be the only thing in the way.
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual([]);
});

test('the settings offer to install it, once', async ({ page }) => {
  await page.goto('/play/?sim=1');
  await page.getByRole('button', { name: 'Settings' }).click();
  const install = page.getByRole('button', { name: 'Install full screen app' });
  await page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => { document.title = 'asked'; } });
    dispatchEvent(e);
  });
  await install.click();
  await expect(page).toHaveTitle('asked');
  await expect(install).toHaveCount(0);
});

// As Cloudflare serves it, with the security rules.
test('the games open without the internet', async ({ page, context }) => {
  const site = 'http://localhost:5198';
  await page.goto(`${site}/play/?sim=1`);
  await saved(page);
  await context.setOffline(true);
  // The worker is cut off as well, so whatever loads now has come from the saved files.
  const missing = () => page.evaluate(() => fetch('/assets/not-saved.js').then((r) => r.status, () => 'no internet'));
  expect(await missing()).toBe('no internet');
  await page.goto(`${site}/play/clash/?sim=1&debug=1`);
  await page.getByRole('group', { name: 'A squad' }).getByRole('button', { name: 'Military' }).click(); // needs its own pictures
  await expect(page.locator('.cast')).toContainText('Jet');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.clash')).toHaveAttribute('data-phase', 'pick');
  await page.goto(`${site}/play/?sim=1`);
  await expect(page.getByRole('link', { name: 'Play Rocket Blaster' })).toBeVisible();
  await page.goto(`${site}/`);
  await expect(page.getByRole('link', { name: 'Play now' })).toBeVisible();
});

test.describe('on an iPad', () => {
  test.use({ hasTouch: true, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15' });
  test('the settings say how to add it to the home screen', async ({ page }) => {
    await page.goto('/play/');
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.locator('[data-install]')).toContainText('Add to Home Screen');
    await expect(page.locator('[data-install]')).toBeVisible();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/app-ipad.png` });
  });
});
