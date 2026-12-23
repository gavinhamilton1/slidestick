import { expect, test, type Page } from '@playwright/test';
import type { DeckReader } from '../../src/deck/reader';
import type { DeckSound } from '../../src/deck/sound';
import type { DeckWorld } from '../../src/deck/world';

interface Beat { reader: DeckReader; origin: { x: number; y: number }; pxPerMm: number; world: DeckWorld | null; sound: DeckSound | null; time: number }
declare global { interface Window { beat: Beat } }

test.use({ viewport: { width: 820, height: 1180 }, launchOptions: { args: ['--mute-audio'] } });
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

async function open(page: Page, query: string, level: string): Promise<void> {
  await page.goto(`/play/deck/?debug${query}`);
  await page.waitForSelector('[data-drawn]');
  await page.getByRole('button', { name: level }).click();
}
async function play(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('.beat')).toHaveAttribute('data-phase', 'playing', { timeout: 20_000 });
}

test('the end of a set is played, scored and remembered', async ({ page }) => {
  await open(page, '&sim=1&auto&from=67', 'Hard');
  await play(page);
  await expect(page.locator('.beat')).toHaveAttribute('data-phase', 'over', { timeout: 25_000 });
  await expect(page.getByRole('img', { name: '5 out of 5 stars' })).toBeVisible();
  const total = await page.locator('.total').textContent();
  expect(await page.evaluate(() => window.beat.world!.counts.miss)).toBe(0);
  await page.getByRole('button', { name: 'Change music' }).click();
  await expect(page.getByText(`Your best is ${total}`)).toBeVisible();
});

test('the music starts where the notes expect it, and stops with the game', async ({ page }) => {
  await open(page, '&sim=1', 'Easy');
  await play(page);
  const lead = await page.evaluate(() => window.beat.time);
  expect(lead).toBeLessThan(-1.5);
  const starts = await page.evaluate(() => (window.beat.sound as unknown as { now: { start: number }[] }).now.map((t) => t.start));
  for (const s of starts) { expect(s).toBeGreaterThan(0.249); expect(s).toBeLessThan(0.31); }
  await page.waitForFunction(() => window.beat.time > 1);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  const at = await page.evaluate(() => window.beat.time);
  await page.waitForTimeout(500);
  expect(Math.abs(await page.evaluate(() => window.beat.time) - at)).toBeLessThan(0.05);
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.waitForFunction((t) => window.beat.time > t + 0.3, at);
});

test('the keyboard hits the pads on the beat', async ({ page }) => {
  await open(page, '&sim=1', 'Easy');
  await play(page);
  // Pressed from inside the page, so that a busy computer can't make them late.
  await page.evaluate(() => new Promise<void>((done) => {
    const step = () => {
      const { world, time } = window.beat, n = world!.notes.find((k) => k.state !== 'done')!;
      if (time >= world!.startS(n)) dispatchEvent(new KeyboardEvent('keydown', { code: n.control === 'pad1' ? 'KeyF' : 'KeyJ' }));
      if (world!.notes.filter((k) => k.state === 'done').length >= 4) done(); else requestAnimationFrame(step);
    };
    step();
  }));
  const { counts, score } = await page.evaluate(() => window.beat.world!);
  expect(counts.miss).toBe(0);
  expect(score).toBeGreaterThan(200);
});

test('two fingers can hit both pads while a third scratches, and a slider never jumps to a finger', async ({ page }) => {
  await open(page, '&sim=0', 'Hard');
  await play(page);
  const got = await page.evaluate(() => {
    const { origin: o, pxPerMm: s, reader: r } = window.beat, target = document.querySelector('.surface')!, box = target.getBoundingClientRect();
    const down = new Map<number, Touch>();
    const send = (type: string, id: number, x: number, y: number) => {
      const t = new Touch({ identifier: id, target, clientX: box.left + o.x + x * s, clientY: box.top + o.y + y * s });
      if (type === 'touchend') down.delete(id); else down.set(id, t);
      const touches = [...down.values()];
      target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches, targetTouches: touches, changedTouches: [t] }));
    };
    send('touchstart', 1, -60, -10); send('touchmove', 1, -34, -36);
    send('touchstart', 2, 15, 5); send('touchstart', 3, 40, 5);
    const held = [r.turns.platter, r.pads.pad1, r.pads.pad2].map((c) => c.held), turned = r.turns.platter.turned;
    for (const id of [1, 2, 3]) send('touchend', id, 0, 0);
    const before = r.slides.cross.level;
    send('touchstart', 4, 0, 39.5);
    const touched = r.slides.cross.level;
    send('touchmove', 4, 25, 39.5);
    return { held, turned, before, touched, after: r.slides.cross.level };
  });
  expect(got.held).toEqual([true, true, true]);
  expect(got.turned).toBeCloseTo(90, 0);
  expect([got.before, got.touched]).toEqual([0, 0]);
  expect(got.after).toBeCloseTo(0.5, 1);
});

test('the sound check measures how late the taps are', async ({ page }) => {
  await open(page, '&sim=1', 'Easy');
  await page.getByRole('button', { name: 'Sound check' }).click();
  await page.evaluate(() => new Promise<void>((done) => {
    const tap = document.querySelector('.tap')!;
    // Every 600 ms, starting 600 ms after the check does.
    const s = window.beat.sound as unknown as { ctx: AudioContext }, first = s.ctx.currentTime + 0.6;
    let n = 0;
    const step = () => {
      if (s.ctx.currentTime > first + n * 0.6 + 0.2) { tap.dispatchEvent(new MouseEvent('mousedown', { cancelable: true })); n++; }
      if (n < 15) requestAnimationFrame(step); else done();
    };
    step();
  }));
  await expect(page.getByText(/Your taps were \d+ ms late/)).toBeVisible({ timeout: 5000 });
  const delay = await page.evaluate(() => Number(localStorage.getItem('rocket-blaster.deck.delay')));
  expect(delay).toBeGreaterThan(0.1); expect(delay).toBeLessThan(0.3);
});

test('the menu fits, and keeps clear of a printed deck', async ({ page }) => {
  for (const [width, height, sim] of [[820, 1180, 0], [690, 760, 0], [1280, 700, 1], [390, 780, 0]] as const) {
    await page.setViewportSize({ width, height });
    await open(page, `&sim=${sim}`, 'Easy');
    for (const printed of sim ? [false] : [false, true]) {
      if (printed) await page.getByRole('button', { name: 'Printed deck' }).click();
      const { over, bottom, room } = await page.locator('.menu').evaluate((m) => ({
        over: m.scrollHeight - m.clientHeight, bottom: m.getBoundingClientRect().bottom, room: window.beat.origin.y - 51 * window.beat.pxPerMm,
      }));
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/beat-menu-${width}${printed ? '-printed' : ''}.png` });
      if (width === 820 || !printed) expect(over, `${width} by ${height}, printed ${printed}`).toBeLessThanOrEqual(0);
      if (width === 820 && printed) expect(bottom).toBeLessThanOrEqual(room);
      if (printed) await page.getByRole('button', { name: 'Fingers' }).click();
    }
  }
});

test('the whole game runs under the security rules that the website is served with', async ({ page }) => {
  const refused: string[] = [];
  page.on('console', (m) => { if (/Content Security|Refused/.test(m.text())) refused.push(m.text()); });
  await page.goto('http://localhost:5198/play/deck/?sim=1&debug');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('.beat')).toHaveAttribute('data-phase', 'playing', { timeout: 20_000 });
  await page.waitForFunction(() => (window.beat.sound as unknown as { scratcher: unknown }).scratcher !== null);
  expect(refused).toEqual([]);
});
