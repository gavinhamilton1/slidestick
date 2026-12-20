import { expect, test } from '@playwright/test';

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => { throw e; });
});

for (const width of [1440, 768, 360]) {
  test(`the website fits and loads everything at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/', '/safety/']) {
      await page.goto(path);
      const broken = await page.evaluate(async () => {
        const bad: string[] = [];
        for (const img of document.images) {
          img.loading = 'eager';
          await img.decode().catch(() => bad.push(img.src));
        }
        return bad;
      });
      expect(broken).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}

test('every link inside the website works, and the model can be downloaded', async ({ page, request }) => {
  for (const path of ['/', '/safety/']) {
    await page.goto(path);
    const links = await page.locator('a').evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
    for (const link of links.filter((l) => new URL(l).host === new URL(page.url()).host)) {
      const { pathname, hash } = new URL(link);
      const reply = await request.get(pathname);
      expect(reply.status(), link).toBe(200);
      if (hash) expect(await reply.text(), link).toContain(`id="${hash.slice(1)}"`);
    }
  }
  for (const part of ['base', 'cap', 'pillars']) {
    expect((await (await request.get(`/Slidestick-${part}.stl`)).body()).length).toBeGreaterThan(200_000);
  }
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test('the scratch warning comes before a Slidestick is used', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('It can scratch your screen')).toBeVisible();
    await page.getByRole('link', { name: 'Play now' }).click();
    await expect(page.getByText('A Slidestick can scratch your screen')).toBeVisible();
    await page.getByRole('button', { name: 'Play Rocket Blaster' }).click();
    await page.getByRole('button', { name: 'Slidestick', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Look after your screen' })).toBeVisible();
    await page.getByRole('button', { name: 'I understand' }).click();
    await expect(page.getByRole('heading', { name: 'Look after your screen' })).toBeHidden();
  });
});
