import { expect, type Page } from '@playwright/test';
import type { PlayerConfig, PlayerState } from '../../src/types';
import type { XStreamPlayer } from '../../src/player';

export const outputs = {
  standalone: '/test/pages/standalone.html',
  package: '/test/consumer/dist/index.html',
} as const;
export type Output = keyof typeof outputs;

export const media = {
  mp4: '/test/fixtures/mp4/video.mp4',
  ts: '/test/fixtures/hls-ts/master.m3u8',
  fmp4: '/test/fixtures/hls-fmp4/master.m3u8',
  tracks: '/test/fixtures/hls-tracks/master.m3u8',
  aes: '/test/fixtures/hls-aes/index.m3u8',
  captionsEn: '/test/fixtures/mp4/captions-en.vtt',
  captionsEs: '/test/fixtures/mp4/captions-es.vtt',
} as const;

let liveSessions = 0;
/** A fresh simulated live stream (test/live.mjs); `window` is the DVR window in 2 s segments. */
export function liveSource(window = 15): string {
  return `/live/s${process.pid}-${Date.now()}-${liveSessions++}/index.m3u8?window=${window}`;
}

declare global {
  interface Window {
    players: Record<string, XStreamPlayer>;
    __xsReady: boolean;
    __listeners: { active: () => number };
  }
}

/** Opens a test page and waits for the player module to load. */
export async function open(page: Page, output: Output = 'standalone', query = ''): Promise<void> {
  await page.addInitScript(() => {
    // Track live listeners on window and document, including AbortSignal removal.
    const live = new Set<string>();
    let next = 0;
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    const ids = new WeakMap<object, Map<string, string>>();
    const tracked = (target: EventTarget) => target === window || target === document;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (tracked(this) && listener) {
        const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
        const key = `${type}|${capture}`;
        const map = ids.get(listener) ?? new Map<string, string>();
        ids.set(listener, map);
        if (!map.has(key)) {
          const id = String(next++);
          map.set(key, id);
          live.add(id);
          const signal = typeof options === 'object' ? options?.signal : undefined;
          signal?.addEventListener('abort', () => { live.delete(id); map.delete(key); });
          if (typeof options === 'object' && options?.once) {
            const wrapped = () => { live.delete(id); map.delete(key); };
            add.call(this, type, wrapped, { once: true, capture });
          }
        }
      }
      return add.call(this, type, listener, options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      if (tracked(this) && listener) {
        const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
        const map = ids.get(listener);
        const id = map?.get(`${type}|${capture}`);
        if (id !== undefined) { live.delete(id); map?.delete(`${type}|${capture}`); }
      }
      return remove.call(this, type, listener, options);
    };
    window.__listeners = { active: () => live.size };
    window.players = {};
  });
  await page.goto(outputs[output] + query);
  await page.waitForFunction(() => window.__xsReady === true);
}

export interface MountOptions {
  id?: string;
  attrs?: Record<string, string>;
  config?: PlayerConfig;
  parent?: string;
}

/** Creates a player. `config` is set before `src`, as a framework would. */
export async function mount(page: Page, options: MountOptions = {}): Promise<string> {
  const id = options.id ?? 'p';
  await page.evaluate(({ id, attrs, config, parent }) => {
    const player = document.createElement('xstream-player');
    player.id = id;
    if (config) player.config = config as typeof player.config;
    const { src, ...rest } = attrs ?? {};
    for (const [name, value] of Object.entries(rest)) player.setAttribute(name, value);
    (parent ? document.querySelector(parent)! : document.body).append(player);
    if (src) player.setAttribute('src', src);
    window.players[id] = player;
  }, { id, attrs: options.attrs, config: options.config, parent: options.parent });
  return id;
}

export async function state(page: Page, id = 'p'): Promise<Readonly<PlayerState>> {
  return page.evaluate((id) => window.players[id]!.state, id);
}

export async function waitForState(
  page: Page,
  predicate: (state: Readonly<PlayerState>) => boolean,
  id = 'p',
  timeout = 20_000,
): Promise<void> {
  await expect.poll(async () => predicate(await state(page, id)), { timeout, intervals: [100] }).toBe(true);
}

/** Muted, so autoplay is allowed in every browser. */
export const playable = (src: string, extra: Record<string, string> = {}) => ({ src, muted: '', autoplay: '', ...extra });

export const fastRecovery: PlayerConfig = {
  recovery: { networkDelaysMs: [100, 100, 100], mediaIntervalMs: 100, attemptTimeoutMs: 3000 },
  hls: {
    manifestLoadPolicy: {
      default: {
        maxTimeToFirstByteMs: 5000, maxLoadTimeMs: 5000,
        timeoutRetry: { maxNumRetry: 0, retryDelayMs: 0, maxRetryDelayMs: 0 },
        errorRetry: { maxNumRetry: 0, retryDelayMs: 0, maxRetryDelayMs: 0 },
      },
    },
    playlistLoadPolicy: {
      default: {
        maxTimeToFirstByteMs: 5000, maxLoadTimeMs: 5000,
        timeoutRetry: { maxNumRetry: 0, retryDelayMs: 0, maxRetryDelayMs: 0 },
        errorRetry: { maxNumRetry: 0, retryDelayMs: 0, maxRetryDelayMs: 0 },
      },
    },
    keyLoadPolicy: {
      default: {
        maxTimeToFirstByteMs: 5000, maxLoadTimeMs: 5000,
        timeoutRetry: { maxNumRetry: 0, retryDelayMs: 0, maxRetryDelayMs: 0 },
        errorRetry: { maxNumRetry: 0, retryDelayMs: 0, maxRetryDelayMs: 0 },
      },
    },
    fragLoadPolicy: {
      default: {
        maxTimeToFirstByteMs: 5000, maxLoadTimeMs: 10000,
        timeoutRetry: { maxNumRetry: 0, retryDelayMs: 0, maxRetryDelayMs: 0 },
        errorRetry: { maxNumRetry: 1, retryDelayMs: 50, maxRetryDelayMs: 50 },
      },
    },
  },
};
