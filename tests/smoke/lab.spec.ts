import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

const status = (page: Page) => page.locator('[data-id="status"]');
const readout = (page: Page, name: string) =>
  page.locator(`[data-id="readout"] dt:text-is("${name}") + dd`);

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => { throw e; });
});

test('simulator: move, rotate, fire, release and lift', async ({ page }) => {
  await page.goto('/play/?sim=1');
  await page.getByRole('button', { name: 'Touch Lab' }).click();
  await expect(status(page)).toHaveText('TRACKING');

  await page.mouse.move(400, 300);
  await expect(readout(page, 'Position')).toHaveText('80.0, 60.0 mm');
  await page.mouse.wheel(0, 360); // 90 degrees
  await expect(readout(page, 'Heading')).toHaveText(/^(89|90|91)\./);

  await page.mouse.down();
  await expect(readout(page, 'Trigger')).toHaveText('DOWN, 1 presses');
  await page.mouse.up();
  await expect(readout(page, 'Trigger')).toHaveText('up, 1 presses');

  await page.keyboard.press('r');
  await expect(status(page)).toHaveText('RELEASED');
  await page.keyboard.press('r');
  await expect(status(page)).toHaveText('TRACKING');
  await page.waitForTimeout(200);
  await page.keyboard.press('l');
  await expect(status(page)).toHaveText('LIFTED');
  await page.keyboard.press('l');
  await expect(status(page)).toHaveText('TRACKING');
  await expect(page.locator('[data-id="losses"] li').first()).toContainText('LIFTED over 25.0 ms');
  await expect(page.locator('[data-id="verdict"]')).toHaveText('Lifted');
  await expect(page.locator('[data-id="verdictWhy"]')).toHaveText('The 4 pads left over 25 ms');
});

test('calibration corrects a wrong scale', async ({ page }) => {
  await page.goto('/play/?sim=1&simScale=7#lab');
  await expect(status(page)).toHaveText('ABSENT');
  await page.getByRole('button', { name: 'Calibrate' }).click();
  await expect(page.locator('[data-id="scale"]')).toHaveText('7.000 px per mm, calibrated');
  await expect(status(page)).toHaveText('TRACKING');
  await page.reload();
  await expect(page.locator('[data-id="scale"]')).toContainText('7.000');
});

test('the lift setting is shared with the tracker and remembered', async ({ page }) => {
  await page.goto('/play/?sim=1#lab');
  await expect(status(page)).toHaveText('TRACKING');
  await page.locator('[data-id="spread"]').fill('40');
  await page.locator('[data-id="spread"]').blur();
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await expect(status(page)).toHaveText('TRACKING');
    await page.waitForTimeout(300);
    await page.keyboard.press('l'); // the simulator's pads leave over 25 ms
    await expect(status(page)).toHaveText('RELEASED');
    await expect(page.locator('[data-id="verdict"]')).toHaveText('Released');
    await page.keyboard.press('l');
  }
});

test('labelled test, export, and replay', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/play/?sim=1#lab');
  await page.getByRole('button', { name: 'Start test' }).click();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(800);
    await page.keyboard.press(i < 10 ? 'r' : 'l');
    await page.waitForTimeout(100);
    await page.keyboard.press(i < 10 ? 'r' : 'l');
  }
  await expect(page.locator('[data-id="result"]'))
    .toContainText('Pads left over 0 ms when you let go and 25 ms when you lifted');
  await expect(page.locator('[data-id="result"]')).toContainText('It gets 100% right at 18 ms');
  await expect(page.locator('[data-id="trials"]')).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const path = await (await download).path();
  const trace = JSON.parse(readFileSync(path, 'utf8'));
  expect(trace.marks).toHaveLength(20);
  if (process.env.SAVE_TRACE) writeFileSync(process.env.SAVE_TRACE, JSON.stringify(trace));

  await page.getByRole('button', { name: 'Replay' }).click();
  await expect(page.getByRole('button', { name: 'Stop replay' })).toBeVisible();
  await expect(status(page)).toHaveText('RELEASED');
});

