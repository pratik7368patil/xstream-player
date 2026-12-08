// Dev server for the demo (npm run dev). Serves test fixtures, a simulated live stream at
// /live/<session>/index.m3u8 (see test/live.mjs), and injects failures for the playground:
// /fail/<mode>/<path> serves <path> after applying <mode>.
import { readFileSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { livePlaylist } from './test/live.mjs';

const counters = new Map<string, number>();

const FIXTURE_TYPES: Record<string, string> = {
  '.m3u8': 'application/vnd.apple.mpegurl', '.ts': 'video/mp2t', '.m4s': 'video/iso.segment',
  '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8', '.bin': 'application/octet-stream',
};

function failurePlayground(): Plugin {
  return {
    name: 'xs-failure-playground',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = /^\/fail\/([a-z0-9-]+)(\/.*)$/.exec(req.url?.split('?')[0] ?? '');
        if (!match) return next();
        const [, mode, path] = match as unknown as [string, string, string];
        const file = resolve('.' + path);
        const isManifest = path.endsWith('.m3u8');
        const isSegment = /\.(ts|m4s)$/.test(path);
        const key = `${mode}:${path}`;
        const count = (counters.get(key) ?? 0) + 1;
        counters.set(key, count);
        const send = () => {
          try {
            statSync(file);
          } catch {
            res.statusCode = 404;
            return res.end();
          }
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Content-Type', FIXTURE_TYPES[extname(file)] ?? 'application/octet-stream');
          res.end(readFileSync(file));
        };
        if (mode === 'manifest-404' && isManifest && path.endsWith('master.m3u8')) { res.statusCode = 404; return res.end(); }
        if (mode === 'manifest-flaky' && path.endsWith('master.m3u8') && count <= 2) { res.statusCode = 503; return res.end(); }
        if (mode === 'segment-500' && isSegment && /seg2\./.test(path) && count <= 2) { res.statusCode = 500; return res.end(); }
        if (mode === 'slow' && isSegment && /seg[12]\./.test(path)) { setTimeout(send, 3000); return; }
        if (mode === 'corrupt' && isSegment && /seg1\./.test(path)) { res.end(Buffer.alloc(188 * 50, 0x47)); return; }
        if (mode === 'reset') counters.clear();
        return send();
      });
    },
  };
}

function liveStream(): Plugin {
  return {
    name: 'xs-live-stream',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://x');
        const playlist = livePlaylist(url.pathname, url.searchParams);
        if (playlist !== null) {
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
          res.setHeader('Cache-Control', 'no-store');
          res.end(playlist);
          return;
        }
        // Serve fixtures as raw bytes: Vite would otherwise compile .ts segments as TypeScript.
        if (url.pathname.startsWith('/test/fixtures/')) {
          const file = resolve('.' + decodeURIComponent(url.pathname));
          try {
            if (!statSync(file).isFile()) return next();
          } catch {
            return next();
          }
          res.setHeader('Content-Type', FIXTURE_TYPES[extname(file)] ?? 'application/octet-stream');
          res.end(readFileSync(file));
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [liveStream(), failurePlayground()],
  server: { open: '/demo/', port: 5173 },
});
