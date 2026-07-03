import { app, shell, BrowserWindow } from 'electron';
import { join } from 'path';
import { registerIpc } from './ipc';

/**
 * Create the main application window with a hardened security posture:
 * - contextIsolation: renderer and preload run in separate JS worlds.
 * - nodeIntegration disabled: the renderer has no direct Node access.
 * - sandbox enabled: the renderer (and preload) run in an OS sandbox.
 * All privileged work (fs, network, archive extraction) happens in this main
 * process and is reached only through the typed preload bridge (see Phase 3/4).
 */
function createWindow(): void {
  const win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 940,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    title: 'TPG Skills',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  win.on('ready-to-show', () => win.show());

  // Open any external links in the OS browser, never in-app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Block in-app navigation to remote origins (defense in depth).
  win.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL'];
    if (devUrl && url.startsWith(devUrl)) {
      return;
    }
    if (!url.startsWith('file://')) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // electron-vite serves the renderer over HTTP in dev, from a file in prod.
  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
