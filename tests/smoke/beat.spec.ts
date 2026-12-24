import { expect, test, type Page } from '@playwright/test';
import type { CONFIG } from '../../src/config';
import type { Mixer } from '../../src/deck/mixer';
import type { DeckState } from '../../src/deck/player.worklet';
import type { DeckReader } from '../../src/deck/reader';
import type { DeckSound } from '../../src/deck/sound';

interface Beat { reader: DeckReader; origin: { x: number; y: number }; pxPerMm: number; deck: typeof CONFIG.deck; mixer: Mixer; sound: DeckSound | null; state(d: 0 | 1): DeckState }
declare global { interface Window { beat: Beat } }

test.use({ viewport: { width: 820, height: 1180 }, launchOptions: { args: ['--mute-audio'] } });
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

const state = (page: Page, d: 0 | 1) => page.evaluate((i) => window.beat.state(i as 0 | 1), d);
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/beat-${name}.png` }); };
async function ready(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForFunction(() => window.beat.sound?.records.every((r) => r), undefined, { timeout: 25_000 });
}
async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/play/deck/?debug${query}`);
  await page.waitForSelector('[data-drawn]');
}
/** Puts fingers on the deck, in mm from its middle. */
const fingers = (page: Page) => page.evaluate(() => {
  const down = new Map<number, Touch>();
  Object.assign(window, { finger: (type: string, id: number, x: number, y: number) => {
    const { origin: o, pxPerMm: s } = window.beat, target = document.querySelector('.surface')!, box = target.getBoundingClientRect();
    const t = new Touch({ identifier: id, target, clientX: box.left + o.x + x * s, clientY: box.top + o.y + y * s });
    if (type === 'touchend') down.delete(id); else down.set(id, t);
    const touches = [...down.values()];
    target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches, targetTouches: touches, changedTouches: [t] }));
  } });
});
const finger = (page: Page, type: string, id: number, x: number, y: number) =>
  page.evaluate((a) => (window as unknown as { finger(...a: unknown[]): void }).finger(...a), [type, id, x, y] as const);

test('two records play together, and sync lines up their beats', async ({ page }) => {
  await open(page, '&sim=1');
  await ready(page);
  await expect(page.getByText('Press play on the deck')).toBeVisible();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.beat.state(0).at > 60_000);
  await page.keyboard.press('b');
  await expect(page.getByRole('button', { name: 'Use deck B' })).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(170);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.beat.state(1).playing);
  await page.locator('[data-side=A] [data-do=sync]').click();
  await expect(page.locator('[data-side=A] [data-do=sync]')).toHaveAttribute('aria-pressed', 'true');
  // Tempo on B, which A has to follow
  await page.evaluate(() => { const { deck: d, origin: o, pxPerMm: s } = window.beat, t = document.querySelector('.surface')!, box = t.getBoundingClientRect(); Object.assign(window, { at: [box.left + o.x + d.tempo.x * s, box.top + o.y + d.tempo.y * s, s] }); });
  const [x, y, s] = await page.evaluate(() => (window as unknown as { at: number[] }).at) as [number, number, number];
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 10 * s, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(3000);
  const { off, rates } = await page.evaluate(() => {
    const now = performance.now(), at = ([0, 1] as const).map((d) => { const r = window.beat.sound!.records[d]!, st = window.beat.sound!.state(d, now); return { beats: (st.at - r.first) / r.beat, bpm: r.bpm! * st.rate }; });
    return { off: Math.abs((((at[0]!.beats - at[1]!.beats) % 1) + 1.5) % 1 - 0.5), rates: at.map((a) => a.bpm) };
  });
  expect(off).toBeLessThan(0.03);
  expect(rates[1]).toBeGreaterThan(130);
  expect(rates[0]).toBeCloseTo(rates[1]!, 0);
  await shot(page, 'playing');
});

