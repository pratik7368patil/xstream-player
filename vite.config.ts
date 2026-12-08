// Package build: ES modules for bundled apps. hls.js stays external so the
// consuming app's bundler resolves (and code-splits) it.
import { defineConfig } from 'vite';

export const browserTarget = ['chrome120', 'edge120', 'firefox120', 'safari16.4'];

export default defineConfig({
  build: {
    outDir: 'dist/package',
    emptyOutDir: true,
    target: browserTarget,
    minify: false,
    sourcemap: true,
    lib: {
      entry: {
        index: 'src/index.ts',
        'skins/minimal': 'src/skins/minimal.ts',
        'skins/theater': 'src/skins/theater.ts',
      },
      formats: ['es'],
    },
    rollupOptions: {
      external: [/^hls\.js(\/.*)?$/],
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
      },
    },
  },
});
