// Minimal desktop shell: serves the built game in its own window. Run `npm run desktop`.
const { app, BrowserWindow, protocol, net } = require('electron'); const path = require('path'); const { pathToFileURL } = require('url');
protocol.registerSchemesAsPrivileged([{ scheme: 'relay', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.whenReady().then(() => {
  const root = path.join(__dirname, '..', 'dist');
  protocol.handle('relay', q => { const f = path.normalize(path.join(root, decodeURIComponent(new URL(q.url).pathname))); return f.startsWith(root) ? net.fetch(pathToFileURL(f).href) : new Response('', { status: 403 }); });
  const w = new BrowserWindow({ width: 1600, height: 900, backgroundColor: '#02040a', autoHideMenuBar: true, title: 'Relay Company 2' }); w.loadURL('relay://game/index.html'); w.webContents.on('before-input-event', (_e, i) => { if (i.type === 'keyDown' && i.key === 'F11') w.setFullScreen(!w.isFullScreen()); });
});
app.on('window-all-closed', () => app.quit());
