// Builds the game if the source changed since the last build, then opens it in its own window.
// The desktop shortcut runs this after pulling main, so improvements here reach players too.
import { execFileSync, execSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (Number(process.versions.node.split('.')[0]) < 20) { console.error(`Relay Company 2 needs Node.js 20 or newer, and this computer has ${process.version}. Update it from https://nodejs.org and try again.`); process.exit(1); }

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dist = join(root, 'dist'), next = join(root, 'dist-next'), old = join(root, 'dist-old'), stamp = join(dist, '.built.json');
const git = (...a) => { try { return execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const commit = git('rev-parse', '--short', 'HEAD') || 'local', edited = git('status', '--porcelain') !== '';
const lock = createHash('sha256').update(readFileSync(join(root, 'package-lock.json'))).digest('hex');
let had = {}; try { had = JSON.parse(readFileSync(stamp, 'utf8')); } catch { /* first build */ }

if (had.commit !== commit || edited) {
  try {
    if (had.lock !== lock || !existsSync(join(root, 'node_modules', 'vite'))) {
      console.log('Downloading game libraries...');
      execSync('npm ci --ignore-scripts --no-audit --no-fund --loglevel=error', { cwd: root, stdio: 'inherit' });
    }
    console.log(`Building version ${commit}...`);
    execFileSync(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', 'dist-next', '--emptyOutDir', '--logLevel', 'error'], { cwd: root, stdio: 'inherit', env: { ...process.env, RELAY_BUILD: commit + (edited ? ' (edited)' : '') } });
    writeFileSync(join(next, '.built.json'), JSON.stringify({ commit, lock }));
    // Swap by renaming, and only once the new build is complete, so a failed update never breaks a working game.
    rmSync(old, { recursive: true, force: true });
    if (existsSync(dist)) renameSync(dist, old);
    try { renameSync(next, dist); } catch (e) { if (existsSync(old)) renameSync(old, dist); throw e; }
    try { rmSync(old, { recursive: true, force: true }); } catch { /* still in use; cleared next time */ }
  } catch (e) {
    if (!existsSync(join(dist, 'index.html'))) { console.error('\nThe game could not be built.\n' + (e?.message ?? e)); process.exit(1); }
    console.error('\nThe update could not be built, so this is the last working version.');
  }
} else console.log(`Version ${commit} is up to date.`);

console.log('Starting...');
spawn(process.execPath, [join(root, 'desktop', 'serve.mjs')], { detached: true, stdio: 'ignore', windowsHide: true, cwd: root }).unref();
