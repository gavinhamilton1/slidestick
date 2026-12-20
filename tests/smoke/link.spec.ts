import { expect, test, type BrowserContext, type Page } from '@playwright/test';

// The built files, served with the relay as they are on Cloudflare.
test.use({ baseURL: 'http://localhost:5198' });

interface LinkTest { world: { ball: { x: number; y: number; vx: number } }; poses(): Record<string, { x: number; y: number; angle: number }>; miss(): number | null }
const look = (page: Page) => page.evaluate(() => {
  const t = (window as unknown as { linkTest: LinkTest }).linkTest;
  return { ball: { ...t.world.ball }, poses: t.poses(), miss: t.miss() };
});
const open = async (context: BrowserContext, hash: string) => {
  const page = await context.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.goto(`/play/?sim=1&debug${hash}`);
  return page;
};
async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 12 });
  await page.mouse.up();
}

test('two screens link with a code, line up with swipes and share a ball', async ({ browser, page: one }) => {
  one.on('pageerror', (e) => { throw e; });
  await one.goto('/play/?sim=1&debug#lab');
  await one.getByRole('button', { name: 'Link screens' }).click();
  await one.getByRole('button', { name: 'Get a code' }).click();
  const code = (await one.locator('.code').textContent())!;
  expect(code).toMatch(/^[A-Z]{5}$/);
  if (process.env.SHOTS) await one.screenshot({ path: `${process.env.SHOTS}/link-code.png` });

  const other = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const two = await open(other, '#link');
  await two.getByLabel('Link code').fill(code.toLowerCase());
  await two.getByRole('button', { name: 'Join' }).click();
  await expect(one.getByRole('status')).toContainText('Swipe from the middle');
  await expect(two.getByRole('status')).toContainText('Swipe from the middle');

  // Screen two is to the right, and turned to face the other way.
  await drag(one, [600, 400], [1000, 400]);
  await expect(two.getByRole('status')).toContainText('Now swipe from the middle of this screen');
  await drag(two, [450, 300], [750, 300]);
  for (const p of [one, two]) await expect(p.locator('.link')).toHaveAttribute('data-lined', 'true');
  const { poses } = await look(one);
  expect(poses).toEqual((await look(two)).poses);
  expect(poses[2]!.x).toBeCloseTo(1180 / 5 + 20 + 900 / 5, 1);
  expect(poses[2]!.y).toBeCloseTo(400 / 5 + 300 / 5, 1);
  expect(Math.abs(poses[2]!.angle)).toBeCloseTo(Math.PI, 5);

  // Throw the ball from one to the other, where it stops in the same place on both.
  await drag(one, [590, 410], [1100, 410]);
  await expect.poll(async () => (await look(two)).ball.x).toBeGreaterThan(256);
  if (process.env.SHOTS) {
    await one.screenshot({ path: `${process.env.SHOTS}/link-one.png` });
    await two.screenshot({ path: `${process.env.SHOTS}/link-two.png` });
  }
  await expect.poll(async () => (await look(two)).ball.vx, { timeout: 15_000 }).toBe(0);
  await expect.poll(async () => (await look(one)).ball.vx, { timeout: 15_000 }).toBe(0);
  expect((await look(one)).ball).toEqual((await look(two)).ball);

  // The gap changes on both, and swiping again starts over.
  await one.getByLabel('Gap').fill('30');
  await expect.poll(async () => (await look(two)).poses[2]!.x).toBeCloseTo(poses[2]!.x + 10, 1);
  await two.getByRole('button', { name: 'Swipe again' }).click();
  for (const p of [one, two]) await expect(p.locator('.link')).toHaveAttribute('data-lined', 'false');

  await other.close();
  await expect(one.getByRole('alert')).toContainText('The other screen has gone');
});

test('a finger carrying on across the gap is measured', async ({ browser, page: one }) => {
  await one.goto('/play/?sim=1&debug#link');
  await one.getByRole('button', { name: 'Get a code' }).click();
  const code = (await one.locator('.code').textContent())!;
  const two = await open(await browser.newContext({ viewport: { width: 1180, height: 820 } }), `#link=${code}`);
  await expect(two.getByRole('status')).toContainText('Swipe from the middle');
  await drag(two, [600, 410], [200, 410]);
  await expect(one.getByRole('status')).toContainText('Now swipe from the middle of this screen');
  await drag(one, [600, 410], [1000, 410]);
  for (const p of [one, two]) await expect(p.locator('.link')).toHaveAttribute('data-lined', 'true');

  await drag(one, [590, 410], [1170, 410]);
  await two.mouse.move(10, 430); // 4 mm to one side
  await two.mouse.down();
  for (const p of [one, two]) await expect(p.getByRole('status')).toContainText('landed 4 mm from');
  await two.mouse.move(400, 430, { steps: 8 });
  // Screen two's left edge is 256 mm along.
  await expect.poll(async () => (await look(one)).ball.x).toBeCloseTo(256 + 80, 0);
  await two.mouse.up();
});

test('a finger that gets there before the message still carries the ball', async ({ browser, page: one }) => {
  // Hold back everything this screen hears for a while, like a slow network.
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  await context.routeWebSocket(/\/link\//, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => { setTimeout(() => ws.send(m), 150); });
  });
  await one.goto('/play/?sim=1&debug#link');
  await one.getByRole('button', { name: 'Get a code' }).click();
  const two = await open(context, `#link=${(await one.locator('.code').textContent())!}`);
  await expect(two.getByRole('status')).toContainText('Swipe from the middle');
  await drag(two, [600, 410], [200, 410]);
  await expect(one.getByRole('status')).toContainText('Now swipe from the middle of this screen');
  await drag(one, [600, 410], [1000, 410]);
  for (const p of [one, two]) await expect(p.locator('.link')).toHaveAttribute('data-lined', 'true');
  await two.mouse.move(10, 430);
  await drag(one, [590, 410], [1170, 410]);
  await two.mouse.down();
  await two.mouse.move(300, 430, { steps: 4 });
  for (const p of [one, two]) await expect(p.getByRole('status')).toContainText('landed 4 mm from');
  await expect.poll(async () => (await look(one)).ball.x).toBeCloseTo(256 + 60, 0);
  await two.mouse.up();
});

test('a wrong code says so, and other sites are refused', async ({ page, request }) => {
  await page.goto('/play/?sim=1#link=BBBBB');
  await expect(page.getByRole('alert')).toContainText('No screen is using that code');
  expect((await request.get('/link/BBBBB')).status()).toBe(426);
  expect((await request.get('/link/BBBBB', {
    headers: { Upgrade: 'websocket', Connection: 'Upgrade', Origin: 'https://example.com' },
  })).status()).toBe(403);
  expect((await request.get('/nothing-here')).status()).toBe(404);
  expect(await (await request.get('/nothing-here')).text()).toContain('<html');
});
