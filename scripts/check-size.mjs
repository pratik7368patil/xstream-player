// Size budget (SPEC §10): our code, excluding hls.js, under 30 kB gzipped in each output.
// Usage: node scripts/check-size.mjs   (after npm run build)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET = 30 * 1024;
const outputs = {
  package: 'dist/package',
  standalone: 'dist/standalone',
};
// hls.js is not our code: it is external in the package output and its own chunk in standalone.
const isHls = (file) => /^hls[-.].*\.js$/.test(basename(file));

function jsFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'types' ? [] : jsFiles(path);
    return name.endsWith('.js') && !isHls(path) ? [path] : [];
  });
}

let failed = false;
for (const [name, dir] of Object.entries(outputs)) {
  let total = 0;
  const rows = jsFiles(dir).map((file) => {
    const gz = gzipSync(readFileSync(file), { level: 9 }).length;
    total += gz;
    return `  ${relative(dir, file).padEnd(34)} ${(gz / 1024).toFixed(1).padStart(6)} kB`;
  });
  const ok = total <= BUDGET;
  failed ||= !ok;
  console.log(`${name}: ${(total / 1024).toFixed(1)} kB gzipped of ${BUDGET / 1024} kB ${ok ? 'OK' : 'OVER BUDGET'}`);
  console.log(rows.join('\n'));
}
if (failed) process.exit(1);