test('tapping any part of a wave chooses that record', async ({ page }) => {
  await open(page, '&sim=0');
  await ready(page);
  const using = () => page.evaluate(() => window.beat.mixer.active), waves = (await page.locator('.waves').boundingBox())!;
  const x = waves.x + waves.width * 0.8;
  await page.mouse.click(x, waves.y + waves.height * 0.9);
  expect(await using()).toBe(1);
  await expect(page.getByRole('button', { name: 'Use deck B' })).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.click(x, waves.y + waves.height * 0.1);
  expect(await using()).toBe(0);
  await page.locator('[data-side=B] .info p').click();
  expect(await using()).toBe(1);
  const before = (await state(page, 0)).at;
  await page.locator('[data-side=A] .whole').click(); // which also goes to that part of it
  expect(await using()).toBe(0);
  await expect.poll(async () => (await state(page, 0)).at).toBeGreaterThan(before + 100_000);
  // A finger works while others hold the deck, and the buttons next to the name don't choose it.
  await page.evaluate(() => {
    const half = document.querySelectorAll('.waves i')[1]!, b = half.getBoundingClientRect(), deck = document.querySelector('.surface')!;
    const held = new Touch({ identifier: 7, target: deck, clientX: 200, clientY: 900 }), t = new Touch({ identifier: 8, target: half, clientX: b.x + 50, clientY: b.y + 20 });
    for (const type of ['touchstart', 'touchend']) half.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [held] : [held, t], changedTouches: [t] }));
  });
  expect(await using()).toBe(1);
  await page.locator('[data-side=A] [data-do=reset]').click();
  expect(await using()).toBe(1);
});

test('the A/B button changes record, and the treble knob takes away the high notes of that one', async ({ page }) => {
  await open(page, '&sim=0');
  await ready(page);
  await fingers(page);
  const d = await page.evaluate(() => window.beat.deck);
  const press = async () => { await finger(page, 'touchstart', 1, d.ab.x, d.ab.y); await finger(page, 'touchend', 1, d.ab.x, d.ab.y); };
  await press();
  expect(await page.evaluate(() => window.beat.mixer.active)).toBe(1);
  await shot(page, 'ab');
  await finger(page, 'touchstart', 2, d.treble.x, d.treble.y - 8);
  await page.waitForTimeout(60);
  for (let i = 1; i <= 9; i++) { const a = -Math.PI / 2 - (i * Math.PI) / 12; await finger(page, 'touchmove', 2, d.treble.x + 8 * Math.cos(a), d.treble.y + 8 * Math.sin(a)); }
  await page.waitForTimeout(250);
  const { set, gains } = await page.evaluate(() => ({
    set: window.beat.mixer.decks.map((m) => m.treble),
    gains: (window.beat.sound as unknown as { strips: { treble: BiquadFilterNode }[] }).strips.map((s) => s.treble.gain.value),
  }));
  expect(set[0]).toBe(0); expect(set[1]).toBeCloseTo(-1, 1);
  expect(gains[0]).toBeCloseTo(0, 1); expect(gains[1]).toBeLessThan(-25);
  await finger(page, 'touchend', 2, 0, 0);
  await press();
  expect(await page.evaluate(() => window.beat.mixer.active)).toBe(0);
});

test('echo carries on after the record has stopped, and stutter lets go of the right record', async ({ page }) => {
  await open(page, '&sim=0');
  await ready(page);
  await fingers(page);
  const d = await page.evaluate(() => window.beat.deck);
  const tap = async (k: 'play' | 'ab') => { await finger(page, 'touchstart', 1, d[k].x, d[k].y); await finger(page, 'touchend', 1, d[k].x, d[k].y); };
  const loud = () => page.evaluate(() => Math.max(...window.beat.sound!.levels(28)));
  await tap('play');
  await page.waitForFunction(() => window.beat.state(0).at > 90_000);
  await finger(page, 'touchstart', 2, d.fx1.x, d.fx1.y);
  await page.waitForTimeout(700);
  await tap('play');
  await finger(page, 'touchend', 2, 0, 0);
  await page.waitForTimeout(450);
  expect((await state(page, 0)).playing).toBe(false);
  expect(await loud()).toBeGreaterThan(0.2);
  await expect.poll(loud, { timeout: 9000 }).toBeLessThan(0.02);
  // Changing record while stutter is held lets go of it on the one that it was working on.
  const told = page.evaluate(() => { const s = window.beat.sound!, tell = s.tell.bind(s), all: string[] = []; s.tell = (k, type, v) => { if (type === 'effect') all.push(`${k} ${'kind' in (v as object)}`); tell(k, type, v); }; Object.assign(window, { told: all }); });
  await told;
  await finger(page, 'touchstart', 3, d.fx2.x, d.fx2.y);
  await page.waitForTimeout(50);
  await shot(page, 'effects');
  await tap('ab');
  await finger(page, 'touchend', 3, 0, 0);
  expect(await page.evaluate(() => (window as unknown as { told: string[] }).told)).toEqual(['0 true', '0 false']);
});

