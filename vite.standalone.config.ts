// Standalone build: minified ES modules for plain pages and CDNs.
// hls.js is bundled as a separate chunk, so MP4-only pages never download it.
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const outDir = 'dist/standalone';
const browserTarget = ['chrome120', 'edge120', 'firefox120', 'safari16.4']; // keep in sync with vite.config.ts

function copyHlsAssets(): Plugin {
  return {
    name: 'xs-copy-hls-assets',
    apply: 'build',
    closeBundle() {
      const out = resolve(outDir);
      mkdirSync(out, { recursive: true });
      copyFileSync(resolve('node_modules/hls.js/dist/hls.worker.js'), resolve(out, 'hls.worker.js'));
      copyFileSync(resolve('node_modules/hls.js/LICENSE'), resolve(out, 'hls.js.LICENSE.txt'));
    },
  };
}

export default defineConfig({
  plugins: [copyHlsAssets()],
  build: {
    outDir,
    emptyOutDir: true,
    target: browserTarget,
    minify: true,
    sourcemap: true,
    lib: {
      entry: {
        'xstream-player': 'src/standalone.ts',
        'skins/minimal': 'src/skins/minimal.ts',
        'skins/theater': 'src/skins/theater.ts',
      },
      formats: ['es'],
    },
    rollupOptions: {
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: (chunk) => (chunk.name.startsWith('hls') ? 'hls-[hash].js' : 'chunks/[name]-[hash].js'),
      },
    },
  },
});
