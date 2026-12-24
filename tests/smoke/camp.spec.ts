import { expect, test, type Page } from '@playwright/test';
import type { RockerReader } from '../../src/camp/reader';
import type { CampScene } from '../../src/camp/scene';
import type { CampWorld } from '../../src/camp/world';

declare global { interface Window { camp: { world: CampWorld; reader: RockerReader; scene: CampScene; pxPerMm: number } } }
test.use({ launchOptions: { args: ['--mute-audio'] } });
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/camp-${name}.png` }); };
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
async function open(page: Page, sim: 0 | 1, site = ''): Promise<void> {
  await page.goto(`${site}/play/camp/?debug&course=5&sim=${sim}`);
  await page.waitForSelector('[data-drawn]');
}
/** Leaves the course with nothing in it. */
const empty = (page: Page) => page.evaluate(() => { const c = window.camp.world.course; c.things = []; c.tags = []; c.upTo = () => {}; });
const lane = (page: Page, n: number) => page.waitForFunction((l) => window.camp.world.lane === l, n);

test('the keyboard changes lane, jumps and ducks', async ({ page }) => {
  await open(page, 1);
  await shot(page, 'menu');
  await press(page, 'Go go go!');
  await empty(page);
  await page.keyboard.press('ArrowLeft');
  await lane(page, 0);
  await page.keyboard.press('ArrowLeft'); // there is nowhere further to go
  await page.keyboard.press('ArrowRight');
  await lane(page, 1);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.camp.world.y > 1);
  await page.waitForFunction(() => window.camp.world.y === 0);
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => window.camp.world.ducking)).toBe(true);
  await page.keyboard.up('ArrowDown');
  await page.waitForFunction(() => !window.camp.world.ducking);
});

test('it says what to do, then three knocks and you leave with a rank', async ({ page }) => {
  await open(page, 1);
  await press(page, 'Go go go!');
  await expect(page.getByRole('status')).toHaveText('Left or right to go round');
  await expect(page.getByRole('img', { name: '2 chances left' })).toBeVisible({ timeout: 15000 }); // nobody is steering
  await page.evaluate(() => { const w = window.camp.world; w.chances = 1; w.safe = 0; w.z = 600; });
  await expect(page.getByRole('heading', { name: 'Corporal!' })).toBeVisible({ timeout: 25000 });
  await shot(page, 'done');
  await page.getByRole('button', { name: 'Go again' }).click();
  await expect(page.getByRole('img', { name: '3 chances left' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'At ease' })).toBeVisible();
  const before = await page.evaluate(() => window.camp.world.z);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.camp.world.z)).toBe(before);
  await press(page, 'Quit');
  await expect(page).toHaveURL(/\/play\/$/);
});

test('every obstacle can be drawn', async ({ page }) => {
  await open(page, 1);
  await press(page, 'Go go go!');
  for (const [i, kinds] of [['sandbags', 'trench', 'wall'], ['wire', 'lorry', 'drum'], ['log'], ['tank'], ['bag', 'mat']].entries()) {
    await page.evaluate((kinds) => {
      const w = window.camp.world;
      w.step = () => {};
      w.course.tags = [];
      Object.assign(w, { z: 40, x: 0, lane: 1 });
      w.course.things = kinds.map((kind, k) => ({ id: 1000 + Math.random() * 1e6, kind: kind as 'log', z: 49, x: (k - (kinds.length - 1) / 2) * 2.2, wide: kinds.length === 1, swing: 0, rolling: false, done: false }));
    }, kinds);
    await page.waitForTimeout(150);
    await shot(page, `things-${i}`);
  }
});

test('it runs under the security rules that the website is served with', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await open(page, 1, 'http://localhost:5198');
  await press(page, 'Go go go!');
  await page.waitForFunction(() => window.camp.world.z > 10);
  expect(problems).toEqual([]);
});

test.describe('on a tablet', () => {
  test.use({ hasTouch: true, viewport: { width: 820, height: 1180 } });

  /** Puts touches on the screen, in mm from the middle of the bottom strip. */
  const touch = (page: Page, points: [number, number][]) => page.evaluate((points) => {
    const target = document.querySelector('.surface')!, s = window.camp.pxPerMm;
    const touches = points.map(([x, y], identifier) => new Touch({ identifier, target, clientX: innerWidth / 2 + x * s, clientY: innerHeight - (44 - y) * s }));
    target.dispatchEvent(new TouchEvent(points.length ? 'touchmove' : 'touchend', { cancelable: true, bubbles: true, touches, targetTouches: touches, changedTouches: touches }));
  }, points);
  const level = (x = 0): [number, number][] => [[x - 11, -11], [x + 11, -11], [x - 11, 11], [x + 11, 11]];
  const forward = (x = 0): [number, number][] => [[x - 11.65, -17.6], [x + 11.65, -17.6], [x, -30]];
  const back = (x = 0): [number, number][] => [[x - 11.65, 17.6], [x + 11.65, 17.6], [x, 30]];
  const right = (x = 0): [number, number][] => [[x + 17.6, -11.65], [x + 17.6, 11.65], [x + 30, 0]];
  const left = (x = 0): [number, number][] => [[x - 17.6, -11.65], [x - 17.6, 11.65], [x - 30, 0]];

  test('the rocker slides or tilts to change lane, and tilts to jump and duck', async ({ page }) => {
    await open(page, 0);
    await press(page, 'Rocker');
    await shot(page, 'printed-menu');
    await press(page, 'Go go go!');
    await expect(page.getByRole('status')).toHaveText('Put the rocker down');
    expect(await page.evaluate(() => window.camp.world.z)).toBe(0); // it waits
    await empty(page);
    await touch(page, level());
    await page.waitForFunction(() => window.camp.world.z > 1);
    await touch(page, right());
    await lane(page, 2);
    await touch(page, level());
    await touch(page, left());
    await lane(page, 1);
    await touch(page, level());
    await touch(page, level(34));
    await lane(page, 2);
    await touch(page, forward(34));
    await page.waitForFunction(() => window.camp.world.y > 1);
    await shot(page, 'printed-jump');
    await touch(page, level(34));
    await page.waitForFunction(() => window.camp.world.y === 0);
    await touch(page, back(34));
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => window.camp.world.ducking)).toBe(true);
    await shot(page, 'printed-duck');
    await touch(page, level(-34));
    await lane(page, 0);
    await touch(page, []);
    await expect(page.getByRole('status')).toHaveText('Put the rocker down');
    const z = await page.evaluate(() => window.camp.world.z);
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => window.camp.world.z)).toBe(z);
  });

  test('fingers swipe, and everything fits', async ({ page }) => {
    for (const [width, height] of [[820, 1180], [1180, 820], [700, 760], [390, 780], [844, 390]] as const) {
      await page.setViewportSize({ width, height });
      await open(page, 0);
      const box = (await page.locator('.menu').boundingBox())!;
      expect(box.y, `${width}`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${width}`).toBeLessThanOrEqual(height);
      await press(page, 'Go go go!');
      await page.waitForFunction(() => window.camp.world.z > 16);
      await shot(page, `run-${width}`);
    }
    await touch(page, [[0, -60]]);
    await touch(page, [[12, -60]]);
    await lane(page, 2);
  });
});
