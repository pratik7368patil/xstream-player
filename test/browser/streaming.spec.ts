import { expect, test, type Page } from '@playwright/test';
import { fastRecovery, liveSource, media, mount, open, playable, state, waitForState } from './helpers';

const part = (page: Page, name: string, id = 'p') => page.locator(`#${id}`).locator(`[part="${name}"]`);
const captionText = (page: Page) => page.evaluate(() => window.players.p!.shadowRoot!.querySelector('[part="captions"]')!.textContent ?? '');

async function needsMse(page: Page) {
  test.skip(!(await page.evaluate(() => 'MediaSource' in window)), 'needs MediaSource (WebKit on Windows has none)');
}

/** Waits until playback moves on, so a switch is known not to have stalled it. */
async function stillPlaying(page: Page) {
  const from = (await state(page)).currentTime;
  await waitForState(page, (s) => !s.paused && s.currentTime > from + 0.3);
}

/** Picks a row in the settings menu: section, then choice. */
async function chooseInSettings(page: Page, section: RegExp, choice: RegExp) {
  await page.locator('#p').hover(); // controls auto-hide without pointer movement
  await part(page, 'settings-button').click();
  await part(page, 'menu').getByRole('menuitem', { name: section }).click();
  await part(page, 'menu').getByRole('menuitemradio', { name: choice }).click();
  await expect(part(page, 'menu')).toBeHidden();
}

test.describe('captions from child <track> elements', () => {
  async function mountWithTracks(page: Page, defaultTrack = false) {
    await open(page);
    await page.evaluate(({ en, es, mp4, defaultTrack }) => {
      const player = document.createElement('xstream-player');
      player.id = 'p';
      player.setAttribute('muted', '');
      player.setAttribute('loop', '');
      player.innerHTML = `<track kind="subtitles" srclang="en" label="English" src="${en}"${defaultTrack ? ' default' : ''}>`
        + `<track kind="subtitles" srclang="es" label="Español" src="${es}">`;
      document.body.append(player);
      player.setAttribute('src', mp4);
      window.players.p = player;
    }, { en: media.captionsEn, es: media.captionsEs, mp4: media.mp4, defaultTrack });
    await waitForState(page, (s) => s.lifecycle === 'ready' && s.textTracks.length === 2);
  }

  test('are listed, selectable from the menu, and drawn in the captions layer', async ({ page }) => {
    await mountWithTracks(page);
    const s = await state(page);
    expect(s.textTracks.map((t) => [t.label, t.language])).toEqual([['English', 'en'], ['Español', 'es']]);
    expect(s.textTrack).toBeNull();
    expect(s.can.captions).toBe(true);
    await expect(part(page, 'captions-button')).toHaveAttribute('aria-pressed', 'false');

    await page.evaluate(() => window.players.p!.play());
    await chooseInSettings(page, /Captions/, /Español/);
    await waitForState(page, (s) => s.textTrack === s.textTracks[1]!.id);
    await expect.poll(() => captionText(page)).toContain('Hola desde los subtítulos');
    await expect(part(page, 'captions-button')).toHaveAttribute('aria-pressed', 'true');
    // The browser does not draw them too.
    expect(await page.evaluate(() => Array.from(window.players.p!.media.textTracks).map((t) => t.mode))).toEqual(['disabled', 'hidden']);
    await stillPlaying(page);
  });

  test('the captions button and the C key turn them off and back on with the last track', async ({ page }) => {
    await mountWithTracks(page);
    await page.evaluate(() => { const p = window.players.p!; p.textTrack = p.textTracks[1]!.id; });
    await expect.poll(() => captionText(page)).toContain('Hola');
    await part(page, 'captions-button').click();
    await waitForState(page, (s) => s.textTrack === null);
    await expect.poll(() => captionText(page)).toBe('');
    await part(page, 'container').focus();
    await page.keyboard.press('c');
    await waitForState(page, (s) => s.textTrack === s.textTracks[1]!.id);
  });

  test('a <track default> is adopted and drawn by the player, not the browser', async ({ page }) => {
    await mountWithTracks(page, true);
    await waitForState(page, (s) => s.textTrack === s.textTracks[0]!.id);
    expect(await page.evaluate(() => window.players.p!.media.textTracks[0]!.mode)).toBe('hidden');
    await expect.poll(() => captionText(page)).toContain('Hello from the captions');
  });
});

