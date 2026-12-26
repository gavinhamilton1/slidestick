import { expect, test, type Page } from '@playwright/test';
import type { Charge } from '../../src/clash/charge';
import type { Look } from '../../src/clash/look';
import type { ClashScene } from '../../src/clash/scene';
import type { ClashWorld } from '../../src/clash/world';
import { CONFIG } from '../../src/config';

declare global {
  interface Window { clash: { scene: ClashScene; look: Look; charge: Charge; world: () => ClashWorld; phase: () => string; again: () => void } }
}

const stage = (page: Page) => page.locator('.clash');
const says = (page: Page) => page.locator('.says');
const saysFar = (page: Page) => page.locator('.says-far'); // the same, for the player at the other end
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

const pxPerMm = 132 / 25.4; // the iPad guess, until it is calibrated
/** Puts touches on the board, in pixels from its corner. */
function glass(page: Page) {
  let first = 0;
  const send = (type: string, points: number[][]) => page.evaluate(({ type, points, first }) => {
    const target = document.querySelector('.surface')!, b = target.getBoundingClientRect();
    const touches = points.map(([x, y], i) => new Touch({ identifier: first + i, target, clientX: b.left + x!, clientY: b.top + y! }));
    const now = type === 'touchend' ? [] : touches;
    target.dispatchEvent(new TouchEvent(type, { cancelable: true, bubbles: true, touches: now, targetTouches: now, changedTouches: touches }));
  }, { type, points, first });
  const lift = async (points: number[][]) => { await send('touchend', points); first += 20; };
  const holdUntil = async (points: number[][], phase: string) => {
    await send('touchstart', points);
    for (let i = 0; i < 60 && (await stage(page).getAttribute('data-phase')) !== phase; i++) {
      await page.waitForTimeout(50);
      await send('touchmove', points);
    }
    await expect(stage(page)).toHaveAttribute('data-phase', phase);
  };
  return { send, holdUntil, lift };
}

/** Plays every round from inside the page, choosing a card and holding a box as a person would. */
async function playBattle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const me = 0;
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
  await expect(page.locator('.how li')).toHaveCount(5);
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
  expect((await state(page)).rest).toEqual([2, 0, 0, 0, 0, 1, 0, 0]);
  await expect(stage(page)).toHaveAttribute('data-phase', 'pick', { timeout: 10_000 });
  await card(page, 0, 'Dragon').click();
  await expect(says(page)).toHaveText('The Dragon is resting for 2 rounds.');
  await expect(card(page, 0, 'Dragon')).toContainText(/2\s*Dragon.*Resting/);
  await expect(card(page, 1, 'Runner')).toContainText(/1\s*Runner.*Recharging/);
});

