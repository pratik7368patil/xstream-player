import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { media, mount, open, playable, state, waitForState } from './helpers';

const part = (page: Page, name: string, id = 'p') => page.locator(`#${id}`).locator(`[part="${name}"]`);

/** fMP4 where MSE exists (Chrome, Firefox), MP4 elsewhere (WebKit on Windows). */
async function source(page: Page): Promise<string> {
  return (await page.evaluate(() => 'MediaSource' in window)) ? media.fmp4 : media.mp4;
}

/** Removes focus from the innermost focused element (blurring a shadow host is not enough in Firefox). */
async function blurAll(page: Page) {
  await page.evaluate(() => {
    let el: Element | null = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    (el as HTMLElement | null)?.blur();
  });
}

/**
 * Seeks and waits until the playhead is there, repeating the seek if it was dropped:
 * Playwright's Windows WebKit drops seeks made right after playback (re)starts, a plain
 * <video> too.
 */
async function seekTo(page: Page, time: number) {
  await expect.poll(async () => {
    const now = await page.evaluate((t) => {
      const p = window.players.p!;
      if (Math.abs(p.currentTime - t) > 0.15) p.currentTime = t;
      return p.currentTime;
    }, time);
    await page.waitForTimeout(150);
    return Math.abs((await state(page)).currentTime - time) < 0.15 && Math.abs(now - time) < 0.15;
  }, { timeout: 10_000 }).toBe(true);
}

async function start(page: Page, attrs: Record<string, string> = {}, config = {}) {
  await open(page);
  await mount(page, { attrs: { ...playable(await source(page)), ...attrs }, config });
  await waitForState(page, (s) => s.started && !s.paused);
}

