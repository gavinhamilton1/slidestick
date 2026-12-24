import { expect, test, type Page } from '@playwright/test';
import type { Layout } from '../../src/drive/layout';
import type { Mission } from '../../src/drive/mission';
import type { DriveReader, Driving } from '../../src/drive/reader';
import type { DriveScene } from '../../src/drive/scene';
import type { DriveWorld } from '../../src/drive/world';

interface Drive { world: DriveWorld; scene: DriveScene; reader: DriveReader; layout: Layout; now: Driving; mission: Mission | null }
declare global { interface Window { drive: Drive } }

test.use({ launchOptions: { args: ['--mute-audio'] } });
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/drive-${name}.png` }); };
const car = (page: Page) => page.evaluate(() => { const w = window.drive.world; return { x: w.x, z: w.z, heading: w.heading, speed: w.speed, slide: w.slide }; });
async function open(page: Page, sim: 0 | 1, site = ''): Promise<void> {
  await page.goto(`${site}/play/drive/?debug&sim=${sim}`);
  await page.waitForSelector('[data-drawn]');
}
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

/** Puts fingers, or the printed piece's contacts, on the screen. The places are in mm from the middle of a control. */
const fingers = (page: Page) => page.evaluate(() => {
  const down = new Map<number, Touch>(), target = document.querySelector('.surface')!;
  const px = (c: 'wheel' | 'gear' | 'brake', x: number, y: number) => { const { places, pxPerMm: s } = window.drive.layout; return { clientX: (places[c].x + x) * s, clientY: (places[c].y + y) * s }; };
  Object.assign(window, { finger: (id: number, on: ['wheel' | 'gear' | 'brake', number, number] | null) => {
    const type = !on ? 'touchend' : down.has(id) ? 'touchmove' : 'touchstart';
    const t = on ? new Touch({ identifier: id, target, ...px(...on) }) : down.get(id)!;
    if (on) down.set(id, t); else down.delete(id);
    const touches = [...down.values()];
    target.dispatchEvent(new TouchEvent(type, { cancelable: true, bubbles: true, touches, targetTouches: touches, changedTouches: [t] }));
  } });
});
type On = ['wheel' | 'gear' | 'brake', number, number] | null;
const finger = (page: Page, id: number, on: On) => page.evaluate(([i, o]) => (window as unknown as { finger(i: number, o: On): void }).finger(i, o), [id, on] as const);
const rim = (deg: number, r = 32): On => ['wheel', r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)];

test('the keyboard drives, changes gear, slides and stops', async ({ page }) => {
  await open(page, 1);
  await shot(page, 'menu');
  await press(page, 'Free drive');
  await expect(page.getByText('Press up to set off')).toBeVisible();
  expect((await car(page)).speed).toBe(0);
  await page.keyboard.press('ArrowUp'); // once is enough
  await page.waitForFunction(() => window.drive.world.speed > 12);
  expect((await car(page)).z).toBeLessThan(108);
  await shot(page, 'street');
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => window.drive.world.slide < -4);
  await page.waitForTimeout(250);
  await shot(page, 'slide');
  expect((await car(page)).heading).toBeGreaterThan(0.2);
  await page.keyboard.up('ArrowRight');
  await page.waitForFunction(() => Math.abs(window.drive.world.speed) < 0.1);
  await expect(page.locator('.speed b')).toHaveText('0');
});

test('the mouse can turn the wheel and pick a gear', async ({ page }) => {
  await open(page, 1);
  await press(page, 'Free drive');
  const at = (c: 'wheel' | 'gear', x: number, y: number) => page.evaluate(([k, dx, dy]) => { const { places, pxPerMm: s } = window.drive.layout; return [(places[k].x + dx) * s, (places[k].y + dy) * s] as const; }, [c, x, y] as const);
  await page.mouse.click(...(await at('gear', 0, -16)));
  await page.waitForFunction(() => window.drive.now.gear === 1);
  await page.mouse.click(...(await at('gear', 0, 0)));
  await page.waitForFunction(() => window.drive.now.gear === 0);
  await page.mouse.click(...(await at('gear', 0, -16)));
  await page.mouse.move(...(await at('wheel', 0, -36)));
  await page.mouse.down();
  await page.mouse.move(...(await at('wheel', 36, 0)), { steps: 12 });
  await page.waitForFunction(() => window.drive.now.holding && window.drive.now.steer > 0.5 && window.drive.world.heading > 0.3);
  await page.mouse.up();
  await page.waitForFunction(() => !window.drive.now.holding && Math.abs(window.drive.now.steer) < 0.01);
});

test('reverse gets you away from a wall', async ({ page }) => {
  await open(page, 1);
  await press(page, 'Free drive');
  // Facing the barrier at the bottom of the map
  await page.evaluate(() => { const w = window.drive.world; w.put({ x: w.x, z: w.city.halfD - 8, heading: Math.PI }); });
  await page.keyboard.press('ArrowUp');
  await expect(page.getByText('Stuck? Press down for reverse')).toBeVisible();
  const { z } = await car(page);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByText('Reversing')).toBeVisible();
  await page.waitForFunction((from) => window.drive.world.z < from - 4, z);
  await expect(page.locator('[data-gear="-1"]')).toHaveAttribute('data-on', '');
  // The camera stays behind the car, facing the way that it points.
  expect(await page.evaluate(() => { const { scene, world } = window.drive; return Math.cos(scene.facing - world.heading); })).toBeGreaterThan(0.98);
  await shot(page, 'reverse');
});

test('knocks bend the car and show on the meter, and in the end it breaks down and can be mended', async ({ page }) => {
  await open(page, 1);
  await press(page, 'Free drive');
  const meter = page.getByRole('meter', { name: 'Damage' });
  await expect(meter).toHaveAttribute('aria-valuenow', '0');
  // Into the barrier at the bottom of the map
  const crash = () => page.evaluate(() => { const w = window.drive.world, had = w.damage; w.put({ x: w.x, z: w.city.halfD - 6, heading: Math.PI }); w.damage = had; w.vz = 16; });
  /** How far the metal has moved from where it was made. */
  const bent = () => page.evaluate(() => window.drive.scene.bent);
  expect(await bent()).toBe(0);
  await crash();
  await page.waitForFunction(() => window.drive.world.damage > 0.2);
  expect(await bent()).toBeGreaterThan(0.1);
  expect(Number(await meter.getAttribute('aria-valuenow'))).toBeGreaterThan(20);
  for (let i = 0; i < 5 && !(await page.evaluate(() => window.drive.world.broken)); i++) { await crash(); await page.waitForTimeout(400); }
  await expect(page.getByText('It has broken down')).toBeVisible();
  await shot(page, 'broken');
  await page.keyboard.press('ArrowDown'); // which does nothing any more
  await expect(page.getByRole('heading', { name: 'Broken down!' })).toBeVisible();
  expect(Math.abs((await car(page)).speed)).toBeLessThan(0.5);
  await press(page, 'Fix the car');
  await expect(meter).toHaveAttribute('aria-valuenow', '0');
  expect(await bent()).toBe(0);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => window.drive.world.speed < -3);
});

test('a delivery is lost when the car breaks down, and can be tried again', async ({ page }) => {
  await open(page, 1);
  await press(page, 'Special delivery');
  await page.evaluate(() => { window.drive.world.damage = 1; });
  await expect(page.getByRole('heading', { name: 'Broken down!' })).toBeVisible();
  await press(page, 'Try again');
  await expect(page.getByRole('status')).toContainText('Press up to set off');
  expect(await page.evaluate(() => [window.drive.world.damage, window.drive.mission!.done])).toEqual([0, false]);
});

test('it stops when it is paused, and carries on from there', async ({ page }) => {
  await open(page, 1);
  await press(page, 'Free drive');
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.drive.world.speed > 6);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  const before = await car(page);
  await page.waitForTimeout(300);
  expect(await car(page)).toEqual(before);
  await press(page, 'Carry on');
  await page.waitForFunction((z) => window.drive.world.z < z - 1, before.z);
  await press(page, 'Pause');
  await press(page, 'Quit');
  await expect(page).toHaveURL(/\/play\/$/);
});

test('the delivery ends when you stop in the ring, and not before', async ({ page }) => {
  await open(page, 1);
  await press(page, 'Special delivery');
  await expect(page.getByRole('status')).toContainText('Press up to set off');
  await page.evaluate(() => { const { world: w, mission: m } = window.drive; w.put({ x: m!.job.goal.x, z: m!.job.goal.z + 45, heading: 0 }); });
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('status')).toContainText(/Special delivery · \d+ m/);
  await shot(page, 'delivery');
  await page.waitForFunction(() => document.querySelector('[role=status]')!.textContent === 'Handbrake on to stop');
  await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Parcel delivered!' })).toBeVisible();
  await shot(page, 'delivered');
  await press(page, 'Free drive');
  await expect(page.locator('.job svg')).toBeHidden();
});

test('it runs under the security rules that the website is served with', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || /Content Security|Refused/.test(m.text())) problems.push(m.text()); });
  await open(page, 1, 'http://localhost:5198');
  await press(page, 'Free drive');
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.drive.world.speed > 6);
  // The city is really there, and not a blank screen
  const colours = await page.evaluate(() => new Promise<number>((done) => requestAnimationFrame(() => {
    const c = document.querySelector<HTMLCanvasElement>('.view canvas')!, small = Object.assign(document.createElement('canvas'), { width: 60, height: 40 }), g = small.getContext('2d')!;
    // Right after a frame has been drawn, because the picture is thrown away after that
    g.drawImage(c, 0, 0, 60, 40);
    const d = g.getImageData(0, 0, 60, 40).data, seen = new Set<string>();
    for (let i = 0; i < d.length; i += 4) seen.add(`${d[i]! >> 4},${d[i + 1]! >> 4},${d[i + 2]! >> 4}`);
    done(seen.size);
  })));
  expect(colours).toBeGreaterThan(25);
  expect(problems).toEqual([]);
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('it opens without the internet', async ({ page, context }) => {
    const site = 'http://localhost:5198';
    await page.goto(`${site}/play/?sim=1`);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await context.setOffline(true);
    await open(page, 1, site);
    await press(page, 'Free drive');
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => window.drive.world.speed > 5);
  });
});

test.describe('on a tablet', () => {
  test.use({ hasTouch: true, viewport: { width: 1180, height: 820 } });

  test('one hand steers while the other changes gear and pulls the handbrake', async ({ page }) => {
    await open(page, 0);
    await press(page, 'Free drive');
    await expect(page.getByText('Push the gears up to F to set off')).toBeVisible();
    await fingers(page);
    await finger(page, 1, rim(-60));
    await finger(page, 2, ['gear', 0, -16]);
    await finger(page, 2, null);
    await page.waitForFunction(() => window.drive.world.speed > 5); // going, and still straight
    expect((await car(page)).heading).toBeCloseTo(0, 5);
    expect(await page.evaluate(() => window.drive.reader.gear)).toBe(1);
    await page.waitForFunction(() => window.drive.world.speed > 12);
    for (let a = -60; a <= 30; a += 10) await finger(page, 1, rim(a));
    await finger(page, 3, ['brake', 0, 11]);
    await page.waitForFunction(() => window.drive.now.handbrake === 1 && window.drive.now.holding && window.drive.world.slide < -3);
    await shot(page, 'fingers');
    expect((await car(page)).heading).toBeGreaterThan(0.1);
    await finger(page, 3, null);
    await finger(page, 1, null);
    await page.waitForFunction(() => window.drive.now.handbrake === 0 && !window.drive.now.holding && Math.abs(window.drive.now.steer) < 0.01);
  });

  test('the printed wheel is read at its real size, and everything keeps clear of it', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await open(page, 0);
    await press(page, 'Printed wheel');
    await expect(page.getByRole('link', { name: 'Safety notes' })).toBeVisible();
    const clear = () => page.evaluate(() => {
      const m = document.querySelector('.menu')!, { places, pxPerMm: s } = window.drive.layout;
      return { over: m.scrollHeight - m.clientHeight, gap: (places.wheel.y - 48) * s - m.getBoundingClientRect().bottom, s };
    });
    let m = await clear();
    expect(m.s).toBeCloseTo(132 / 25.4, 0);
    expect(m.over).toBeLessThanOrEqual(0);
    expect(m.gap).toBeGreaterThan(0);
    await shot(page, 'printed-menu');
    await press(page, 'Free drive');
    await fingers(page);
    // The contact under the wheel says where it is straight away, without having to turn first.
    await finger(page, 1, rim(45));
    expect(await page.evaluate(() => (window.drive.reader.angle * 180) / Math.PI)).toBeCloseTo(45, 0);
    await finger(page, 1, rim(0));
    await finger(page, 2, ['gear', 0, -16]);
    await finger(page, 3, ['brake', 0, -11]);
    await page.waitForFunction(() => window.drive.now.gear === 1 && window.drive.now.handbrake === 0 && window.drive.world.speed > 5);
    expect(await page.evaluate(() => [window.drive.reader.most, window.drive.reader.strays])).toEqual([3, 0]);
    await shot(page, 'printed');
    await press(page, 'Pause');
    m = await clear();
    expect(m.over).toBeLessThanOrEqual(0);
    expect(m.gap).toBeGreaterThan(0);
    await shot(page, 'printed-paused');
  });

  test('everything fits on a tablet, an unfolded phone, a phone and a laptop', async ({ page }) => {
    for (const [width, height, sim] of [[1180, 820, 0], [820, 1180, 0], [690, 760, 0], [390, 780, 0], [780, 390, 0], [1280, 650, 1]] as const) {
      await page.setViewportSize({ width, height });
      await open(page, sim);
      const size = `${width} by ${height}`, over = () => page.locator('.menu').evaluate((e) => ({ down: e.scrollHeight - e.clientHeight, across: e.scrollWidth - e.clientWidth, top: e.getBoundingClientRect().top }));
      let m = await over();
      expect(m.across, size).toBe(0);
      if (height > 400) expect(m.down, size).toBeLessThanOrEqual(0); // a phone on its side has to scroll
      expect(m.top, size).toBeGreaterThanOrEqual(0);
      await press(page, 'Free drive');
      await shot(page, `fits-${width}x${height}`);
      const out = await page.evaluate(() => [...document.querySelectorAll('.controls [data-part], .controls [data-gear], .pause, .speed')].filter((e) => {
        const b = e.getBoundingClientRect();
        return b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight;
      }).map((e) => e.outerHTML.slice(0, 60)));
      expect(out, size).toEqual([]);
      await press(page, 'Pause');
      m = await over();
      if (height > 400) expect(m.down, size).toBeLessThanOrEqual(0);
    }
  });
});
