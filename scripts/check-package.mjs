// Package contents check (SPEC §10): `npm pack` must contain exactly what we mean to publish.
// Usage: node scripts/check-package.mjs   (after npm run build)
import { execFileSync } from 'node:child_process';

const allowed = [
  /^package\.json$/,
  /^README\.md$/,
  /^CHANGELOG\.md$/,
  /^LICENSE$/,
  /^types\/(react|vue)\.d\.ts$/,
  /^dist\/package\/(index|skins\/(minimal|theater)|chunks\/[\w-]+)\.js(\.map)?$/,
  /^dist\/package\/types\/.+\.d\.ts$/,
  /^dist\/standalone\/(xstream-player|skins\/(minimal|theater)|chunks\/[\w-]+|hls-[\w-]+)\.js(\.map)?$/,
  /^dist\/standalone\/hls\.worker\.js$/,
  /^dist\/standalone\/hls\.js\.LICENSE\.txt$/,
];
const required = [
  'package.json', 'README.md', 'CHANGELOG.md', 'LICENSE', 'types/react.d.ts', 'types/vue.d.ts',
  'dist/package/index.js', 'dist/package/types/index.d.ts', 'dist/package/skins/minimal.js',
  'dist/standalone/xstream-player.js', 'dist/standalone/hls.worker.js', 'dist/standalone/hls.js.LICENSE.txt',
];

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const out = execFileSync(npm, ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8', shell: process.platform === 'win32' });
const [{ files, size, unpackedSize }] = JSON.parse(out);
const paths = files.map((f) => f.path.replaceAll('\\', '/'));

const unexpected = paths.filter((p) => !allowed.some((re) => re.test(p)));
const missing = required.filter((p) => !paths.includes(p));
console.log(`${paths.length} files, ${(size / 1024).toFixed(0)} kB packed, ${(unpackedSize / 1024).toFixed(0)} kB unpacked`);
if (unexpected.length) console.log('Unexpected files:\n  ' + unexpected.join('\n  '));
if (missing.length) console.log('Missing files:\n  ' + missing.join('\n  '));
if (unexpected.length || missing.length) process.exit(1);
console.log('Package contents OK');