test.describe('HLS subtitles and audio (hls.js)', () => {
  test('subtitle renditions switch mid-playback, and the choice carries to the next source', async ({ page }) => {
    await open(page);
    await needsMse(page);
    await mount(page, { attrs: playable(media.tracks, { loop: '' }) });
    await waitForState(page, (s) => s.started && s.textTracks.length === 2);
    expect((await state(page)).textTracks.map((t) => t.label)).toEqual(['English', 'Español']);

    await page.evaluate(() => { const p = window.players.p!; p.textTrack = p.textTracks[1]!.id; });
    await expect.poll(() => captionText(page), { timeout: 10_000 }).toMatch(/Hola desde los subtítulos|Segunda línea/);
    await page.evaluate(() => { const p = window.players.p!; p.textTrack = p.textTracks[0]!.id; });
    await expect.poll(() => captionText(page), { timeout: 10_000 }).toMatch(/Hello from the captions|Second caption line/);
    await stillPlaying(page);

    // Loading the stream again creates new tracks; English is re-selected by language and label.
    await page.evaluate(() => window.players.p!.load(window.players.p!.src));
    await waitForState(page, (s) => s.lifecycle === 'ready' && s.textTracks.length === 2 && s.textTrack !== null);
    const s = await state(page);
    expect(s.textTracks.find((t) => t.id === s.textTrack)?.label).toBe('English');

    await page.evaluate(() => { window.players.p!.textTrack = null; });
    await waitForState(page, (s) => s.textTrack === null);
    await expect.poll(() => captionText(page)).toBe('');
  });

  test('alternate audio switches from the settings menu without stopping playback', async ({ page }) => {
    await open(page);
    await needsMse(page);
    const commentary: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/audio-commentary/')) commentary.push(r.url()); });
    await mount(page, { attrs: playable(media.tracks, { loop: '' }) });
    await waitForState(page, (s) => s.started && s.audioTracks.length === 2);
    let s = await state(page);
    expect(s.audioTracks.map((t) => t.label)).toEqual(['Main', 'Commentary']);
    expect(s.audioTrack).toBe('0');
    expect(s.can.audioTracks).toBe(true);

    await chooseInSettings(page, /Audio/, /Commentary/);
    await waitForState(page, (s) => s.audioTrack === '1');
    await expect.poll(() => commentary.some((url) => url.endsWith('.ts'))).toBe(true);
    await stillPlaying(page);
    s = await state(page);
    expect(s.error).toBeNull();
  });
});

test.describe('AES-128', () => {
  test('an encrypted stream plays', async ({ page }) => {
    await open(page);
    await needsMse(page);
    const keys: string[] = [];
    page.on('request', (r) => { if (r.url().endsWith('/key.bin')) keys.push(r.url()); });
    await mount(page, { attrs: playable(media.aes) });
    await waitForState(page, (s) => s.currentTime > 2 && !s.paused);
    expect(keys.length).toBeGreaterThan(0);
    expect((await state(page)).error).toBeNull();
  });

  test('a missing key ends in the error panel, not a hang', async ({ page }) => {
    await open(page);
    await needsMse(page);
    await page.route('**/hls-aes/key.bin', (route) => route.fulfill({ status: 404, body: '' }));
    await mount(page, { attrs: playable(media.aes), config: fastRecovery });
    await waitForState(page, (s) => s.lifecycle === 'error');
    await expect(part(page, 'retry-button')).toBeVisible();
  });
});

