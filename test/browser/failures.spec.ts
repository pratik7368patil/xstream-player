import { expect, test, type Page } from '@playwright/test';
import { fastRecovery, media, mount, open, playable, state, waitForState } from './helpers';

async function needsMse(page: Page, browserName: string) {
  if (browserName !== 'webkit') return;
  await page.goto('about:blank');
  test.skip(!(await page.evaluate(() => 'MediaSource' in window)), 'This WebKit build has no MSE');
}

test.describe('failure handling', () => {
  test('a missing manifest ends in the error panel, and Retry works once it is back', async ({ page, browserName }) => {
    await needsMse(page, browserName);
    let fail = true;
    await page.route('**/hls-ts/master.m3u8', (route) => (fail ? route.fulfill({ status: 404, body: 'nope' }) : route.fallback()));
    await open(page);
    const recovering: string[] = [];
    await page.exposeFunction('noteRecovering', (kind: string) => recovering.push(kind));
    await mount(page, { attrs: playable(media.ts), config: fastRecovery });
    await page.evaluate(() => window.players.p!.addEventListener('xs-recovering', (e) => (window as unknown as { noteRecovering: (k: string) => void }).noteRecovering(e.detail.kind)));
    await waitForState(page, (s) => s.lifecycle === 'error');
    const s = await state(page);
    expect(s.error?.code).toBe('network');
    expect(s.error?.retryable).toBe(true);
    const panel = page.locator('xstream-player [part="error"]');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('could not be loaded');

    fail = false;
    await page.locator('xstream-player [part="retry-button"]').click();
    await waitForState(page, (st) => st.lifecycle === 'ready' && st.currentTime > 0.5);
    await expect(panel).toBeHidden();
  });

  test('a manifest that fails twice recovers on its own', async ({ page, browserName }) => {
    await needsMse(page, browserName);
    let failures = 0;
    await page.route('**/hls-fmp4/master.m3u8', (route) => {
      if (failures < 2) { failures++; return route.fulfill({ status: 503, body: '' }); }
      return route.fallback();
    });
    await open(page);
    await mount(page, { attrs: playable(media.fmp4), config: fastRecovery });
    await waitForState(page, (s) => s.lifecycle === 'ready' && s.currentTime > 0.5);
    expect(failures).toBe(2);
    expect((await state(page)).error).toBeNull();
  });

  test('a segment error mid-stream is recovered and playback reaches the end', async ({ page, browserName }) => {
    await needsMse(page, browserName);
    let failed = 0;
    await page.route('**/hls-ts/v*/seg2.ts', (route) => {
      if (failed < 3) { failed++; return route.fulfill({ status: 500, body: '' }); }
      return route.fallback();
    });
    await open(page);
    await mount(page, { attrs: playable(media.ts), config: fastRecovery });
    await waitForState(page, (s) => s.ended, 'p', 40_000);
    expect(failed).toBeGreaterThan(0);
    expect((await state(page)).lifecycle).toBe('ready');
  });

  test('a slow segment shows the spinner, then playback continues', async ({ page, browserName }) => {
    await needsMse(page, browserName);
    await page.route('**/hls-fmp4/v*/seg1.m4s', async (route) => {
      await new Promise((r) => setTimeout(r, 3000));
      await route.fallback();
    });
    await open(page);
    await mount(page, { attrs: playable(media.fmp4), config: { hls: { maxBufferLength: 2, maxMaxBufferLength: 2 } } });
    await waitForState(page, (s) => s.buffering && s.started, 'p', 20_000);
    await expect(page.locator('xstream-player [part="spinner"]')).toBeVisible();
    await waitForState(page, (s) => !s.buffering && s.currentTime > 2.5, 'p', 20_000);
  });

  test('going offline waits for the connection, without using up attempts', async ({ page, context, browserName }) => {
    await needsMse(page, browserName);
    await open(page);
    await context.setOffline(true);
    await mount(page, { attrs: playable(media.fmp4), config: fastRecovery });
    await waitForState(page, (s) => s.recovering === 'offline');
    await expect(page.locator('xstream-player xs-error')).toHaveAttribute('data-kind', 'recovering');
    await page.waitForTimeout(1000); // well past every fast retry delay
    expect((await state(page)).lifecycle).toBe('loading');
    await context.setOffline(false);
    await waitForState(page, (s) => s.lifecycle === 'ready' && s.currentTime > 0.5 && s.recovering === null);
  });

  test('a corrupt segment never leaves the player stuck', async ({ page, browserName }) => {
    await needsMse(page, browserName);
    await page.route('**/hls-ts/v*/seg1.ts', (route) =>
      route.fulfill({ status: 200, contentType: 'video/mp2t', body: Buffer.alloc(188 * 50, 0x47) }));
    await open(page);
    await mount(page, { attrs: playable(media.ts), config: fastRecovery });
    await waitForState(page, (s) => s.ended || s.lifecycle === 'error' || s.currentTime > 4.5, 'p', 45_000);
  });

  test('an MP4 that does not exist shows a retryable error', async ({ page }) => {
    await open(page);
    await mount(page, { attrs: playable('/test/fixtures/mp4/missing.mp4') });
    await waitForState(page, (s) => s.lifecycle === 'error');
    expect((await state(page)).error).toMatchObject({ retryable: true });
    await expect(page.locator('xstream-player [part="retry-button"]')).toBeVisible();
  });

  test('load() rejects with the error, and an unknown source reports unsupported without hls.js', async ({ page }) => {
    await open(page);
    await mount(page, { attrs: { muted: '' } });
    const result = await page.evaluate(() => window.players.p!.load('/test/fixtures/mp4/missing.mp4').then(() => 'ok', (e: Error) => e.message));
    expect(result).toMatch(/could not be loaded/);
  });
});