test('the effects buttons do whatever you give them, and remember it', async ({ page }) => {
  await open(page, '&sim=0');
  await ready(page);
  await fingers(page);
  const loud = () => page.evaluate(() => Math.max(...window.beat.sound!.levels(28)));
  const button = page.getByRole('button', { name: 'Effects', exact: true });
  await button.click();
  await expect(page.locator('.effects button')).toHaveCount(30);
  await page.getByRole('button', { name: 'Back to the deck' }).click();
  await expect(page.locator('.menu')).toBeHidden();
  // It is in the pause menu as well.
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Effects buttons' }).click();
  await expect(page.locator('.effects button')).toHaveCount(30);
  await expect(page.getByRole('button', { name: 'Left button: Echo' })).toHaveAttribute('aria-pressed', 'true');
  // You hear it when you choose it, even with no record playing.
  await page.getByRole('button', { name: /^Cymbal crash/ }).click();
  await expect.poll(loud).toBeGreaterThan(0.2);
  await expect(page.getByRole('button', { name: 'Left button: Cymbal crash' })).toBeVisible();
  await page.getByRole('button', { name: /^Right button/ }).click();
  await page.getByRole('button', { name: /^House beat/ }).click();
  await shot(page, 'effects-menu');
  await page.getByRole('button', { name: 'Back to the deck' }).click();
  await expect.poll(loud, { timeout: 9000 }).toBeLessThan(0.02);
  const d = await page.evaluate(() => window.beat.deck);
  await finger(page, 'touchstart', 1, d.fx2.x, d.fx2.y);
  await expect.poll(loud).toBeGreaterThan(0.2);
  // It carries on when you change record, and stops when you let go.
  await finger(page, 'touchstart', 2, d.ab.x, d.ab.y); await finger(page, 'touchend', 2, d.ab.x, d.ab.y);
  await page.waitForTimeout(1500);
  await expect.poll(loud).toBeGreaterThan(0.2);
  await shot(page, 'effects-new');
  await finger(page, 'touchend', 1, 0, 0);
  await expect.poll(loud, { timeout: 5000 }).toBeLessThan(0.02);
  await page.reload();
  await page.waitForSelector('[data-drawn]');
  expect(await page.evaluate(() => Object.values((window.beat as unknown as { assigned: Record<string, { name: string }> }).assigned).map((e) => e.name))).toEqual(['Cymbal crash', 'House beat']);
});

test('the built in tracks are the speed that they say', async ({ page }) => {
  await open(page, '&sim=1');
  await ready(page);
  // The beat finder is told the speed of these, so this tries it without.
  const found = await page.evaluate(async () => {
    const out: (number | null)[] = [], s = window.beat.sound!;
    for (const n of performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.endsWith('.m4a'))) {
      await s.load(0, await (await fetch(n)).arrayBuffer(), undefined, 0.22);
      out.push(s.records[0]!.bpm);
    }
    return out;
  });
  expect(found).toEqual([127.5, 127.5]);
});

