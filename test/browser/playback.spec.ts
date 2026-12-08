import { expect, test } from '@playwright/test';
import { media, mount, open, outputs, playable, state, waitForState, type Output } from './helpers';

for (const output of Object.keys(outputs) as Output[]) {
  test.describe(`${output} output`, () => {
    // The three basic formats; tracks, AES and captions have their own tests in streaming.spec.ts.
    for (const kind of ['mp4', 'ts', 'fmp4'] as const) {
      const src = media[kind];
      test(`plays ${kind}`, async ({ page, browserName }) => {
        test.skip(browserName === 'webkit' && kind !== 'mp4' && !(await webkitHasMse(page)),
          'This WebKit build has no Media Source Extensions');
        await open(page, output);
        await mount(page, { attrs: playable(src) });
        await waitForState(page, (s) => s.lifecycle === 'ready');
        await waitForState(page, (s) => s.started && !s.paused && s.currentTime > 1);
        const s = await state(page);
        expect(s.engine).toBe(kind === 'mp4' ? 'native' : 'hls');
        expect(s.error).toBeNull();
        if (kind !== 'mp4') expect(s.qualities.map((q) => q.label)).toEqual(['144p', '240p', '360p']);
      });
    }

    test('an MP4 page never requests hls.js', async ({ page }) => {
      const requests: string[] = [];
      page.on('request', (request) => requests.push(request.url()));
      await open(page, output);
      await mount(page, { attrs: playable(media.mp4) });
      await waitForState(page, (s) => s.currentTime > 0.5);
      expect(requests.filter((url) => /hls[-.]/.test(url.split('/').pop() ?? ''))).toEqual([]);
    });
  });
}

async function webkitHasMse(page: import('@playwright/test').Page): Promise<boolean> {
  await page.goto('about:blank');
  return page.evaluate(() => 'MediaSource' in window || 'ManagedMediaSource' in window);
}

test('the play button follows the media element, including outside pauses', async ({ page }) => {
  await open(page);
  await mount(page, { attrs: playable(media.mp4) });
  await waitForState(page, (s) => !s.paused && s.started);
  const label = () => page.locator('xstream-player [part="play-button"]').getAttribute('aria-label');
  await expect.poll(label).toBe('Pause');
  await page.evaluate(() => window.players.p!.media.pause()); // e.g. a media key or PiP window
  await expect.poll(label).toBe('Play');
  await expect(page.locator('xstream-player')).toHaveAttribute('data-paused', '');
});

test('quality switching and auto', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit' && !(await webkitHasMse(page)), 'no MSE');
  await open(page);
  await mount(page, { attrs: playable(media.fmp4) });
  await waitForState(page, (s) => s.qualities.length === 3 && s.currentTime > 0.5);
  expect((await state(page)).quality).toBe('auto');
  await page.evaluate(() => { window.players.p!.quality = '2'; });
  await waitForState(page, (s) => s.quality === '2');
  await waitForState(page, (s) => s.activeQuality === '2');
  await page.evaluate(() => { window.players.p!.quality = 'auto'; });
  await waitForState(page, (s) => s.quality === 'auto');
});

test('plays to the end and replays', async ({ page }) => {
  await open(page);
  await mount(page, { attrs: playable(media.mp4) });
  await page.evaluate(() => { const p = window.players.p!; p.addEventListener('loadedmetadata', () => { p.currentTime = 7; }, { once: true }); });
  await waitForState(page, (s) => s.ended);
  await expect(page.locator('xstream-player [part="play-button"]')).toHaveAttribute('aria-label', 'Replay');
  await page.locator('xstream-player [part="play-button"]').click();
  await waitForState(page, (s) => !s.ended && !s.paused);
});

test('standard media events are re-dispatched from the element', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    (window as unknown as { seen: string[] }).seen = [];
  });
  await mount(page, { attrs: { muted: '', autoplay: '' } });
  await page.evaluate((src) => {
    const p = window.players.p!;
    for (const type of ['play', 'playing', 'timeupdate']) {
      p.addEventListener(type, () => (window as unknown as { seen: string[] }).seen.push(type));
    }
    p.src = src;
  }, media.mp4);
  await expect.poll(() => page.evaluate(() => new Set((window as unknown as { seen: string[] }).seen).size)).toBe(3);
});
