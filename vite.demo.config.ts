// Dev server for the demo (npm run dev). Serves test fixtures, and injects failures for the
// playground: /fail/<mode>/<path> serves <path> after applying <mode>.
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const counters = new Map<string, number>();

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
          if (isManifest) res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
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

export default defineConfig({
  plugins: [failurePlayground()],
  server: { open: '/demo/', port: 5173 },
});
