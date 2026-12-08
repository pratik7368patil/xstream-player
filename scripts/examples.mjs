// Builds the examples against the packed package, exactly as an app would install it.
// Usage: npm run examples   (packs, installs and builds examples/*; then `npm run test:examples`)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const examples = join(root, 'examples');
const packDir = join(examples, '.pack');
const win = process.platform === 'win32';

function run(cmd, args, cwd) {
  console.log(`\n> ${cmd} ${args.join(' ')}   (${cwd.slice(root.length + 1) || '.'})`);
  execFileSync(win ? `${cmd}.cmd` : cmd, args, { cwd, stdio: 'inherit', shell: win });
}

rmSync(packDir, { recursive: true, force: true });
mkdirSync(packDir, { recursive: true });
// Relative: on Windows the command goes through a shell, and the path may contain spaces.
run('npm', ['pack', '--pack-destination', 'examples/.pack'], root);
const [tarball] = readdirSync(packDir).filter((f) => f.endsWith('.tgz'));
if (!tarball) throw new Error('npm pack produced no tarball');
// A fixed name, so the examples' package.json files never change.
renameSync(join(packDir, tarball), join(packDir, 'xstream-player.tgz'));

for (const name of readdirSync(examples)) {
  const dir = join(examples, name);
  const manifest = join(dir, 'package.json');
  if (!existsSync(manifest)) continue;
  // Always take the freshly packed tarball, not a cached copy.
  rmSync(join(dir, 'node_modules', 'xstream-player'), { recursive: true, force: true });
  rmSync(join(dir, 'package-lock.json'), { force: true });
  run('npm', ['install', '--no-audit', '--no-fund'], dir);
  if (JSON.parse(readFileSync(manifest, 'utf8')).scripts?.build) run('npm', ['run', 'build'], dir);
}
console.log('\nExamples built. Run `npm run test:examples` to check them in the browser.');