test('guessing: it says what you did, and you keep score', async ({ page }) => {
  await page.goto('/play/?sim=1#lab');
  await expect(status(page)).toHaveText('TRACKING');
  const verdict = page.locator('[data-id="verdict"]');
  const score = page.locator('[data-id="score"]');
  const right = page.getByRole('button', { name: 'Right', exact: true });
  const wrong = page.getByRole('button', { name: 'Wrong', exact: true });
  await page.getByRole('button', { name: 'Guess mine' }).click();
  await expect(right).toBeHidden();

  const go = async (key: string) => {
    await page.waitForTimeout(250);
    await page.keyboard.press(key);
  };
  await go('l');
  await expect(verdict).toHaveText('Lifted');
  await go('l'); // back down, then let go before marking: the first guess stays up
  await go('r');
  await page.waitForTimeout(100);
  await expect(verdict).toHaveText('Lifted');
  await right.click();
  await expect(right).toBeHidden();
  await go('r');
  await go('r');
  await expect(verdict).toHaveText('Released');
  await wrong.click();
  await expect(score).toHaveText('1 of 2 right: lifts 1 of 2, releases 0 of 0');
  await go('r');
  await go('r');
  await right.click();
  await expect(score).toHaveText('2 of 3 right: lifts 1 of 2, releases 1 of 1');
  if (process.env.SHOTS) {
    await go('r');
    await go('l');
    await expect(right).toBeVisible();
    await page.screenshot({ path: `${process.env.SHOTS}/guess1.png` });
  }

  await page.getByRole('button', { name: 'Stop guessing' }).click();
  await expect(right).toBeHidden();
  await expect(page.locator('[data-id="result"]'))
    .toContainText('Pads left over 0 ms when you let go and 0 to 25 ms when you lifted');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/guess2.png` });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const trace = JSON.parse(readFileSync(await (await download).path(), 'utf8'));
  expect(trace.marks.map((m: { label: string }) => m.label)).toEqual(['lift', 'lift', 'release']);
});

test.describe('real touch events', () => {
  test.use({ hasTouch: true });

  test('the touch counter keeps the most it has seen, and says when touches are cancelled', async ({ page }) => {
    await page.goto('/play/#lab');
    const send = (type: string, count: number, changed: number) => page.evaluate(({ type, count, changed }) => {
      const target = document.querySelector('.surface')!;
      const touch = (_: unknown, identifier: number) => new Touch({
        identifier, target, clientX: 40 + identifier * 30, clientY: 200,
      });
      const active = Array.from({ length: count }, touch);
      target.dispatchEvent(new TouchEvent(type, {
        cancelable: true, bubbles: true, touches: active, targetTouches: active,
        changedTouches: Array.from({ length: changed }, touch),
      }));
    }, { type, count, changed });
    const count = page.locator('[data-id="count"]'), dropped = page.locator('[data-id="dropped"]');
    await expect(count).toHaveText('0 now, 0 at most');
    for (let n = 1; n <= 11; n++) await send('touchstart', n, 1);
    await expect(count).toHaveText('11 now, 11 at most');
    await send('touchend', 4, 7);
    await expect(count).toHaveText('4 now, 11 at most');
    await expect(dropped).toContainText('cancelled any touches');
    await send('touchcancel', 0, 4);
    await expect(dropped).toHaveText('The screen cancelled every touch when there were 4.');
    if (process.env.SHOTS) {
      await count.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.SHOTS}/counter.png` });
    }
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(count).toHaveText('0 now, 0 at most');
    await expect(dropped).toContainText('cancelled any touches');
  });

  test('the DOM source tracks pads, fires, and tells a lift from a release', async ({ page }) => {
    await page.goto('/play/#lab');
    const scale = Number((await page.locator('[data-id="scale"]').textContent())!.split(' ')[0]);
    // Dispatched in the page, because the debug protocol cannot report several
    // pads in one event. `down` lists the pads still on the glass afterwards.
    const send = (type: string, down: string[], x = 400) =>
      page.evaluate(({ type, down, x, scale }) => {
        const pads: Record<string, [number, number]> = {
          TAIL: [-13, 0], LEFT: [4.4, -13.1], RIGHT: [4.4, 13.1], LIFT: [0, 0], FIRE: [17.2, 0],
        };
        const target = document.querySelector('.surface')!;
        const w = window as unknown as { pads?: string[] };
        const before = w.pads ?? [];
        w.pads = down;
        const touch = (p: string) => new Touch({
          identifier: Object.keys(pads).indexOf(p), target,
          clientX: x + pads[p]![0] * scale, clientY: 400 + pads[p]![1] * scale,
          radiusX: 12.5, radiusY: 11, force: 0.4375,
        });
        const active = down.map(touch);
        const changed = type === 'touchmove' ? down
          : type === 'touchstart' ? down.filter((p) => !before.includes(p))
            : before.filter((p) => !down.includes(p));
        const event = new TouchEvent(type, {
          cancelable: true, bubbles: true, touches: active, targetTouches: active,
          changedTouches: changed.map(touch),
        });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      }, { type, down, x, scale });
    const rest = ['TAIL', 'LEFT', 'RIGHT', 'LIFT'];

    expect(await send('touchstart', rest)).toBe(true); // preventDefault was called
    await expect(status(page)).toHaveText('TRACKING');
    await send('touchmove', rest, 450);
    await expect(readout(page, 'Position')).toContainText((450 / scale).toFixed(1));
    await send('touchstart', [...rest, 'FIRE'], 450);
    await expect(readout(page, 'Trigger')).toHaveText('DOWN, 1 presses');
    await send('touchend', rest, 450);
    await expect(readout(page, 'Trigger')).toHaveText('up, 1 presses');

    await send('touchend', []);
    await expect(status(page)).toHaveText('RELEASED');
    await send('touchstart', rest);
    await expect(status(page)).toHaveText('TRACKING');
    await send('touchend', ['LIFT']);
    await expect(status(page)).toHaveText('LIFTED'); // LIFT held past 120 ms
    await send('touchend', []);
    await send('touchstart', rest);
    await expect(status(page)).toHaveText('TRACKING');
    await send('touchcancel', []);
    await expect(page.locator('[data-id="losses"] li').first()).toContainText('cancelled by the system');

    // A centre pad that never registers: nothing is tracked, but the pads are still timed.
    const outer = rest.slice(0, 3);
    const verdict = page.locator('[data-id="verdict"]');
    await send('touchstart', outer);
    await page.waitForTimeout(400);
    await send('touchend', []);
    await expect(verdict).toHaveText('Released');
    await expect(page.locator('[data-id="verdictWhy"]')).toHaveText('All 3 pads left together');
    await send('touchstart', outer);
    await page.waitForTimeout(400);
    await send('touchend', ['TAIL']);
    await page.waitForTimeout(60);
    await send('touchend', []);
    await expect(verdict).toHaveText('Lifted');
    await expect(status(page)).not.toHaveText('TRACKING');

    // A recording keeps the size and pressure of every touch.
    const record = page.locator('[data-id="record"]');
    await record.click();
    await send('touchstart', rest);
    await send('touchend', []);
    await record.click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export JSON' }).click();
    const trace = JSON.parse(readFileSync(await (await download).path(), 'utf8'));
    expect(trace.frames[0].touches).toHaveLength(4);
    expect(trace.frames[0].touches[0]).toMatchObject({ radiusX: 12.5, radiusY: 11, force: 0.4375 });
  });
});
