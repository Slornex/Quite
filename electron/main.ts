import { app, BrowserWindow, ipcMain, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import './db'; // registers db-load / db-save IPC handlers
import './ai'; // registers ai:request / ai:start / ai:abort IPC handlers
import { initUpdater } from './updater';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow: BrowserWindow | null = null;

function getWindowIcon(): string | undefined {
  const candidates = [
    path.join(__dirname, '../build/icon.ico'),
    path.join(__dirname, '../dist/icon.ico'),
    path.join(__dirname, '../public/icon.ico'),
    path.join(__dirname, '../dist/icon.png'),
    path.join(__dirname, '../public/icon.png'),
    path.join(__dirname, '../dist/logo.svg'),
    path.join(__dirname, '../public/logo.svg'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    icon: getWindowIcon(),
    backgroundColor: '#1c1c1e',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: '#a1a1aa',
      height: 36,
    },
    webPreferences: {
      // The preload is emitted as CommonJS (see vite.config.ts); sandboxed
      // preload scripts cannot load ES modules.
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Redirect target=_blank links to the OS browser rather than spawning windows.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore invalid URLs
    }
    return { action: 'deny' };
  });

  // Only allow navigation within the app itself; anything else opens externally.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    try {
      if (DEV_URL) {
        if (new URL(url).origin === new URL(DEV_URL).origin) return;
      } else if (new URL(url).protocol === 'file:') {
        return;
      }
      event.preventDefault();
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(url);
      }
    } catch {
      event.preventDefault();
    }
  });

  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  initUpdater(() => mainWindow);
}

ipcMain.on('app:set-theme', (_event, payload: { color: string; symbolColor: string; backgroundColor: string }) => {
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;
  try {
    if (payload.backgroundColor) {
      win.setBackgroundColor(payload.backgroundColor);
    }
    if (typeof win.setTitleBarOverlay === 'function') {
      win.setTitleBarOverlay({
        color: payload.color,
        symbolColor: payload.symbolColor,
        height: 36,
      });
    }
  } catch (err) {
    console.error('Failed to update title bar overlay:', err);
  }
});

ipcMain.handle('app:open-external', async (_event, url: string) => {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      await shell.openExternal(url);
    }
  } catch (err) {
    console.error('Failed to open external URL:', err);
  }
});

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
