// SPEC §11, milestone 1 questions about the hls.js worker.
import { expect, test } from '@playwright/test';
import { media, mount, open, outputs, playable, waitForState, type Output } from './helpers';

for (const output of Object.keys(outputs) as Output[]) {
  test(`${output}: hls.js runs its worker`, async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'covered by chrome and firefox');
    const workers: string[] = [];
    page.on('worker', (worker) => workers.push(worker.url()));
    await open(page, output);
    await mount(page, { attrs: playable(media.ts) });
    await waitForState(page, (s) => s.currentTime > 0.5);
    expect(workers.some((url) => url.includes('hls.worker'))).toBe(true);
  });
}

test('standalone files served from another origin still run the worker', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'covered by chrome and firefox');
  const workers: string[] = [];
  page.on('worker', (worker) => workers.push(worker.url()));
  await open(page, 'standalone', '?base=http://127.0.0.1:4174/dist/standalone/');
  await mount(page, { attrs: playable(media.ts) });
  await waitForState(page, (s) => s.currentTime > 0.5);
  expect(workers.length).toBeGreaterThan(0);
});
