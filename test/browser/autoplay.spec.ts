import { expect, test } from '@playwright/test';
import { media, mount, open, waitForState } from './helpers';

// Browsers under automation allow autoplay, so simulate a policy that blocks it:
// play() rejects with NotAllowedError until the page has seen a real click.
test('blocked autoplay shows the big play button and fires xs-autoplayblocked', async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    let activated = false;
    addEventListener('pointerdown', () => { activated = true; }, true);
    HTMLMediaElement.prototype.play = function () {
      if (!activated && !this.muted) return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
      return play.call(this);
    };
  });
  const part = (name: string) => page.locator(`#p [part="${name}"]`);
  await open(page);
  await page.evaluate(() => {
    (window as unknown as { blocked: number }).blocked = 0;
    document.addEventListener('xs-autoplayblocked', () => (window as unknown as { blocked: number }).blocked++, true);
  });
  await mount(page, { attrs: { src: media.mp4, autoplay: '' } }); // not muted
  await expect.poll(() => page.evaluate(() => (window as unknown as { blocked: number }).blocked)).toBe(1);
  await expect(part('big-play-button')).toBeVisible();
  await expect(part('play-button')).toHaveAttribute('aria-label', 'Play');
  await expect(page.locator('#p')).not.toHaveAttribute('data-wants-play', '');
  await part('big-play-button').click();
  await waitForState(page, (s) => !s.paused);
});
