import { app, BrowserWindow, ipcMain, Menu } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const settingsFile = path.join(app.getPath('userData'), 'prozor.json');

function loadSettings() {
  try { return { fullscreen: true, ...JSON.parse(fs.readFileSync(settingsFile, 'utf8')) }; } catch { return { fullscreen: true }; }
}

let win;
const toggleFullscreen = () => win?.setFullScreen(!win.isFullScreen());

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, useContentSize: true, minWidth: 840, minHeight: 620,
    fullscreen: loadSettings().fullscreen,
    show: false, backgroundColor: '#1b1411',
    icon: path.join(here, '../build/icon.png'),
    webPreferences: { preload: path.join(here, 'preload.cjs'), devTools: !app.isPackaged, autoplayPolicy: 'no-user-gesture-required' },
  });

  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; });

  // F11 prebacuje između celog ekrana i prozora; igra pamti poslednji izbor.
  win.webContents.on('before-input-event', (event, key) => {
    if (key.type === 'keyDown' && key.key === 'F11') { event.preventDefault(); toggleFullscreen(); }
  });
  for (const [name, fullscreen] of [['enter-full-screen', true], ['leave-full-screen', false]]) {
    win.on(name, () => {
      win.webContents.send('fullscreen', fullscreen);
      try { fs.writeFileSync(settingsFile, JSON.stringify({ fullscreen })); } catch {}
    });
  }

  // Igra nikad ne napušta svoju stranicu i ne otvara druge prozore.
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.loadFile(path.join(here, '../dist/index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  ipcMain.on('quit', () => app.quit());
  ipcMain.on('toggle-fullscreen', toggleFullscreen);
  ipcMain.handle('is-fullscreen', () => win.isFullScreen());
  Menu.setApplicationMenu(null);
  app.whenReady().then(createWindow);
}
