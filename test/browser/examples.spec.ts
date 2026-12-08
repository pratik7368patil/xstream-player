import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { media } from './helpers';

// The examples install the packed package (npm run examples). Skipped until they are built.
const examples = [
  { name: 'plain-html', page: '/examples/plain-html/index.html', built: 'examples/plain-html/node_modules/xstream-player' },
  { name: 'vue3', page: '/examples/vue3/dist/index.html', built: 'examples/vue3/dist/index.html' },
  { name: 'react19', page: '/examples/react19/dist/index.html', built: 'examples/react19/dist/index.html' },
];

for (const example of examples) {
  test.describe(`${example.name} example`, () => {
    test.skip(!existsSync(example.built), 'run `npm run examples` first');

    test('plays, applies its config, reports state, switches skin', async ({ page }) => {
      const mse = await page.evaluate(() => 'MediaSource' in window).catch(() => true);
      const src = mse ? media.fmp4 : media.mp4;
      const workers: string[] = [];
      page.on('worker', (w) => workers.push(w.url()));
      await page.goto(`${example.page}?src=${encodeURIComponent(src)}`);

      const player = page.locator('xstream-player');
      const status = page.locator('output');
      // The framework's state wiring (Vue @xs-statechange, React onxs-statechange) updates this.
      await expect(status).toContainText('playing', { timeout: 20_000 });
      await expect(status).toContainText(mse ? 'hls' : 'native');
      if (mse) expect(workers.some((url) => url.includes('hls.worker') || url.startsWith('blob:'))).toBe(true);

      // config.labels reached the player: the play button uses the custom label.
      await page.locator('button', { hasText: 'Play / pause' }).click();
      await expect(status).toContainText('paused');
      await expect(player.locator('[part="play-button"]')).toHaveAttribute('aria-label', 'Start');

      await page.locator('select').selectOption('theater');
      await expect(player).toHaveAttribute('skin', 'theater');
      await expect(player.locator('[part="controls"] [part="bar"] xs-timeline')).toHaveCount(1);
      expect(await player.evaluate((el) => (el as HTMLElement & { skin: string }).skin)).toBe('theater');
    });
  });
}