test.describe('live and DVR', () => {
  test('a live stream shows the live badge, seeks within the window, and returns to live', async ({ page }) => {
    await open(page);
    await needsMse(page);
    await mount(page, { attrs: playable(liveSource(15)) });
    await waitForState(page, (s) => s.started && s.live && s.seekable !== null && s.atLiveEdge);
    let s = await state(page);
    expect(s.duration).toBe(Infinity);
    await expect(part(page, 'live-button')).toBeVisible();
    await expect(part(page, 'live-button')).toHaveAttribute('aria-label', 'Live');
    await expect(part(page, 'live-button')).toHaveAttribute('data-edge', '');

    // The timeline spans the DVR window, not 0..duration.
    const [start, end] = s.seekable!;
    expect(end - start).toBeGreaterThan(20);
    const timeline = part(page, 'timeline');
    const bounds = await page.evaluate(() => {
      const p = window.players.p!;
      const input = p.shadowRoot!.querySelector<HTMLInputElement>('[part="timeline"]')!;
      return { min: Number(input.min), max: Number(input.max), seekable: p.state.seekable! };
    });
    expect(bounds.min).toBeCloseTo(bounds.seekable[0], 1);
    expect(bounds.max).toBeCloseTo(bounds.seekable[1], 1);

    // Go back 20 s: behind live.
    await page.evaluate((t) => { window.players.p!.currentTime = t; }, end - 20);
    await waitForState(page, (s) => !s.atLiveEdge);
    await expect(part(page, 'live-button')).toHaveAttribute('aria-label', 'Go to live');
    await expect(part(page, 'live-button')).not.toHaveAttribute('data-edge', '');
    await expect(timeline).toHaveAttribute('aria-valuetext', /behind live/);
    await expect(part(page, 'time').first()).toHaveText(/^-0:[12]\d$/);

    await page.locator('#p').hover(); // controls auto-hide without pointer movement
    await part(page, 'live-button').click();
    await waitForState(page, (s) => s.atLiveEdge && !s.paused);
    s = await state(page);
    expect(s.seekable![1] - s.currentTime).toBeLessThan(10);
  });

  test('while paused, falling behind the moving edge is noticed', async ({ page }) => {
    await open(page);
    await needsMse(page);
    // A short window: the edge passes the paused position quickly.
    await mount(page, { attrs: playable(liveSource(4)) });
    await waitForState(page, (s) => s.started && s.live && s.atLiveEdge);
    await page.evaluate(() => window.players.p!.pause());
    await waitForState(page, (s) => !s.atLiveEdge, 'p', 30_000);
  });

  test('a playlist outage recovers and keeps playing at the live edge', async ({ page }) => {
    await open(page);
    await needsMse(page);
    let failures = 0;
    let failing = false;
    await page.route('**/live/**', (route) => {
      if (failing && failures < 2) { failures++; return route.fulfill({ status: 503, body: '' }); }
      return route.fallback();
    });
    await mount(page, { attrs: playable(liveSource(15)), config: fastRecovery });
    await waitForState(page, (s) => s.started && s.live && s.atLiveEdge);
    failing = true;
    await expect.poll(() => failures, { timeout: 15_000 }).toBe(2);
    await waitForState(page, (s) => s.recovering === null && !s.paused && s.atLiveEdge && s.lifecycle === 'ready');
    await stillPlaying(page);
  });

  test('Retry after a live failure resumes at the live edge', async ({ page }) => {
    await open(page);
    await needsMse(page);
    let failing = false;
    await page.route('**/live/**', (route) => (failing ? route.fulfill({ status: 503, body: '' }) : route.fallback()));
    await mount(page, { attrs: playable(liveSource(15)), config: fastRecovery });
    await waitForState(page, (s) => s.started && s.live);
    failing = true;
    await waitForState(page, (s) => s.lifecycle === 'error');
    failing = false;
    await part(page, 'retry-button').click();
    await waitForState(page, (s) => s.lifecycle === 'ready' && s.live && !s.paused && s.atLiveEdge);
    const s = await state(page);
    expect(s.seekable![1] - s.currentTime).toBeLessThan(10);
  });
});