test.describe('regressions from the old player (SPEC §9.1)', () => {
  test('autoplay shows the pause icon', async ({ page }) => {
    await start(page);
    await expect(part(page, 'play-button')).toHaveAttribute('aria-label', 'Pause');
  });

  test('Auto quality shows the level it is playing', async ({ page }) => {
    await start(page);
    test.skip(!(await page.evaluate(() => 'MediaSource' in window)), 'needs MSE');
    await waitForState(page, (s) => s.activeQuality !== null);
    await part(page, 'settings-button').click();
    await expect(part(page, 'menu')).toContainText(/Auto \(\d+p\)/);
  });

  test('any layout works, including an empty one', async ({ page }) => {
    await open(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.evaluate((src) => {
      const make = (id: string, html: string | null, skin?: string) => {
        const p = document.createElement('xstream-player');
        p.id = id;
        if (skin) p.setAttribute('skin', skin);
        if (html !== null) {
          const t = document.createElement('template');
          t.setAttribute('data-layout', '');
          t.innerHTML = html;
          p.append(t);
        }
        p.muted = true;
        p.setAttribute('autoplay', '');
        p.src = src;
        document.body.append(p);
        window.players[id] = p;
      };
      make('empty', '');
      make('partial', '<xs-volume></xs-volume><xs-time></xs-time>');
      make('none', null, 'none');
    }, media.mp4);
    // WebKit pauses muted autoplay video that is off screen, and these players stack below the fold:
    // bring each into view and start it, since layouts, not autoplay, are under test here.
    for (const id of ['empty', 'partial', 'none']) {
      await page.evaluate(async (id) => {
        const p = window.players[id]!;
        p.scrollIntoView();
        await p.play();
      }, id);
      await waitForState(page, (s) => s.currentTime > 0.3, id);
    }
    expect(errors).toEqual([]);
  });

  test('Ctrl+F and other modified keys reach the browser', async ({ page }) => {
    await start(page);
    await page.evaluate(() => {
      (window as unknown as { prevented: boolean[] }).prevented = [];
      document.addEventListener('keydown', (e) => { if (e.key === 'f' || e.key === 'ArrowLeft') (window as unknown as { prevented: boolean[] }).prevented.push(e.defaultPrevented); });
    });
    await part(page, 'container').focus();
    await page.keyboard.press('Control+f');
    await page.keyboard.press('Alt+ArrowLeft');
    expect(await page.evaluate(() => (window as unknown as { prevented: boolean[] }).prevented)).toEqual([false, false]);
    expect((await state(page)).fullscreen).toBe(false);
  });

  test('volume up while muted unmutes', async ({ page }) => {
    await start(page);
    await page.evaluate(() => { window.players.p!.volume = 0.5; });
    await part(page, 'container').focus();
    await page.keyboard.press('ArrowUp');
    await waitForState(page, (s) => !s.muted && Math.abs(s.volume - 0.6) < 0.01);
  });
});

test.describe('keyboard', () => {
  test('shortcuts work while focus is inside the player', async ({ page }) => {
    await start(page);
    await part(page, 'container').focus();
    await page.keyboard.press('k');
    await waitForState(page, (s) => s.paused);
    await page.keyboard.press(' ');
    await waitForState(page, (s) => !s.paused);
    await page.keyboard.press('k');
    await waitForState(page, (s) => s.paused);
    await seekTo(page, 1);
    // Check where each key asked to seek (WebKit on Windows may drop the seek itself).
    await page.evaluate(() => {
      const w = window as unknown as { seeks: number[] };
      w.seeks = [];
      window.players.p!.addEventListener('seeking', () => w.seeks.push(window.players.p!.currentTime));
    });
    const lastSeek = () => page.evaluate(() => (window as unknown as { seeks: number[] }).seeks.at(-1) ?? -1);
    const before = await page.evaluate(() => window.players.p!.currentTime);
    await page.keyboard.press('ArrowRight');
    await expect.poll(lastSeek).toBeCloseTo(before + 5, 1);
    await page.keyboard.press('m');
    await waitForState(page, (s) => !s.muted);
    await page.keyboard.press('Home');
    await expect.poll(lastSeek).toBeLessThan(0.5);
  });

  test('Space on a focused button presses it once', async ({ page }) => {
    await start(page);
    await part(page, 'play-button').focus();
    await page.keyboard.press(' ');
    await waitForState(page, (s) => s.paused);
    await page.waitForTimeout(300);
    expect((await state(page)).paused).toBe(true);
  });

  test('keys are ignored when focus is outside, or with keyboard="off"', async ({ page }) => {
    await start(page, { keyboard: 'off' });
    await part(page, 'container').focus();
    await page.keyboard.press('k');
    await page.waitForTimeout(300);
    expect((await state(page)).paused).toBe(false);
    await page.evaluate(() => window.players.p!.removeAttribute('keyboard'));
    await blurAll(page);
    await page.keyboard.press('k');
    await page.waitForTimeout(300);
    expect((await state(page)).paused).toBe(false);
  });

  test('the timeline is a labelled slider; arrows step 5 seconds', async ({ page }) => {
    await start(page);
    await page.evaluate(() => window.players.p!.pause());
    await seekTo(page, 1);
    const timeline = part(page, 'timeline');
    await expect(timeline).toHaveAttribute('aria-label', 'Seek');
    await expect(timeline).toHaveAttribute('aria-valuetext', /1 second of 8 seconds/);
    await timeline.focus();
    await page.keyboard.press('ArrowRight');
    await waitForState(page, (s) => Math.abs(s.currentTime - 6) < 0.3);
    await expect(timeline).toHaveAttribute('aria-valuetext', /6 seconds of 8 seconds/);
  });

  test('the settings menu is keyboard operable and returns focus', async ({ page }) => {
    await start(page);
    const button = part(page, 'settings-button');
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(part(page, 'menu')).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    // Open the Speed page (last row), pick 1.5x.
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#p [role="menuitemradio"][aria-checked="true"]')).toHaveText(/Normal/);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await waitForState(page, (s) => s.playbackRate === 1.5);
    await expect(part(page, 'menu')).toBeHidden();
    expect(await page.evaluate(() => window.players.p!.shadowRoot!.activeElement?.getAttribute('part'))).toBe('settings-button');
    // Escape closes.
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(part(page, 'menu')).toBeHidden();
  });
});

test.describe('auto-hide and pointer', () => {
  test('controls hide while playing, come back on movement, stay while hovered or a menu is open', async ({ page }) => {
    await start(page, { loop: '' }, { idleDelayMs: 1000 });
    // Quarter speed keeps the 8 s fixture from reaching its end: Playwright's Windows WebKit stops
    // looping videos at the loop point (a plain <video loop> does it too).
    await page.evaluate(() => { window.players.p!.playbackRate = 0.25; });
    const box = (await page.locator('#p').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
    await waitForState(page, (s) => s.idle);
    await expect(page.locator('#p')).toHaveAttribute('data-idle', '');
    await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 3);
    await waitForState(page, (s) => !s.idle);
    // Hovering the control bar keeps it up.
    await part(page, 'settings-button').hover();
    await page.waitForTimeout(1600);
    expect((await state(page)).idle).toBe(false);
    // An open menu keeps it up even when the pointer leaves the controls.
    await part(page, 'settings-button').click();
    await page.mouse.move(box.x + box.width / 2, box.y + 20);
    await page.waitForTimeout(1600);
    expect((await state(page)).idle).toBe(false);
    // Regression: a mouse-opened menu used to ignore Escape and hold the controls forever.
    // (Whether the refocused button shows a focus ring after a mouse open varies by browser,
    // so drop focus before checking that the controls hide again.)
    await page.keyboard.press('Escape');
    await expect(part(page, 'menu')).toBeHidden();
    await blurAll(page);
    await page.mouse.move(box.x + box.width / 2, box.y + 40);
    await waitForState(page, (s) => s.idle);
  });

  test('keyboard focus inside the controls keeps them up', async ({ page }) => {
    await start(page, { loop: '' }, { idleDelayMs: 300 });
    await part(page, 'container').focus();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => window.players.p!.shadowRoot!.activeElement?.matches(':focus-visible'))).toBe(true);
    await page.waitForTimeout(900);
    expect((await state(page)).idle).toBe(false);
    await blurAll(page);
    await page.evaluate(() => window.players.p!.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' })));
    await waitForState(page, (s) => s.idle);
  });

  test('paused players never hide their controls', async ({ page }) => {
    await start(page, {}, { idleDelayMs: 300 });
    await page.evaluate(() => window.players.p!.pause());
    const box = (await page.locator('#p').boundingBox())!;
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.waitForTimeout(800);
    expect((await state(page)).idle).toBe(false);
  });

  test('clicking the picture toggles play; mute and volume work', async ({ page }) => {
    await start(page);
    const box = (await page.locator('#p').boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 3);
    await waitForState(page, (s) => s.paused);
    await part(page, 'mute-button').click();
    await waitForState(page, (s) => !s.muted);
    await expect(part(page, 'mute-button')).toHaveAttribute('aria-label', 'Mute');
    await part(page, 'mute-button').click();
    await waitForState(page, (s) => s.muted);
  });
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test('a tap shows or hides the controls and never pauses', async ({ page }) => {
    await start(page, { loop: '' }, { idleDelayMs: 60_000 });
    const box = (await page.locator('#p').boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 3);
    await waitForState(page, (s) => s.idle);
    expect((await state(page)).paused).toBe(false);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 3);
    await waitForState(page, (s) => !s.idle);
    expect((await state(page)).paused).toBe(false);
  });
});

