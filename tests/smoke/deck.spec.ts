import { expect, test } from '@playwright/test';

interface Spot { x: number; y: number; contactR: number; travel: number }
interface Deck { origin: { x: number; y: number }; scale: number; deck: Record<string, Spot> }

test.use({ viewport: { width: 820, height: 1180 } });

test('the deck test follows every control', async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
  await page.goto('/play/?sim=1&debug#deck');
  const { origin: o, scale: s, deck } = await page.evaluate(() => {
    const { origin, scale, deck: d } = (window as unknown as { deckTest: Deck }).deckTest;
    return { origin, scale, deck: d };
  });
  const top = (await page.locator('.surface').boundingBox())!.y;
  const at = (x: number, y: number) => [o.x + x * s, top + o.y + y * s] as const;
  // The whole deck is on the screen, below the results.
  expect(o.y - 57 * s).toBeGreaterThan(0);
  expect(at(0, 57)[1]).toBeLessThanOrEqual(1180);
  for (const name of ['platter', 'treble', 'bass', 'filter']) {
    const { x, y, contactR: r } = deck[name]!;
    const spot = (a: number) => at(x + r * Math.cos(a), y + r * Math.sin(a));
    await page.mouse.move(...spot(0));
    await page.mouse.down();
    for (let i = 1; i <= 40; i++) await page.mouse.move(...spot((i * Math.PI) / 16));
    await page.mouse.up();
    await expect(page.locator(`[data-id="${name}"] span`)).toHaveText(/^4[45]\d°, no cut-outs$/);
  }
  const drag = async (from: readonly [number, number], to: readonly [number, number]) => {
    await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 6 }); await page.mouse.up();
  };
  const { cross, volume, tempo, play, cue, ab } = deck as Record<'cross' | 'volume' | 'tempo' | 'play' | 'cue' | 'ab', Spot>;
  await drag(at(cross.x, cross.y), at(cross.x - cross.travel / 2, cross.y));
  await expect(page.locator('[data-id="cross"] span')).toHaveText('0%, no cut-outs');
  await drag(at(volume.x, volume.y), at(volume.x, volume.y - volume.travel / 2));
  await expect(page.locator('[data-id="volume"] span')).toHaveText('100%, no cut-outs');
  await drag(at(tempo.x, tempo.y), at(tempo.x, tempo.y + tempo.travel / 2));
  await expect(page.locator('[data-id="tempo"] span')).toHaveText('0%, no cut-outs');
  for (let i = 0; i < 3; i++) await page.mouse.click(...at(play.x, play.y));
  await page.mouse.click(...at(cue.x, cue.y));
  await page.mouse.click(...at(ab.x, ab.y));
  await expect(page.locator('[data-id="ab"] span')).toHaveText('1 press');
  for (const name of ['echo', 'stutter']) {
    await page.mouse.click(...at(deck[name]!.x, deck[name]!.y));
    await expect(page.locator(`[data-id="${name}"] span`)).toHaveText('1 press');
  }
  await expect(page.locator('[data-id="play"] span')).toHaveText('3 presses');
  await expect(page.locator('[data-id="cue"] span')).toHaveText('1 press');
  await expect(page.locator('[data-id="stray"]')).toContainText('No touches away');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/deck.png` });
});
