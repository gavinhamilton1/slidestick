import { expect, test, type Page } from '@playwright/test';
import type { World } from '../../src/game/world';

declare global { interface Window { rocketWorld: World } }

const phase = (page: Page, name: string) =>
  expect(page.locator('.play')).toHaveAttribute('data-phase', name, { timeout: 5000 });

/** Move below the nearest target and fire up at it. */
async function shootNearest(page: Page): Promise<void> {
  const at = await page.evaluate(() => {
    const w = window.rocketWorld;
    const e = w.enemies.find((o) => o.entered && o.y < w.height - 80);
    const box = document.querySelector('.surface')!.getBoundingClientRect();
    const s = box.width / w.width;
    return e ? { x: box.x + (e.x + e.vx * 0.15) * s, y: box.y + (e.y + 50) * s } : null;
  });
  if (!at) return;
  await page.mouse.move(at.x, at.y);
  await page.keyboard.press('Space');
}

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => { throw e; });
});

test('straight from the poster: play, destroy a target, lift and place', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/play/?sim=1&debug=1');
  await page.getByRole('link', { name: 'Play Rocket Blaster' }).click();
  await phase(page, 'countdown');
  await expect(page.getByText('Move with the mouse.')).toBeVisible();
  await page.mouse.move(500, 400);
  await phase(page, 'playing');
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.rocketWorld.fired)).toBe(1);

  await expect.poll(async () => {
    await shootNearest(page);
    return Number(await page.locator('.play').getAttribute('data-score'));
  }, { timeout: 20_000, intervals: [150] }).toBeGreaterThan(0);

  await page.keyboard.press('r');
  await phase(page, 'slow');
  await page.keyboard.press('r');
  await phase(page, 'playing');
  await page.keyboard.press('l');
  await phase(page, 'paused');
  await expect(page.getByRole('heading', { name: 'Place your Slidestick' })).toBeVisible();
  const frozen = await page.evaluate(() => window.rocketWorld.time);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.rocketWorld.time)).toBe(frozen);
  await page.keyboard.press('l');
  await phase(page, 'playing');
});

test('the pause button stops the game until you carry on, start again or quit', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1#play');
  await phase(page, 'playing');
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  const time = () => page.evaluate(() => window.rocketWorld.time);
  // The rocket is still being held, and that doesn't start it again.
  const stopped = await time();
  await page.mouse.move(600, 500);
  await page.waitForTimeout(1500);
  expect(await time()).toBe(stopped);
  await page.getByRole('button', { name: 'Resume' }).click();
  await phase(page, 'playing');
  await expect.poll(time).toBeGreaterThan(stopped);
  await page.keyboard.press('Escape');
  await phase(page, 'paused');
  await page.keyboard.press('Escape');
  await phase(page, 'playing');
  await page.evaluate(() => { window.rocketWorld.score = 500; });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Start again' }).click();
  await phase(page, 'playing');
  expect(await page.evaluate(() => window.rocketWorld.score)).toBeLessThan(500);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Quit' }).click();
  await expect(page.getByRole('link', { name: 'Play Rocket Blaster' })).toBeVisible();
});

test('losing and winning both lead to another game', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1#play');
  await phase(page, 'playing');
  await page.evaluate(() => {
    const w = window.rocketWorld;
    w.shields = 1;
    w.enemyShots[0]!.active = true;
    Object.assign(w.enemyShots[0]!, {
      x: w.rocket.x, y: w.rocket.y, px: w.rocket.x, py: w.rocket.y, vx: 0, vy: 0,
    });
  });
  await expect(page.getByRole('heading', { name: 'Rocket destroyed' })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await phase(page, 'playing');

  await page.evaluate(() => {
    const w = window.rocketWorld;
    w.score = 1234;
    w.wave = w.level.waves.length - 1;
    w.entries = [];
    w.enemies = [];
  });
  await expect(page.getByRole('heading', { name: 'Level 1 complete' })).toBeVisible();
  await expect(page.getByText('A new best score')).toBeVisible();
  await page.getByRole('button', { name: 'Quit' }).click();
  await expect(page.getByText('Best score 1,234')).toBeVisible();
});

