// Serves the built game to this computer only and closes itself when the game window closes.
// The port and browser profile never change, because saves belong to them.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist'), port = 5217, url = `http://127.0.0.1:${port}/`, E = process.env;
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm' };
const home = E.LOCALAPPDATA ? join(E.LOCALAPPDATA, 'RelayCompany2') : join(homedir(), '.relay-company-2');
mkdirSync(home, { recursive: true });
const windows = [E.ProgramFiles, E['ProgramFiles(x86)'], E.LOCALAPPDATA].filter(Boolean).flatMap(p => [join(p, 'Google/Chrome/Application/chrome.exe'), join(p, 'Microsoft/Edge/Application/msedge.exe')]);
const browser = [E.RELAY_BROWSER, ...windows, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(b => b && existsSync(b));

function open(done) {
  if (browser) {
    const extra = E.RELAY_BROWSER_ARGS ? E.RELAY_BROWSER_ARGS.split(' ') : [];
    const w = spawn(browser, [`--app=${url}`, `--user-data-dir=${join(home, 'window')}`, '--window-size=1600,900', '--no-first-run', '--no-default-browser-check', '--disable-background-mode', ...extra], { stdio: 'ignore' });
    w.on('exit', done); w.on('error', done); return;
  }
  // No Chrome or Edge: use whatever opens web pages, and stop serving after a long session.
  if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true });
  else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore' });
  setTimeout(done, 6 * 3600e3);
}
const server = createServer(async (q, r) => {
  if (q.headers.host !== `127.0.0.1:${port}`) { r.writeHead(403).end(); return; }
  try {
    const p = decodeURIComponent(new URL(q.url, url).pathname), f = normalize(join(dist, p === '/' ? 'index.html' : p));
    if (!f.startsWith(dist + sep)) throw new Error('outside the game folder');
    const body = await readFile(f);
    r.writeHead(200, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream', 'cache-control': p.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-store' }).end(body);
  } catch { r.writeHead(404).end(); }
});
// Already running: just bring up another window on the same save.
server.on('error', () => open(() => process.exit(0)));
server.listen(port, '127.0.0.1', () => open(() => process.exit(0)));