for (const part of [0, 1, 2, 3]) {
  test(`every track in the record box plays, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(90_000);
    await open(page, '&sim=1');
    await ready(page);
    const a = page.locator('[data-side=A]'), rows = page.locator('.tracks li'), music = a.getByRole('button', { name: 'Music' });
    await music.click();
    await expect(rows).toHaveCount(20);
    if (!part) { await rows.last().scrollIntoViewIfNeeded(); await shot(page, 'record-box-end'); }
    for (let i = part * 5; i < part * 5 + 5; i++) {
      const row = rows.nth(i), title = await row.locator('b').innerText(), bpm = Number(/([\d.]+) BPM/.exec(await row.locator('span').innerText())![1]);
      expect(await row.getByRole('link').count(), title).toBe(2);
      await row.getByRole('button').click();
      await expect(a.locator('b').first()).toHaveText(title, { timeout: 25_000 });
      const got = await page.evaluate(() => { const r = window.beat.sound!.records[0]!; return { bpm: r.bpm, seconds: r.length / r.rate }; });
      expect(got.bpm, title).toBeCloseTo(bpm, 1);
      expect(got.seconds, title).toBeGreaterThan(60);
      await music.click();
    }
  });
}

test('fingers scratch, cue and turn at the same time, and no slider jumps to a finger', async ({ page }) => {
  await open(page, '&sim=0');
  await ready(page);
  await fingers(page);
  const d = await page.evaluate(() => window.beat.deck);
  await finger(page, 'touchstart', 1, d.play.x, d.play.y); await finger(page, 'touchend', 1, d.play.x, d.play.y);
  await page.waitForFunction(() => window.beat.state(0).at > 90_000);
  // Holding the jog wheel stops the record, and turning it back plays it backwards.
  await finger(page, 'touchstart', 1, d.platter.x + 28, d.platter.y);
  await page.waitForTimeout(150);
  const held = (await state(page, 0)).at;
  await page.waitForTimeout(250);
  expect(Math.abs((await state(page, 0)).at - held)).toBeLessThan(600);
  for (let i = 1; i <= 10; i++) { const a = (-i * 9 * Math.PI) / 180; await finger(page, 'touchmove', 1, d.platter.x + 28 * Math.cos(a), d.platter.y + 28 * Math.sin(a)); await page.waitForTimeout(16); }
  await finger(page, 'touchstart', 2, d.filter.x, d.filter.y - 8);
  await page.waitForTimeout(60);
  for (let i = 1; i <= 6; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 12; await finger(page, 'touchmove', 2, d.filter.x + 8 * Math.cos(a), d.filter.y + 8 * Math.sin(a)); }
  await page.waitForTimeout(200);
  const back = await page.evaluate(() => ({ at: window.beat.state(0).at, rate: window.beat.sound!.records[0]!.rate, filter: window.beat.mixer.decks[0].filter }));
  expect((back.at - held) / back.rate).toBeCloseTo(-90 / 200, 1);
  expect(back.filter).toBeCloseTo(90 / 135, 1);
  await shot(page, 'knob');
  await finger(page, 'touchend', 1, 0, 0); await finger(page, 'touchend', 2, 0, 0);
  // Anywhere on a slider takes hold of it where it is.
  await finger(page, 'touchstart', 3, d.volume.x, d.volume.y);
  await page.waitForTimeout(60);
  expect(await page.evaluate(() => window.beat.mixer.decks[0].volume)).toBe(1);
  await finger(page, 'touchmove', 3, d.volume.x, d.volume.y + 17.5);
  await page.waitForTimeout(60);
  expect(await page.evaluate(() => window.beat.mixer.decks[0].volume)).toBeCloseTo(0.5, 1);
  await finger(page, 'touchend', 3, 0, 0);
  // Cue goes back to the first beat and stops there.
  await finger(page, 'touchstart', 4, d.cue.x, d.cue.y); await finger(page, 'touchend', 4, 0, 0);
  await page.waitForTimeout(200);
  const end = await state(page, 0);
  expect([end.playing, Math.round(end.at)]).toEqual([false, Math.round(end.cue)]);
});

/** A few seconds of clicks, as a WAV file. */
function clicks(bpm: number, seconds: number): Buffer {
  const rate = 22050, n = rate * seconds, b = Buffer.alloc(44 + n * 2), gap = (60 / bpm) * rate;
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { const t = i % gap; b.writeInt16LE(Math.round(Math.sin(t * 0.03) * Math.exp(-t / 900) * 26000), 44 + i * 2); }
  return b;
}

test('your own files go on a deck, and one that is broken says so', async ({ page }) => {
  await open(page, '&sim=1');
  await ready(page);
  const a = page.locator('[data-side=A]');
  await a.getByRole('button', { name: 'Music' }).click();
  await expect(page.getByRole('heading', { name: 'Music for A' })).toBeVisible();
  await shot(page, 'record-box');
  await page.getByRole('button', { name: 'My music' }).click();
  const asked: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('blob:')) asked.push(r.url()); });
  await page.locator('input[type=file]').setInputFiles([
    { name: 'The Clicks - One Hundred.wav', mimeType: 'audio/wav', buffer: clicks(100, 20) }, { name: 'broken.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not music') },
  ]);
  await page.getByRole('button', { name: /^One Hundred/ }).click();
  await expect(a).toContainText('The Clicks · 100.0 BPM', { timeout: 15_000 });
  await a.getByRole('button', { name: 'Music' }).click();
  await page.getByRole('button', { name: /^broken/ }).click();
  await expect(a).toContainText("This browser can't play that file");
  await expect(a).toContainText('One Hundred'); // which is still there to play
  expect(asked.filter((u) => !/worker/.test(u))).toEqual([]);
});

const cors = { 'access-control-allow-origin': '*' };
const KEVIN = '**/music/incompetech/';
const piece = (title: string, more = {}) => ({ title, filename: `${title}.mp3`, length: '00:03:00', genre: '7', bpm: '110', feel: 'Bright', instruments: 'Synths', description: '', ...more });

test('music from a library plays, and is kept on the device until it is removed', async ({ page }) => {
  let songs = 0;
  await page.route(`${KEVIN}pieces.json`, (r) => r.fulfill({ json: [piece('Robot & Co'), piece('Tuba Time', { genre: '8' }), piece('Too Spooky', { feel: 'Eerie' })] }));
  await page.route(`${KEVIN}mp3-royaltyfree/*`, (r) => { songs++; expect(r.request().url()).toContain('Robot%20%26%20Co.mp3'); return r.fulfill({ body: clicks(110, 20), contentType: 'audio/mpeg' }); });
  await open(page, '&sim=1');
  await ready(page);
  const b = page.locator('[data-side=B]'), rows = page.locator('.tracks li');
  await b.getByRole('button', { name: 'Music' }).click();
  await page.getByRole('button', { name: 'Find music' }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole('group', { name: 'Library' })).toHaveCount(0); // the others are for a grown-up to turn on
  await page.getByRole('button', { name: 'Funk', exact: true }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole('searchbox').fill('robot');
  await page.keyboard.press('Enter');
  await expect(rows).toContainText(['Robot & CoKevin MacLeod, Electronic, 110 BPM']);
  await rows.getByRole('button').first().click();
  await expect(b).toContainText('Kevin MacLeod · 110.0 BPM', { timeout: 15_000 });

  // It is still there after closing the page, without the internet.
  await expect.poll(() => page.evaluate(() => new Promise((yes) => { const r = indexedDB.open('beat-deck'); r.onsuccess = () => { const c = r.result.transaction('about').objectStore('about').count(); c.onsuccess = () => { r.result.close(); yes(c.result); }; }; }))).toBe(1);
  await open(page, '&sim=1');
  await ready(page);
  await page.route(`${KEVIN}**`, (r) => r.abort());
  await b.getByRole('button', { name: 'Music' }).click();
  await page.getByRole('button', { name: 'My music' }).click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'CC BY 4.0' })).toBeVisible();
  await shot(page, 'my-music');
  await rows.getByRole('button', { name: /^Robot/ }).click();
  await expect(b).toContainText('Kevin MacLeod · 110.0 BPM', { timeout: 15_000 });
  expect(songs).toBe(1);
  await b.getByRole('button', { name: 'Music' }).click();
  await page.getByRole('button', { name: 'Remove Robot & Co from this device' }).click();
  await expect(rows).toHaveCount(0);
  await page.getByRole('button', { name: 'Find music' }).click();
  await expect(page.locator('.menu').getByRole('status')).toContainText('Kevin MacLeod did not answer');
});

test('the libraries that anybody can add to are off until a grown-up turns them on', async ({ page }) => {
  const asked: string[] = [];
  await page.route(`${KEVIN}pieces.json`, (r) => r.fulfill({ json: Array.from({ length: 40 }, (_, i) => piece(`Piece ${i}`)) }));
  await page.route('https://api.audius.co/**', (r) => {
    asked.push(r.request().url());
    if (r.request().url().includes('/stream')) return r.fulfill({ body: clicks(120, 15), contentType: 'audio/wav', headers: cors });
    const track = (id: string, more = {}) => ({ id, title: `Track ${id}`, duration: 200, permalink: `/x/${id}`, user: { name: 'Somebody' }, ...more });
    return r.fulfill({ json: { data: [track('one', { title: `Track one ${'with a very long name '.repeat(6)}` }), track('two', { parental_warning_type: 'Explicit' }), track('three', { license: 'All rights reserved' })] }, headers: cors });
  });
  await page.route('https://archive.org/**', (r) => {
    const url = r.request().url();
    asked.push(url);
    if (url.includes('/download/')) return r.fulfill({ body: clicks(100, 15), contentType: 'audio/mpeg', headers: cors });
    if (url.includes('/metadata/')) return r.fulfill({ json: { files: [{ name: '01 Song.mp3', title: 'Song', artist: 'A Band', source: 'original', length: '180', size: '100' }] }, headers: cors });
    const doc = (identifier: string, licence: string) => ({ identifier, title: `Release ${identifier}`, creator: 'A Label', licenseurl: `http://creativecommons.org/licenses/${licence}/3.0/` });
    return r.fulfill({ json: { response: { docs: [doc('r1', 'by-sa'), doc('r2', 'by-nd')] } }, headers: cors });
  });
  await page.goto('/play/');
  await page.getByRole('button', { name: 'Settings' }).click();
  const setting = page.getByRole('group', { name: 'More online music for Beat Deck' });
  await expect(setting.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true');
  await setting.getByRole('button', { name: 'On' }).click();
  await setting.scrollIntoViewIfNeeded();
  await shot(page, 'setting');
  await open(page, '&sim=1');
  await ready(page);
  const b = page.locator('[data-side=B]'), rows = page.locator('.tracks li'), music = b.getByRole('button', { name: 'Music' });
  await music.click();
  await page.getByRole('button', { name: 'Find music' }).click();
  await expect(rows).toHaveCount(40);
  await shot(page, 'kevin');
  expect(asked).toEqual([]); // nothing goes to them before they are chosen

  await page.getByRole('button', { name: 'Netlabels' }).click();
  await expect(rows).toHaveCount(1);
  await shot(page, 'netlabels');
  await rows.getByRole('button').click();
  await expect(rows).toContainText(['SongA Band']);
  await page.getByRole('button', { name: /Release r1/ }).click();
  await expect(rows).toContainText(['Release r1']);
  await rows.getByRole('button').click();
  await rows.getByRole('button', { name: /Song/ }).click();
  await expect(b).toContainText('A Band · 100.0 BPM', { timeout: 15_000 });

  asked.length = 0;
  await music.click();
  await page.getByRole('button', { name: /Release r1/ }).click(); // it was left open, to pick another from
  await page.getByRole('button', { name: 'Audius' }).click();
  await expect(rows).toHaveCount(1);
  expect(await page.locator('.tracks').evaluate((l) => l.scrollWidth - l.clientWidth)).toBe(0);
  await expect(page.getByRole('link', { name: /Where Track one/ })).toBeInViewport({ ratio: 1 });
  await page.getByRole('searchbox').fill('a & b');
  await page.keyboard.press('Enter');
  await expect.poll(() => asked.length).toBe(2);
  expect(new URL(asked[1]!).searchParams.get('query')).toBe('a & b');
  await page.getByRole('button', { name: /Track one/ }).click();
  await expect(b).toContainText('Somebody · 120.0 BPM', { timeout: 15_000 });
});

test('it stops when it is paused, and carries on from there', async ({ page }) => {
  await open(page, '&sim=1');
  await ready(page);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.beat.state(0).at > 40_000);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await page.waitForTimeout(200);
  const { at } = await state(page, 0);
  await page.waitForTimeout(400);
  expect(Math.abs((await state(page, 0)).at - at)).toBeLessThan(200);
  await page.getByRole('button', { name: 'Carry on' }).click();
  await page.waitForFunction((t) => window.beat.state(0).at > t + 10_000, at);
});

test('everything fits, and keeps clear of a printed deck', async ({ page }) => {
  test.setTimeout(60_000);
  await page.route(`${KEVIN}pieces.json`, (r) => r.fulfill({ json: Array.from({ length: 40 }, (_, i) => piece(`Piece ${i}`)) }));
  for (const [width, height, sim] of [[820, 1180, 0], [690, 760, 0], [1280, 700, 1], [390, 780, 0]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/play/');
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('rocket-blaster.deck.libraries', 'true'); });
    await open(page, `&sim=${sim}`);
    const printed = width === 820;
    const room = () => page.evaluate(() => window.beat.origin.y - (window.beat.deck.frame.h / 2) * window.beat.pxPerMm);
    const fits = async (name: string) => {
      const m = await page.locator('.menu').evaluate((e) => ({ over: e.scrollHeight - e.clientHeight, bottom: e.getBoundingClientRect().bottom }));
      expect(m.over, `${name}, ${width} by ${height}`).toBeLessThanOrEqual(0);
      if (printed && name !== 'start') expect(m.bottom).toBeLessThanOrEqual(await room());
    };
    await fits('start');
    await shot(page, `start-${width}`);
    if (printed) { await page.getByRole('button', { name: 'Deckbit' }).click(); await fits('printed'); }
    await ready(page);
    const boxes = await page.evaluate(() => ({
      bottom: document.querySelector('[data-side=B]')!.getBoundingClientRect().bottom, waves: document.querySelector('.waves')!.clientHeight,
      wide: [...document.querySelectorAll('.record')].map((i) => i.scrollWidth - i.clientWidth), title: document.querySelector('.info p')!.clientWidth,
    }));
    expect(boxes.bottom).toBeLessThanOrEqual(await room());
    expect(boxes.waves).toBeGreaterThanOrEqual(80);
    expect(boxes.wide).toEqual([0, 0]);
    // Both bars are right next to their own wave.
    const near = await page.evaluate(() => { const box = (q: string) => document.querySelector(q)!.getBoundingClientRect(), w = box('.waves'); return [w.top - box('[data-side=A] .whole').bottom, box('[data-side=B] .whole').top - w.bottom]; });
    for (const gap of near) { expect(gap).toBeGreaterThanOrEqual(0); expect(gap).toBeLessThan(12); }
    expect(boxes.title).toBeGreaterThan(110);
    const [effects, pause] = await Promise.all(['.to-effects', '.pause'].map((q) => page.locator(q).boundingBox()));
    expect(effects!.x + effects!.width).toBeLessThan(pause!.x);
    await shot(page, `deck-${width}`);
    await page.locator('[data-side=A]').getByRole('button', { name: 'Music' }).click();
    await fits('music');
    await page.getByRole('button', { name: 'Find music' }).click();
    await expect(page.locator('.tracks li')).toHaveCount(40);
    await fits('find music');
    expect(await page.locator('.tracks').evaluate((l) => l.clientHeight), `${width} by ${height}`).toBeGreaterThan(110);
    await shot(page, `find-${width}`);
    await page.getByRole('button', { name: 'Back to the deck' }).click();
    await page.keyboard.press('Escape');
    await fits('paused');
    await page.getByRole('button', { name: 'Effects buttons' }).click();
    await fits('effects');
    expect(await page.locator('.effects').evaluate((l) => l.clientHeight), `${width} by ${height}`).toBeGreaterThan(110);
    expect(await page.locator('.effects').evaluate((l) => l.scrollWidth - l.clientWidth)).toBe(0);
    await shot(page, `effects-${width}`);
  }
});

test('it all runs under the security rules that the website is served with', async ({ page }) => {
  const refused: string[] = [];
  page.on('console', (m) => { if (/Content Security|Refused/.test(m.text())) refused.push(m.text()); });
  await page.goto('http://localhost:5198/play/deck/?sim=1&debug');
  await ready(page);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.beat.state(0).at > 40_000);
  expect(refused).toEqual([]);
});
