// HUSHFLOOR desktop: the studio dashboard in its own Mac window.
// It only ever loads the dashboard address in config.json; every other link opens in your normal browser.
const { app, BrowserWindow, Menu, shell, session, nativeTheme } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const URL_ = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8')).url; } catch { return 'https://hushfloor-ledger.vercel.app'; } })();
const ORIGIN = new URL(URL_).origin;
const STATE = path.join(app.getPath('userData'), 'window.json');
let win;

function savedBounds() { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return { width: 1320, height: 880 }; } }

function create() {
  nativeTheme.themeSource = 'dark';
  const b = savedBounds();
  win = new BrowserWindow({
    ...b, minWidth: 420, minHeight: 560, show: false, backgroundColor: '#0D0D0F',
    titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 18 }, title: 'HUSHFLOOR',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), partition: 'persist:hushfloor', contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  win.once('ready-to-show', () => win.show());
  win.on('close', () => { try { fs.writeFileSync(STATE, JSON.stringify(win.getBounds())); } catch { /* ignore */ } });

  // stay on the dashboard; anything else opens in the browser
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (new URL(url).origin !== ORIGIN) { e.preventDefault(); shell.openExternal(url); } });
  win.webContents.on('did-fail-load', (_e, code, _d, url, isMain) => { if (isMain && code !== -3) win.loadFile(path.join(__dirname, 'offline.html'), { query: { u: URL_ } }); });
  win.loadURL(URL_);
}

function menu() {
  const go = (p) => () => win && win.loadURL(ORIGIN + p);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'HUSHFLOOR', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { type: 'separator' }, { role: 'quit' }] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'Go', submenu: [
      { label: 'Overview', accelerator: 'Cmd+1', click: go('/') }, { label: 'Daily videos', accelerator: 'Cmd+2', click: go('/factory') },
      { label: 'Upcoming', accelerator: 'Cmd+3', click: go('/upcoming') }, { label: 'Comments', accelerator: 'Cmd+4', click: go('/comments') },
      { label: 'Insights', accelerator: 'Cmd+5', click: go('/insights') }, { label: 'System', accelerator: 'Cmd+6', click: go('/system') },
      { type: 'separator' }, { label: 'Back', accelerator: 'Cmd+[', click: () => win?.webContents.navigationHistory?.goBack?.() ?? win?.webContents.goBack() },
      { label: 'Forward', accelerator: 'Cmd+]', click: () => win?.webContents.navigationHistory?.goForward?.() ?? win?.webContents.goForward() },
    ] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'forceReload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ]));
}

app.whenReady().then(() => {
  // deny camera, microphone, location and the rest: the dashboard needs none of them
  session.fromPartition('persist:hushfloor').setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  menu(); create();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) create(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
