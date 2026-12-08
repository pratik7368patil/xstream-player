// Entry for the standalone build: hls.js and its worker sit next to this module.
import { configure } from './core/global';

export * from './index';

// A variable (not a literal) keeps Vite from treating this as an asset to bundle.
const workerFile = 'hls.worker.js';
let workerReady: Promise<void> | null = null;

/**
 * Browsers refuse `new Worker(url)` for another origin, which is the usual case when these
 * files come from a CDN. Then the worker is fetched (CORS) and started from a blob URL.
 * If that fails too, hls.js does its work on the main thread.
 */
function prepareWorker(): Promise<void> {
  workerReady ??= (async () => {
    const url = new URL(workerFile, import.meta.url);
    if (typeof location === 'undefined' || url.origin === location.origin) {
      configure({ hlsWorkerPath: url.href });
      return;
    }
    try {
      const response = await fetch(url);
      if (!response.ok) return;
      const blob = new Blob([await response.text()], { type: 'text/javascript' });
      configure({ hlsWorkerPath: URL.createObjectURL(blob) });
    } catch {
      // main thread fallback
    }
  })();
  return workerReady;
}

configure({
  hlsLoader: async () => {
    const [mod] = await Promise.all([import('hls.js'), prepareWorker()]);
    return mod;
  },
});