test('the Dragon and the Knight can each fire from the crystal once', async ({ page }) => {
  await page.goto('/play/clash/?sim=1&debug=1&seed=5');
  await page.getByRole('button', { name: 'Person' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(says(page)).toHaveText('Teal: choose a card!');
  const gems = (side: 0 | 1) => page.locator(`.team[data-side="${side}"] .gem:visible`), CRYSTAL = 3;
  await expect(gems(0)).toHaveCount(2);
  await card(page, 0, 'Guard').click();
  await press(page, 0, CRYSTAL);
  await expect(says(page)).toHaveText('Only the Dragon and the Knight can use the crystal!');
  await page.mouse.up();
  await card(page, 0, 'Dragon').click();
  await expect(says(page)).toHaveText('Teal: press and hold a box or the crystal!');
  await shot(page, 'crystal-offer');
  await press(page, 0, CRYSTAL);
  await expect(says(page)).toHaveText('Orange: choose a card!');
  await page.mouse.up();
  await card(page, 1, 'Drone').click();
  await expect(says(page)).toHaveText('Orange: press and hold a box!'); // as there's only room for one
  await press(page, 1, CRYSTAL);
  await expect(says(page)).toHaveText('Teal is on the crystal!');
  await page.mouse.up();
  await page.evaluate(() => { const w = window.clash.world(); w.state.marks[0] = 2; w.aim = () => [0, 2]; }); // the Drone hits its marker
  await press(page, 1, 1);
  await expect(stage(page)).toHaveAttribute('data-phase', 'clash');
  await page.mouse.up();
  for (let i = 0; process.env.SHOTS && i < 8; i++) { await page.waitForTimeout(350); await shot(page, `crystal-${i}`); }
  const { pieces, energy } = await state(page);
  expect([pieces[0]!.defence, pieces[4]!.defence]).toEqual([6, 6]); // half of their 4 each, as the Dragon is on the crystal
  expect(energy).toEqual([1, 1]);
  await expect(stage(page)).toHaveAttribute('data-phase', 'pick', { timeout: 10_000 });
  await expect(gems(0)).toHaveCount(1);
  await expect(gems(1)).toHaveCount(2);
  await page.evaluate(() => { window.clash.world().state.rest.fill(0); });
  await card(page, 0, 'Dragon').click();
  await press(page, 0, CRYSTAL);
  await expect(says(page)).toHaveText('The Dragon has had its crystal shot!');
});

test('when the computer is on the crystal first, you have to use a box', async ({ page }) => {
  await page.goto('/play/clash/?sim=1&debug=1&seed=5');
  await page.getByRole('button', { name: 'Computer' }).click();
  await page.getByRole('button', { name: 'Hard' }).click(); // which goes there straight away
  await page.getByRole('button', { name: 'Start' }).click();
  await card(page, 0, 'Dragon').click();
  await expect(says(page)).toHaveText('Press and hold a box!');
  await press(page, 0, 3);
  await expect(says(page)).toHaveText('Orange is on the crystal!');
  await page.mouse.up();
  await press(page, 0, 0);
  await expect(stage(page)).toHaveAttribute('data-phase', 'clash');
  expect((await state(page)).used.filter(Boolean)).toHaveLength(1);
  expect((await state(page)).energy[1]).toBe(1);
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

const pickSet = (page: Page, who: string, set: string) => page.getByRole('group', { name: who, exact: true }).getByRole('button', { name: set }).click();
const NAMES = {
  Medieval: ['Dragon', 'Knight', 'Scout', 'Guard'], Robots: ['Drone', 'Runner', 'Rover', 'Blocker'],
  Magic: ['Phoenix', 'Sorcerer', 'Witch', 'Dwarf'], Military: ['Jet', 'Ranger', 'Soldier', 'Tank'],
};

test('you can play either squad with any figures, and you still sit on the left', async ({ page }) => {
  await page.goto('/play/clash/?sim=1&debug=1&seed=5');
  await page.getByRole('button', { name: 'Computer' }).click();
  await pickSet(page, 'A squad, Teal (you)', 'Military');
  await pickSet(page, 'B squad, Orange (the computer)', 'Magic');
  await pickSet(page, 'You play', 'B squad');
  await expect(page.locator('.cast')).toContainText('Phoenix and Jet');
  await expect(page.locator('.rest-note')).toContainText('the Phoenix and the Jet need 2');
  await shot(page, 'menu-sets');
  // It is remembered.
  await page.reload();
  await expect(page.getByRole('group', { name: 'B squad, Orange (you)' }).getByRole('button', { name: 'Magic' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.team[data-side="0"] header strong')).toHaveText('Orange');
  await expect(page.locator('.team[data-side="1"] header')).toContainText('Military');
  expect((await middle(page, 0, 0)).x).toBeLessThan((await middle(page, 1, 0)).x);
  // The military cards are the computer's.
  await card(page, 1, 'Jet').click();
  await expect(card(page, 1, 'Jet')).toHaveAttribute('aria-pressed', 'false');
  await card(page, 0, 'Phoenix').click();
  await press(page, 0, 0);
  await expect(stage(page)).toHaveAttribute('data-phase', 'clash');
  await page.mouse.up();
  expect((await state(page)).rest[0]).toBe(2);
  await expect(stage(page)).toHaveAttribute('data-phase', 'pick', { timeout: 10_000 });
  // With two people they each choose a set, and Teal is always on the left.
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Change match' }).click();
  await page.getByRole('button', { name: 'Person' }).click();
  await expect(page.getByRole('group', { name: 'You play' }).getByRole('button', { name: 'B squad' })).toBeDisabled();
  await pickSet(page, 'A squad, Teal', 'Robots');
  await pickSet(page, 'B squad, Orange', 'Robots');
  await expect(page.locator('.cast h2').first()).toHaveText('Drone');
  await expect(page.locator('.rest-note')).toContainText('the Drone needs 2');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.team[data-side="0"] header strong')).toHaveText('Teal');
  await expect(page.locator('.team[data-side="0"]')).toContainText('Rover');
  await expect(page.locator('.team[data-side="1"]')).toContainText('Rover');
});

test('it can be paused in the middle of a shot, and left', async ({ page }) => {
  await page.goto('/play/clash/?sim=1&debug=1&seed=5');
  await page.getByRole('button', { name: 'Start' }).click();
  await card(page, 0, 'Dragon').click();
  await press(page, 0, 0);
  await expect(stage(page)).toHaveAttribute('data-phase', 'clash');
  await page.mouse.up();
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  // Longer than a whole round takes.
  await page.waitForTimeout(7000);
  await expect(stage(page)).toHaveAttribute('data-phase', 'clash');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeHidden();
  await expect(stage(page)).toHaveAttribute('data-phase', 'pick', { timeout: 10_000 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Quit' }).click();
  await expect(page).toHaveURL(/\/play\/$/);
});

// Every champion fires at every other set's, in both colours. The jobs are in the order of the bases.
for (const [left, right] of [['Magic', 'Military'], ['Military', 'Magic'], ['Medieval', 'Medieval'], ['Robots', 'Medieval']] as const) {
  test(`${left} against ${right}: everybody fires`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(`/play/clash/?sim=1&debug=1&seed=5${process.env.SHOTS ? '' : '&fast=1'}`);
    await page.getByRole('button', { name: 'Person' }).click();
    await pickSet(page, 'A squad, Teal', left);
    await pickSet(page, 'B squad, Orange', right);
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(says(page)).toHaveText('Teal: choose a card!');
    for (let job = 0; job < 4; job++) {
      await page.evaluate(() => { const w = window.clash.world(); w.state.blocked = [null, null]; w.aim = () => [1, 1]; });
      for (const side of [0, 1] as const) {
        await card(page, side, NAMES[side === 0 ? left : right][job]!).click();
        await press(page, side, 1);
        await expect.poll(() => page.evaluate((s) => window.clash.phase() === 'clash' || window.clash.charge.level[s] === 1, side)).toBe(true);
        await page.mouse.up();
      }
      await expect(stage(page)).toHaveAttribute('data-phase', 'clash');
      if (process.env.SHOTS) for (const [i, ms] of [600, 900, 1200].entries()) {
        await page.waitForTimeout(ms - (i ? 200 : 0));
        await shot(page, `sets-${left}-${right}-${job}-${i}`);
      }
      await expect(stage(page)).toHaveAttribute('data-phase', 'pick', { timeout: 10_000 });
    }
  });
}

test('every name fits on its card, on any screen', async ({ page }) => {
  await page.goto('/play/clash/?sim=1&debug=1');
  await page.getByRole('button', { name: 'Person' }).click();
  for (const [left, right] of [['Magic', 'Military'], ['Medieval', 'Robots']] as const) {
    await pickSet(page, 'A squad, Teal', left);
    await pickSet(page, 'B squad, Orange', right);
    await expect(page.locator('.team[data-side="1"] header')).toContainText(right);
    for (const [width, height] of [[1180, 820], [820, 1180], [780, 690], [1000, 600], [920, 700]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(100);
      const cut = await page.locator('.about strong').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent));
      expect(cut, `${width} by ${height}`).toEqual([]);
    }
  }
});

test('the games menu opens it, and it goes back there', async ({ page }) => {
  await page.goto('/play/?sim=1');
  await page.getByRole('link', { name: 'Play Portal Clash' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await page.getByRole('link', { name: 'All games' }).click();
  await expect(page.getByRole('link', { name: 'Play Rocket Blaster' })).toBeVisible();
});

test('works under the security rules that the website is served with', async ({ page }) => {
  const reply = await page.goto('http://localhost:5198/play/clash/?sim=1&debug=1');
  expect(reply!.headers()['content-security-policy']).toContain("script-src 'self' 'unsafe-inline'");
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});

test.describe('on a touchscreen with printed pieces', () => {
  test.use({ hasTouch: true, viewport: { width: 780, height: 690 } }); // about a folding phone, opened out

  test('two people hold a piece each, then a finger each', async ({ page }) => {
    test.setTimeout(60_000); // it plays several rounds, which takes nearly half a minute
    const { boardSet } = await import('../../src/piece/profiles');
    await page.goto('/play/clash/?sim=0&debug=1&seed=5');
    await expect(page.getByRole('button', { name: 'Start' })).toBeInViewport({ ratio: 1 });
    await shot(page, 'menu-small');
    await page.getByRole('button', { name: 'Person' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    const { send, holdUntil, lift } = glass(page);
    const pads = (base: number, { x, y }: { x: number; y: number }) =>
      boardSet[base]!.pads.map((p) => [x + p.x * pxPerMm, y + p.y * pxPerMm]);

    // Each player reads from their own end, with their own cards in front of them.
    await expect(says(page)).toHaveText('Hold a piece in a box!');
    await expect(saysFar(page)).toHaveText('Hold a piece in a box!');
    const top = (sel: string) => page.locator(sel).evaluate((el) => el.getBoundingClientRect().top);
    expect(await top('.team[data-side="1"]')).toBeLessThan(await top('.surface'));
    expect(await top('.team[data-side="0"]')).toBeGreaterThan(await top('.surface'));
    expect(await top('.says-far')).toBeLessThan(await top('.says'));
    for (const sel of ['.team[data-side="1"]', '.says-far']) {
      expect(await page.locator(sel).evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a)).toBeCloseTo(-1);
    }
    // Any base with the right job will do. The B squad's flyer is B1, and here it is Teal's Dragon.
    const other = pads(4, await middle(page, 0, 0));
    await send('touchstart', other);
    await expect.poll(() => page.evaluate(() => window.clash.charge.who[0]?.id)).toBe(0);
    await lift(other);
    await expect.poll(() => page.evaluate(() => window.clash.charge.level[0])).toBe(0);

    // The Knight is on A2 and the Rover is on B3.
    const both = [...pads(1, await middle(page, 0, 0)), ...pads(6, await middle(page, 1, 2))];
    await holdUntil(both, 'clash');
    expect((await state(page)).rest).toEqual([0, 1, 0, 0, 0, 0, 1, 0]);
    // The pieces are there on the glass, so no champions are drawn, only their numbers and the shots.
    const drawn = () => page.evaluate(() => (window.clash.scene as unknown as { puppets: { visible: boolean }[] }).puppets.filter((c) => c.visible).length);
    for (const [i, ms] of [1300, 450, 700, 600].entries()) {
      expect(await drawn()).toBe(0);
      await page.waitForTimeout(ms);
      await shot(page, `pieces-${i}`);
    }
    // Still down, so they have to be taken off before the next round.
    await expect(stage(page)).toHaveAttribute('data-phase', 'letgo', { timeout: 10_000 });
    await expect(says(page)).toHaveText('Remove your pieces!');
    await expect(saysFar(page)).toHaveText('Remove your pieces!');
    await lift(both);
    await expect(stage(page)).toHaveAttribute('data-phase', 'pick');

    // Fingers work too, once a card is chosen. The Rover got back, so one of Teal's boxes is blocked.
    expect(await page.evaluate(() => {
      const w = window.clash.world(), was = w.state.blocked;
      w.state.blocked = [0, null];
      w.aim = () => [2, 1];
      return was[0] !== null;
    })).toBe(true);
    await card(page, 0, 'Dragon').tap();
    const shut = await middle(page, 0, 0);
    await send('touchstart', [[shut.x, shut.y]]);
    await expect(says(page)).toHaveText('That box is blocked!');
    await expect(saysFar(page)).toHaveText('Hold a piece in a box!'); // which isn't the other player's problem
    expect(await page.evaluate(() => window.clash.charge.who[0])).toBeNull();
    await shot(page, 'blocked');
    await lift([[shut.x, shut.y]]);
    await card(page, 1, 'Drone').tap();
    const a = await middle(page, 0, 1), b = await middle(page, 1, 0), fingers = [[a.x, a.y], [b.x, b.y]];
    await holdUntil(fingers, 'clash');
    await page.waitForTimeout(300);
    expect(await drawn()).toBe(2);
    const after = await state(page);
    expect(after.rest).toEqual([2, 0, 0, 0, 2, 0, 0, 0]);
    expect(after.pieces[0]!.defence).toBe(4);
    await page.waitForTimeout(500);
    await shot(page, 'blocked-fire');
    await lift(fingers);

    // One more hit for Orange, and the robots gather round the crystal before the result comes up at both ends.
    await expect(stage(page)).toHaveAttribute('data-phase', 'pick', { timeout: 10_000 });
    await page.evaluate((vault) => {
      const w = window.clash.world();
      w.state.energy = [0, vault - 1];
      w.state.blocked = [null, null];
      w.aim = () => [0, 1];
    }, CONFIG.clash.vault);
    await card(page, 0, 'Guard').tap();
    await card(page, 1, 'Blocker').tap();
    await holdUntil(fingers, 'clash');
    await send('touchend', fingers);
    await expect.poll(drawn, { timeout: 15_000 }).toBe(5); // all four of them, and the Guard they beat
    await page.waitForTimeout(900);
    await shot(page, 'winners');
    await expect(page.locator('.menu h1')).toHaveText('Orange wins this battle!', { timeout: 10_000 });
    await expect(page.locator('.menu .far')).toContainText('Orange wins this battle!');
    expect(await drawn()).toBe(0);
  });
});

test.describe('on an 11 inch tablet', () => {
  test.use({ hasTouch: true, viewport: { width: 1180, height: 820 } });

  test('printed pieces go on the crystal, and it knows whose they are', async ({ page }) => {
    const { boardSet } = await import('../../src/piece/profiles');
    await page.goto('/play/clash/?sim=0&debug=1&seed=5');
    await page.getByRole('button', { name: 'Person' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    const { send, holdUntil, lift } = glass(page), who = () => page.evaluate(() => window.clash.charge.who);
    const pads = (base: number, { x, y }: { x: number; y: number }) => boardSet[base]!.pads.map((p) => [x + p.x * pxPerMm, y + p.y * pxPerMm]);
    const crystal = await middle(page, 0, 3);
    // The A squad is Teal's until we see otherwise. The Runner is on B2, and Guards can't go there.
    const runner = pads(5, crystal);
    await send('touchstart', runner);
    await expect.poll(who).toEqual([null, { id: 5, box: 3 }]);
    await lift(runner);
    await expect.poll(who).toEqual([null, null]);
    const guard = pads(3, crystal);
    await send('touchstart', guard);
    await expect(says(page)).toHaveText('Only the Dragon and the Knight can use the crystal!');
    await expect(saysFar(page)).toHaveText('Hold a piece in a box!');
    await lift(guard);
    // Once Teal has used one of the B squad, the rest of those are Teal's too.
    const swap = pads(7, await middle(page, 0, 0));
    await send('touchstart', swap);
    await expect.poll(async () => (await who())[0]?.id).toBe(3);
    await lift(swap);
    await expect.poll(who).toEqual([null, null]);
    const both = [...pads(5, crystal), ...pads(2, await middle(page, 1, 1))];
    await holdUntil(both, 'clash');
    expect((await state(page)).used).toEqual([false, true, false, false, false, false, false, false]);
    for (let i = 0; process.env.SHOTS && i < 7; i++) { await page.waitForTimeout(400); await shot(page, `crystal-piece-${i}`); }
    await expect(stage(page)).toHaveAttribute('data-phase', 'letgo', { timeout: 10_000 });
    await expect(says(page)).toHaveText('Remove your pieces!');
    await lift(both);
    await expect(stage(page)).toHaveAttribute('data-phase', 'pick');
    // A finger is for whoever has chosen somebody who can go there.
    await card(page, 1, 'Drone').tap();
    await send('touchstart', [[crystal.x, crystal.y]]);
    await expect.poll(who).toEqual([null, { id: 4, box: 3 }]);
  });
});

test.describe('on a touchscreen without printed pieces', () => {
  test.use({ hasTouch: true, viewport: { width: 1180, height: 820 } });
  const using = (page: Page, who: string, what: string) => page.getByRole('group', { name: who, exact: true }).getByRole('button', { name: what });

  test('one person plays with fingers against the computer', async ({ page }) => {
    await page.goto('/play/clash/?sim=0&debug=1&seed=5');
    await page.getByRole('button', { name: 'Computer' }).click();
    await expect(page.getByRole('group', { name: /plays with/ })).toHaveCount(0);
    await using(page, 'Play with', 'Fingers').click();
    await expect(page.locator('.how')).toContainText('Tap one of your cards');
    await page.reload(); // it is remembered
    await expect(using(page, 'Play with', 'Fingers')).toHaveAttribute('aria-pressed', 'true');
    await shot(page, 'fingers-menu');
    await page.getByRole('button', { name: 'Start' }).click();
    const { send, holdUntil, lift } = glass(page);
    await expect(says(page)).toHaveText('Tap a card!');
    await expect(page.locator('.team[data-side="0"]')).toHaveAttribute('data-ask', 'pulse');
    await expect(page.locator('.team[data-side="1"]')).toHaveAttribute('data-ask', '');
    await shot(page, 'fingers-ask');
    const m = await middle(page, 0, 1);
    await send('touchstart', [[m.x, m.y]]);
    await expect(says(page)).toHaveText('Tap a card first!');
    await lift([[m.x, m.y]]);
    await card(page, 0, 'Knight').tap();
    await expect(says(page)).toHaveText('Hold a finger in a box, or on the crystal!');
    await expect(page.locator('.team[data-side="0"]')).toHaveAttribute('data-ask', '');
    // Two fingers side by side are as good as one.
    const two = [[m.x - 30, m.y], [m.x + 30, m.y]];
    await holdUntil(two, 'clash');
    expect((await state(page)).rest[1]).toBe(1);
    await expect(stage(page)).toHaveAttribute('data-phase', 'letgo', { timeout: 10_000 });
    await expect(says(page)).toHaveText('Lift your finger!');
    await lift(two);
    await expect(says(page)).toHaveText('Tap a card!');
    await card(page, 0, 'Knight').tap();
    await expect(says(page)).toHaveText('The Knight is resting for this round.');
  });

  test('one player has the figures and the other uses fingers', async ({ page }) => {
    const { boardSet } = await import('../../src/piece/profiles');
    await page.goto('/play/clash/?sim=0&debug=1&seed=5');
    await page.getByRole('button', { name: 'Person' }).click();
    await using(page, 'Orange plays with', 'Fingers').click();
    await expect(using(page, 'Teal plays with', 'Squadbits')).toHaveAttribute('aria-pressed', 'true');
    await shot(page, 'mixed-menu');
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(says(page)).toHaveText('Hold a piece in a box!');
    await expect(saysFar(page)).toHaveText('Tap a card!');
    await shot(page, 'mixed');
    await card(page, 1, 'Rover').tap();
    await expect(saysFar(page)).toHaveText('Hold a finger in a box!');
    const { holdUntil, lift } = glass(page), t = await middle(page, 0, 0), o = await middle(page, 1, 2);
    const down = [...boardSet[1]!.pads.map((p) => [t.x + p.x * pxPerMm, t.y + p.y * pxPerMm]), [o.x, o.y]];
    await holdUntil(down, 'clash');
    expect((await state(page)).rest).toEqual([0, 1, 0, 0, 0, 0, 1, 0]);
    await expect(stage(page)).toHaveAttribute('data-phase', 'letgo', { timeout: 10_000 });
    await expect(says(page)).toHaveText('Remove your pieces!');
    await expect(saysFar(page)).toHaveText('Lift your finger!');
    await lift(down);
    await expect(stage(page)).toHaveAttribute('data-phase', 'pick');
  });
});
