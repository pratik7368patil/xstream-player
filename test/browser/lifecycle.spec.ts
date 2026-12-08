import { expect, test } from '@playwright/test';
import { media, mount, open, playable, state, waitForState } from './helpers';

test('two players on one page are independent', async ({ page }) => {
  await open(page);
  await mount(page, { id: 'a', attrs: playable(media.mp4) });
  await mount(page, { id: 'b', attrs: { src: media.mp4, muted: '' } });
  await waitForState(page, (s) => s.currentTime > 0.5, 'a');
  await waitForState(page, (s) => s.lifecycle === 'ready', 'b');
  expect((await state(page, 'b')).paused).toBe(true);
  await page.evaluate(() => window.players.b!.remove());
  const before = (await state(page, 'a')).currentTime;
  await waitForState(page, (s) => s.currentTime > before + 0.5 && !s.paused, 'a');
  expect(await page.locator('xstream-player').count()).toBe(1);
});

test('destroy() leaves no listeners behind and is safe to repeat', async ({ page }) => {
  await open(page);
  const baseline = await page.evaluate(() => window.__listeners.active());
  const hasMse = await page.evaluate(() => 'MediaSource' in window);
  await mount(page, { attrs: playable(hasMse ? media.fmp4 : media.mp4) });
  await waitForState(page, (s) => s.currentTime > 0.5);
  expect(await page.evaluate(() => window.__listeners.active())).toBeGreaterThan(baseline);
  await page.evaluate(() => { const p = window.players.p!; p.destroy(); p.destroy(); p.remove(); });
  await expect.poll(() => page.evaluate(() => window.__listeners.active())).toBe(baseline);
  expect(await page.evaluate(() => window.players.p!.media.getAttribute('src'))).toBeNull();
});

test('removing the element releases it; destroy() during loading is safe', async ({ page }) => {
  await open(page);
  const baseline = await page.evaluate(() => window.__listeners.active());
  await mount(page, { attrs: playable(media.ts) });
  await page.evaluate(() => window.players.p!.destroy());
  await page.waitForTimeout(500);
  expect((await state(page)).lifecycle).toBe('idle');
  await mount(page, { id: 'q', attrs: playable(media.mp4) });
  await waitForState(page, (s) => s.currentTime > 0.3, 'q');
  await page.evaluate(() => window.players.q!.remove());
  await expect.poll(() => page.evaluate(() => window.__listeners.active())).toBe(baseline);
});

test('moving the element in the DOM does not restart playback', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'elsewhere'; document.body.append(d); });
  await mount(page, { attrs: playable(media.mp4) });
  await waitForState(page, (s) => s.currentTime > 1);
  const before = await state(page);
  await page.evaluate(() => document.querySelector('#elsewhere')!.append(window.players.p!));
  await page.waitForTimeout(300);
  const after = await state(page);
  expect(after.lifecycle).toBe('ready');
  expect(after.currentTime).toBeGreaterThanOrEqual(before.currentTime);
});

test('rapid src changes load only the last source', async ({ page }) => {
  await open(page);
  await mount(page, { attrs: { muted: '', autoplay: '' } });
  const results = await page.evaluate(async () => {
    const p = window.players.p!;
    const first = p.load('/test/fixtures/hls-ts/master.m3u8').then(() => 'ok', (e: DOMException) => e.name);
    const second = p.load('/test/fixtures/hls-fmp4/master.m3u8').then(() => 'ok', (e: DOMException) => e.name);
    const third = p.load('/test/fixtures/mp4/video.mp4').then(() => 'ok', (e: DOMException) => e.name);
    return Promise.all([first, second, third]);
  });
  expect(results).toEqual(['AbortError', 'AbortError', 'ok']);
  const s = await state(page);
  expect(s.engine).toBe('native');
  expect(await page.evaluate(() => window.players.p!.getAttribute('src'))).toBe('/test/fixtures/mp4/video.mp4');
});

test('player CSS does not leak into the page', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const b = document.createElement('button'); b.id = 'host-button'; b.textContent = 'x'; document.body.append(b); });
  const before = await page.locator('#host-button').evaluate((el) => getComputedStyle(el).cssText || [getComputedStyle(el).padding, getComputedStyle(el).border].join());
  await mount(page, { attrs: playable(media.mp4) });
  await waitForState(page, (s) => s.lifecycle === 'ready');
  const after = await page.locator('#host-button').evaluate((el) => getComputedStyle(el).cssText || [getComputedStyle(el).padding, getComputedStyle(el).border].join());
  expect(after).toBe(before);
  expect(await page.evaluate(() => document.styleSheets.length)).toBe(1); // only the test page's own <style>
});

test('a property set before the element is defined is applied', async ({ page }) => {
  await page.goto('/test/pages/standalone.html?base=/nowhere/');
  await page.evaluate(() => {
    const el = document.createElement('xstream-player') as HTMLElement & { config: unknown };
    el.config = { labels: { play: 'Start' } };
    document.body.append(el);
  });
  await page.evaluate((url) => import(url), '/dist/standalone/xstream-player.js');
  await expect(page.locator('xstream-player [part="play-button"]')).toHaveAttribute('aria-label', 'Start');
});

test('attribute properties mirror their attributes', async ({ page }) => {
  await open(page);
  await mount(page, { attrs: { muted: '' } });
  const result = await page.evaluate(() => {
    const p = window.players.p!;
    p.skin = 'theater';
    p.loop = true;
    p.autoplay = true;
    p.engine = 'native';
    p.keyboard = 'off';
    p.label = 'Trailer';
    p.poster = 'poster.jpg';
    p.crossOrigin = 'anonymous';
    const set = {
      skin: p.getAttribute('skin'), loop: p.hasAttribute('loop'), autoplay: p.hasAttribute('autoplay'),
      engine: p.getAttribute('engine'), keyboard: p.getAttribute('keyboard'), label: p.getAttribute('label'),
      poster: p.getAttribute('poster'), crossorigin: p.getAttribute('crossorigin'), mediaLoop: p.media.loop,
    };
    p.loop = false;
    p.crossOrigin = null;
    p.removeAttribute('skin');
    return { set, loopAfter: p.hasAttribute('loop'), corsAfter: p.hasAttribute('crossorigin'), skinDefault: p.skin };
  });
  expect(result.set).toEqual({
    skin: 'theater', loop: true, autoplay: true, engine: 'native', keyboard: 'off', label: 'Trailer',
    poster: 'poster.jpg', crossorigin: 'anonymous', mediaLoop: true,
  });
  expect(result).toMatchObject({ loopAfter: false, corsAfter: false, skinDefault: 'default' });
});