test('the station gets angry, breaks up and leaves a fresh game behind it', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1#play');
  await phase(page, 'playing');
  await page.evaluate(() => {
    const w = window.rocketWorld;
    w.wave = w.level.waves.length - 2;
    w.time = 140;
    w.entries = [];
    w.enemies = [];
  });
  /** Fire this many shots straight through the gap. */
  const shoot = (shots: number) => page.evaluate((n) => {
    const w = window.rocketWorld;
    for (let i = 0; i < n; i++) {
      const e = w.boss!, a = e.boss!.ringAngle, s = w.shots[i]!;
      const x = e.x + Math.cos(a) * 26, y = e.y + Math.sin(a) * 26;
      Object.assign(s, { active: true, x, y, px: x, py: y, vx: -Math.cos(a) * 180, vy: -Math.sin(a) * 180 });
    }
  }, shots);
  // All of it has to be on the screen, because shots that leave the screen are gone.
  await expect.poll(() => page.evaluate(() => window.rocketWorld.boss?.y ?? 0), { timeout: 10_000 }).toBeGreaterThan(40);
  await shoot(20);
  await expect.poll(() => page.evaluate(() => window.rocketWorld.boss?.boss?.phase)).toBe(2);
  await shoot(20);
  await phase(page, 'won');
  // There is time to watch it blow up.
  await expect(page.getByRole('heading', { name: 'Level 1 complete' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Level 1 complete' })).toBeVisible();
});

test('three levels follow each other, keep the score and power ups, and can be chosen later', async ({ page }) => {
  await page.goto('/play/?sim=1&debug=1#play');
  await phase(page, 'playing');
  const state = () => page.evaluate(() => { const w = window.rocketWorld; return [w.level.name, w.score, w.power]; });
  const finish = () => page.evaluate(() => {
    const w = window.rocketWorld;
    w.wave = w.level.waves.length - 1;
    w.entries = [];
    w.enemies = [];
  });
  await page.evaluate(() => { window.rocketWorld.score = 700; window.rocketWorld.power = 4; });
  await finish();
  await page.getByRole('button', { name: 'Go to level 2' }).click();
  await phase(page, 'playing');
  expect(await state()).toEqual(['Drone Nebula', 700, 4]);
  await finish();
  await page.getByRole('button', { name: 'Go to level 3' }).click();
  await phase(page, 'playing');
  expect(await state()).toEqual(['Alien Stronghold', 700, 4]);
  await finish();
  await expect(page.getByRole('heading', { name: 'All three levels beaten' })).toBeVisible();
  await page.getByRole('button', { name: 'Play again' }).click();
  await phase(page, 'playing');
  expect(await state()).toEqual(['Asteroid Belt', 0, 0]);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Choose a level' })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.rocketWorld.time)).toBe(0); // it waits
  await page.getByRole('button', { name: '2. Drone Nebula' }).click();
  await phase(page, 'playing');
  expect(await state()).toEqual(['Drone Nebula', 0, 2]);
});

test('every enemy, boss and weapon can be drawn', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/play/?sim=1&debug=1#play');
  await phase(page, 'playing');
  for (const level of [2, 3]) {
    await page.evaluate(() => { const w = window.rocketWorld; w.wave = w.level.waves.length - 1; w.entries = []; w.enemies = []; });
    await page.getByRole('button', { name: `Go to level ${level}` }).click();
    await phase(page, 'playing');
    const seen = await page.evaluate(async (early) => {
      const w = window.rocketWorld, kinds = new Set<string>();
      w.power = 7;
      const last = w.level.waves.length - 1;
      for (const n of [early, last]) {
        Object.assign(w, { wave: n - 1, time: w.level.waves[n]!.latestStart, entries: [], enemies: [] });
        for (let i = 0; i < 70; i++) {
          w.shields = 5;
          w.pullTrigger();
          for (const e of w.enemies) kinds.add(e.kind);
          await new Promise((r) => { setTimeout(r, 50); });
        }
      }
      return [...kinds];
    }, level); // the third wave of level 2 and the fourth of level 3 start with the new ones
    for (const kind of level === 2 ? ['weaver', 'mine', 'pod', 'hive'] : ['gunship', 'phantom', 'dread']) expect(seen).toContain(kind);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/rocket-level-${level}.png` });
  }
  expect(errors).toEqual([]);
});

test('the play area is upright on a computer', async ({ page }) => {
  for (const [hash, stage] of [['play', '.play'], ['duel', '.duel']] as const) {
    await page.goto(`/play/?sim=1&debug=1#${hash}`);
    const box = (await page.locator(stage).boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(158 / 227, 2);
    expect(box.x + box.width / 2).toBeCloseTo(590, 0);
    await expect(page.getByText('Turn your screen upright')).toBeHidden();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${hash}-pc.png` });
  }
});

test.describe('a tablet held sideways', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('asks to be turned, and waits', async ({ page }) => {
    for (const hash of ['play', 'duel']) {
      await page.setViewportSize({ width: 1180, height: 820 });
      await page.goto(`/play/?debug=1#${hash}`);
      const ask = page.getByText('Turn your screen upright');
      await expect(ask).toBeVisible();
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${hash}-sideways.png` });
      await page.setViewportSize({ width: 820, height: 1180 });
      await expect(ask).toBeHidden();
      await expect(page.locator('.play')).toHaveCSS('width', '820px');
      // An unfolded phone with a toolbar is a little wider than it is tall.
      await page.setViewportSize({ width: 750, height: 700 });
      await expect(ask).toBeHidden();
      await expect(page.locator('.play')).toHaveCSS('width', '700px');
    }
  });
});
