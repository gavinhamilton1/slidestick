import { expect, test, type Page } from '@playwright/test';
import type { Charge } from '../../src/clash/charge';
import type { Look } from '../../src/clash/look';
import type { ClashScene } from '../../src/clash/scene';
import type { ClashWorld } from '../../src/clash/world';

declare global {
  interface Window { clash: { scene: ClashScene; look: Look; charge: Charge; world: () => ClashWorld; phase: () => string; again: () => void } }
}

const stage = (page: Page) => page.locator('.clash');
const says = (page: Page) => page.locator('.says');
const state = (page: Page) => page.evaluate(() => window.clash.world().state);
const card = (page: Page, side: 0 | 1, name: string) =>
  page.locator(`.team[data-side="${side}"] .card`).filter({ has: page.locator('strong', { hasText: name }) });
const middle = (page: Page, side: 0 | 1, box: number) =>
  page.evaluate(([s, b]) => window.clash.scene.boxMiddle(s as 0 | 1, b!), [side, box]);
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/clash-${name}.png` });
};
async function press(page: Page, side: 0 | 1, box: number): Promise<void> {
  const surface = (await page.locator('.surface').boundingBox())!, at = await middle(page, side, box);
  await page.mouse.move(surface.x + at.x, surface.y + at.y);
  await page.mouse.down();
}

/** Plays every round from inside the page, choosing a card and holding a box as a person would. */
async function playBattle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const me = window.clash.look.home;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const surface = document.querySelector<HTMLElement>('.surface')!;
    surface.setPointerCapture = () => {};
    const send = (el: Element, type: string, at = { x: 0, y: 0 }) => {
      const r = surface.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent(type, { clientX: r.left + at.x, clientY: r.top + at.y, bubbles: true }));
    };
    for (let i = 0; i < 4000 && window.clash.phase() !== 'menu'; i++) {
      await wait(10);
      if (window.clash.phase() !== 'pick' || window.clash.charge.who[me]) continue;
      const ready = document.querySelector(`.team[data-side="${me}"] .card:is([data-state="ready"], [data-state="chosen"])`);
      if (ready) send(ready, 'pointerdown');
      send(surface, 'pointerdown', window.clash.scene.boxMiddle(me, i % 3));
    }
  });
}

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => { throw e; });
  page.on('console', (m) => { if (m.type() === 'error') throw new Error(m.text()); });
});

test('two people with a mouse: each charges in secret, and pieces rest afterwards', async ({ page }) => {
  await page.goto('/play/clash/?sim=1&debug=1&seed=5');
  await expect(page.locator('.how li')).toHaveCount(4);
  await expect(page.locator('.cast li')).toHaveCount(4);
  await shot(page, 'menu');
  await page.getByRole('button', { name: 'Person' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(says(page)).toHaveText('Teal: choose a card!');
  await card(page, 0, 'Guard').click(); // the Guard can play like anybody else
  await expect(card(page, 0, 'Guard')).toHaveAttribute('aria-pressed', 'true');
  await card(page, 0, 'Dragon').click();
  await expect(card(page, 0, 'Dragon')).toHaveAttribute('aria-pressed', 'true');

  // Letting go early drains the ring.
  await press(page, 0, 1);
  await expect.poll(() => page.evaluate(() => window.clash.charge.level[0])).toBeGreaterThan(0.1);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.clash.charge.level[0])).toBe(0);

  // A full ring stays full, and hides who it is from Orange.
  await press(page, 0, 1);
  await expect(says(page)).toHaveText('Orange: choose a card!');
  await page.mouse.up();
  await expect(card(page, 0, 'Dragon')).toHaveAttribute('aria-pressed', 'false');
  await shot(page, 'secret');
  await card(page, 1, 'Runner').click();
  await press(page, 1, 2);
  await expect(stage(page)).toHaveAttribute('data-phase', 'clash');
  await page.mouse.up();
  expect((await state(page)).rest).toEqual([2, 0, 0, 0, 0, 0, 0, 1]);
  await expect(stage(page)).toHaveAttribute('data-phase', 'pick', { timeout: 10_000 });
  await card(page, 0, 'Dragon').click();
  await expect(says(page)).toHaveText('The Dragon is resting for 2 rounds.');
  await expect(card(page, 0, 'Dragon')).toContainText(/2\s*Dragon.*Resting/);
  await expect(card(page, 1, 'Runner')).toContainText(/1\s*Runner.*Recharging/);
});

test('against the computer, all the way to the end and into another game', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/play/clash/?sim=1&debug=1&fast=1&seed=11');
  await page.getByRole('button', { name: 'Computer' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  // The best of three takes two or three battles.
  for (let battle = 1; ; battle++) {
    expect(battle).toBeLessThan(6);
    await playBattle(page);
    await expect(page.locator('.menu h1')).toHaveText(/this battle!|the match!|draw/);
    if (battle === 1) await shot(page, 'battle');
    if (await page.locator('.menu h1', { hasText: 'the match' }).count()) { expect(battle).toBeGreaterThan(1); break; }
    await page.getByRole('button', { name: 'Next battle' }).click();
  }
  await expect(page.locator('.menu')).toContainText(/took the Time Crystal home|was knocked out/);
  await shot(page, 'over');
  await page.getByRole('button', { name: 'Play again' }).click();
  expect(await page.evaluate(() => window.clash.world().state.energy)).toEqual([0, 0]);
  await expect(page.getByRole('img', { name: '0 of 2 battles won' })).toHaveCount(2);
  await expect(stage(page)).toHaveAttribute('data-phase', 'pick');
});

test('you can play the robots, in either colour, and you still sit on the left', async ({ page }) => {
  await page.goto('/play/clash/?sim=1&debug=1&seed=5');
  await page.getByRole('button', { name: 'Computer' }).click();
  await page.getByRole('button', { name: 'Robots', exact: true }).click();
  await page.getByRole('button', { name: 'Orange Medieval and Teal Robots' }).click();
  await expect(page.locator('.team[data-side="1"] header strong')).toHaveText('Teal');
  // It is remembered.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Robots', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.team[data-side="1"]')).toHaveAttribute('data-seat', '0');
  expect((await middle(page, 1, 0)).x).toBeLessThan((await middle(page, 0, 0)).x);
  // The medieval cards are the computer's.
  await card(page, 0, 'Dragon').click();
  await expect(card(page, 0, 'Dragon')).toHaveAttribute('aria-pressed', 'false');
  await card(page, 1, 'Drone').click();
  await press(page, 1, 0);
  await expect(stage(page)).toHaveAttribute('data-phase', 'clash');
  await page.mouse.up();
  expect((await state(page)).rest[6]).toBe(2);
  await shot(page, 'robots');
  await expect(stage(page)).toHaveAttribute('data-phase', 'pick', { timeout: 10_000 });
  // With two people there is a set each, so there is nothing to choose.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Person' }).click();
  await expect(page.getByRole('button', { name: 'Robots', exact: true })).toBeDisabled();
  await expect(page.locator('.team[data-side="0"]')).toHaveAttribute('data-seat', '0');
});

test('the games menu opens it, and it goes back there', async ({ page }) => {
  await page.goto('/play/?sim=1');
  await page.getByRole('link', { name: 'Play Portal Clash' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await page.getByRole('link', { name: 'All games' }).click();
  await expect(page.getByRole('button', { name: 'Play Rocket Blaster' })).toBeVisible();
});

test('works under the security rules that the website is served with', async ({ page }) => {
  const reply = await page.goto('http://localhost:5198/play/clash/?sim=1&debug=1');
  expect(reply!.headers()['content-security-policy']).toContain("script-src 'self' 'unsafe-inline'");
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});

test.describe('on a touchscreen with printed pieces', () => {
  test.use({ hasTouch: true, viewport: { width: 780, height: 690 } }); // about a folding phone, opened out

  test('two people hold a piece each, then a finger each', async ({ page }) => {
    const { boardSet } = await import('../../src/piece/profiles');
    await page.goto('/play/clash/?sim=0&debug=1&seed=5');
    await expect(page.getByRole('button', { name: 'Start' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Person' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    const pxPerMm = 132 / 25.4; // the iPad guess, until it is calibrated
    let first = 0;
    const send = (type: string, points: number[][]) => page.evaluate(({ type, points, first }) => {
      const target = document.querySelector('.surface')!, b = target.getBoundingClientRect();
      const touches = points.map(([x, y], i) => new Touch({ identifier: first + i, target, clientX: b.left + x!, clientY: b.top + y! }));
      const now = type === 'touchend' ? [] : touches;
      target.dispatchEvent(new TouchEvent(type, { cancelable: true, bubbles: true, touches: now, targetTouches: now, changedTouches: touches }));
    }, { type, points, first });
    const pads = (base: number, { x, y }: { x: number; y: number }) =>
      boardSet[base]!.pads.map((p) => [x + p.x * pxPerMm, y + p.y * pxPerMm]);
    const holdUntil = async (points: number[][], phase: string) => {
      await send('touchstart', points);
      for (let i = 0; i < 60 && (await stage(page).getAttribute('data-phase')) !== phase; i++) {
        await page.waitForTimeout(50);
        await send('touchmove', points);
      }
      await expect(stage(page)).toHaveAttribute('data-phase', phase);
    };

    // A piece in the other side's box doesn't count.
    const wrong = pads(6, await middle(page, 0, 0));
    await send('touchstart', wrong);
    await expect(says(page)).toHaveText('The Drone goes in one of Orange’s boxes.');
    await send('touchend', wrong);
    first += 20;

    // The Hero is base 3 and the Rover is base 5.
    const both = [...pads(2, await middle(page, 0, 0)), ...pads(4, await middle(page, 1, 2))];
    await holdUntil(both, 'clash');
    expect((await state(page)).rest).toEqual([0, 0, 1, 0, 1, 0, 0, 0]);
    // The pieces are there on the glass, so no champions are drawn, only their numbers and the shots.
    const drawn = () => page.evaluate(() => (window.clash.scene as unknown as { puppets: { visible: boolean }[] }).puppets.filter((c) => c.visible).length);
    for (const [i, ms] of [1300, 450, 700, 600].entries()) {
      expect(await drawn()).toBe(0);
      await page.waitForTimeout(ms);
      await shot(page, `pieces-${i}`);
    }
    // Still down, so they have to be let go before the next round.
    await expect(stage(page)).toHaveAttribute('data-phase', 'letgo', { timeout: 10_000 });
    await expect(says(page)).toHaveText('Now let go!');
    await send('touchend', both);
    first += 20;
    await expect(stage(page)).toHaveAttribute('data-phase', 'pick');

    // Fingers work too, once a card is chosen. The Rover got back, so Orange's next shot has a box ruled out.
    await page.evaluate(() => { window.clash.world().aim = () => [2, 1]; });
    await card(page, 0, 'Dragon').tap();
    await card(page, 1, 'Drone').tap();
    const a = await middle(page, 0, 1), b = await middle(page, 1, 0), fingers = [[a.x, a.y], [b.x, b.y]];
    await holdUntil(fingers, 'clash');
    await page.waitForTimeout(300);
    expect(await drawn()).toBe(2);
    const after = await state(page);
    expect(after.rest).toEqual([2, 0, 0, 0, 0, 0, 2, 0]);
    expect(after.pieces[0]!.defence).toBe(4);
    await page.waitForTimeout(500);
    await shot(page, 'ruled-out');
    await send('touchend', fingers);
  });
});
