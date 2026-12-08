// Builds test/consumer as an app would, resolving 'xstream-player' through the package's
// own exports map (a self-reference), so the test covers the published package layout.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/test/consumer/dist/',
  logLevel: 'warn',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    minify: false,
  },
});