test.describe('skins', () => {
  for (const skin of ['default', 'minimal', 'theater']) {
    test(`${skin}: passes an automated accessibility check`, async ({ page }) => {
      await open(page);
      await mount(page, { attrs: { src: await source(page), muted: '', skin } });
      await waitForState(page, (s) => s.lifecycle === 'ready');
      const results = await new AxeBuilder({ page })
        .include('#p')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .disableRules(['color-contrast']) // over moving video, contrast depends on the frame
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }

  test('switching skin keeps playing without restarting', async ({ page }) => {
    await start(page, { loop: '' });
    await waitForState(page, (s) => s.currentTime > 1);
    const before = await state(page);
    await page.evaluate(() => window.players.p!.setAttribute('skin', 'theater'));
    await expect(page.locator('#p [part="controls"] xs-time[type="remaining"]')).toHaveCount(1);
    const after = await state(page);
    expect(after.paused).toBe(false);
    expect(after.currentTime).toBeGreaterThanOrEqual(before.currentTime);
  });

  test('defineSkin with extends, icons, and a custom control', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const XS = (window as unknown as { XS: typeof import('../../src/index') }).XS;
      XS.defineSkin('brand', { extends: 'minimal', icons: { play: '<svg data-brand></svg>' }, styles: '[part="controls"]{outline:1px solid red}' });
      class Clock extends XS.XSControl {
        override update(state: { currentTime: number }) { this.textContent = String(Math.floor(state.currentTime)); }
      }
      XS.defineControl('test-clock', Clock);
    });
    await mount(page, { attrs: { ...playable(media.mp4), skin: 'brand' } });
    await page.evaluate(() => {
      const t = document.createElement('test-clock');
      t.id = 'clock';
      window.players.p!.append(t);
    });
    await waitForState(page, (s) => s.currentTime > 1.2);
    await expect(page.locator('#clock')).toHaveText(/^[1-9]$/);
    await page.evaluate(() => window.players.p!.pause());
    await expect(page.locator('#p xs-big-play svg[data-brand]')).toHaveCount(1);
  });

  test('a skin defined after the player renders when it arrives', async ({ page }) => {
    await open(page);
    await mount(page, { attrs: { src: media.mp4, skin: 'late' } });
    await expect(page.locator('#p [part="settings-button"]')).toHaveCount(1); // default meanwhile
    await page.evaluate(() => {
      const XS = (window as unknown as { XS: typeof import('../../src/index') }).XS;
      XS.defineSkin('late', { layout: '<xs-play></xs-play>' });
    });
    await expect(page.locator('#p [part="settings-button"]')).toHaveCount(0);
    await expect(page.locator('#p [part="play-button"]')).toHaveCount(1);
  });
});
