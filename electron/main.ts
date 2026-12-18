import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeTheme, screen, session, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import './db'; // registers db-load / db-save IPC handlers
import './ai'; // registers ai:request / ai:start / ai:abort IPC handlers
import { initUpdater, installFallbackUpdateOnQuit } from './updater';
import { backupUserDataForUpdate, recoverUserDataAfterUpdate } from './userDataRecovery';
import { isTrustedAppUrl, isTrustedIpcEvent } from './security';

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

/* ------------------------------------------------------------------------ */
/* Window bounds persistence — the app remembers its size, position and      */
/* maximized state across restarts.                                          */
/* ------------------------------------------------------------------------ */

interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized?: boolean;
}

const MIN_W = 560;
const MIN_H = 520;
const DEFAULT_W = 1200;
const DEFAULT_H = 800;

function windowStatePath(): string {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState(): WindowState | null {
  try {
    const raw = fs.readFileSync(windowStatePath(), 'utf8');
    const s = JSON.parse(raw) as WindowState;
    if (typeof s.width !== 'number' || typeof s.height !== 'number') return null;
    if (s.width < MIN_W || s.height < MIN_H) return null;
    return s;
  } catch {
    return null;
  }
}

// True when the center of the rect is inside some display's work area.
// Saved coordinates can point at a monitor that was since disconnected;
// requiring the center keeps at least half the window reachable.
function isRectOnScreen(x: number, y: number, width: number, height: number): boolean {
  const cx = x + width / 2;
  const cy = y + height / 2;
  return screen.getAllDisplays().some((d) => {
    const wa = d.workArea;
    return cx >= wa.x && cx < wa.x + wa.width && cy >= wa.y && cy < wa.y + wa.height;
  });
}

function createWindow() {
  const saved = loadWindowState();
  const hasVisiblePosition =
    saved?.x !== undefined &&
    saved?.y !== undefined &&
    isRectOnScreen(saved.x, saved.y, saved.width, saved.height);
  mainWindow = new BrowserWindow({
    width: saved?.width ?? DEFAULT_W,
    height: saved?.height ?? DEFAULT_H,
    ...(hasVisiblePosition ? { x: saved!.x, y: saved!.y } : {}),
    minWidth: MIN_W,
    minHeight: MIN_H,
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
      // The preload only uses electron + process and is emitted as CJS, so
      // the sandboxed renderer stays fully functional with fewer privileges.
      sandbox: true,
    },
  });

  // Redirect target=_blank links to the OS browser rather than spawning windows.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore invalid URLs
    }
    return { action: 'deny' };
  });

  // Only allow the app's own document; never expose the preload bridge on an
  // arbitrary local file. Web links are opened in the system browser.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isTrustedAppUrl(url)) return;
    event.preventDefault();
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore invalid or unsupported navigation targets.
    }
  });

  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Persist bounds (debounced) so the next launch restores them.
  let saveTimer: NodeJS.Timeout | null = null;
  const saveWindowState = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      const win = mainWindow;
      if (!win || win.isDestroyed() || win.isMinimized()) return;
      try {
        const maximized = win.isMaximized();
        // When maximized, getNormalBounds() returns the floating size so we
        // don't store screen-sized dimensions as the windowed size.
        const b = maximized ? win.getNormalBounds() : win.getBounds();
        const state: WindowState = {
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
          maximized,
        };
        fs.writeFileSync(windowStatePath(), JSON.stringify(state));
      } catch {
        // Ignore persistence failures (read-only profile, etc.)
      }
    }, 400);
  };
  mainWindow.on('resize', saveWindowState);
  mainWindow.on('move', saveWindowState);
  mainWindow.on('close', () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    const win = mainWindow;
    if (win && !win.isDestroyed() && !win.isMinimized()) {
      try {
        const maximized = win.isMaximized();
        const b = maximized ? win.getNormalBounds() : win.getBounds();
        fs.writeFileSync(
          windowStatePath(),
          JSON.stringify({ x: b.x, y: b.y, width: b.width, height: b.height, maximized } satisfies WindowState)
        );
      } catch {
        // ignore
      }
    }
  });

  if (saved?.maximized) {
    mainWindow.once('ready-to-show', () => mainWindow?.maximize());
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  initUpdater(() => mainWindow);
}

ipcMain.on('app:set-theme', (event, payload: { color: string; symbolColor: string; backgroundColor: string; dark?: boolean; followSystem?: boolean }) => {
  if (!isTrustedIpcEvent(event)) return;
  const win = mainWindow;
  // Sync Chromium's native theme so Windows draws a matching (dark/light)
  // window frame instead of the default light border. 'auto' mode asks the
  // main process to track the OS so prefers-color-scheme stays live.
  if (payload.followSystem) {
    nativeTheme.themeSource = 'system';
  } else if (typeof payload.dark === 'boolean') {
    nativeTheme.themeSource = payload.dark ? 'dark' : 'light';
  }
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

interface SaveFilePayload {
  defaultName?: string;
  content: string;
  filters?: { name: string; extensions: string[] }[];
}

ipcMain.handle('app:save-file', async (event, payload: SaveFilePayload) => {
  if (!isTrustedIpcEvent(event)) return { saved: false, error: 'Untrusted app frame.' };
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return { saved: false, error: 'App window is unavailable.' };
  try {
    const result = await dialog.showSaveDialog(win, {
      defaultPath: payload.defaultName,
      filters: payload.filters,
    });
    if (result.canceled || !result.filePath) return { saved: false };
    fs.writeFileSync(result.filePath, payload.content, 'utf-8');
    return { saved: true, path: result.filePath };
  } catch (err) {
    return { saved: false, error: String(err) };
  }
});

// Compact mode: minimum width, full work-area height, docked right.
// Toggling again restores the bounds the window had before compacting.
let preCompactBounds: {
  bounds: Electron.Rectangle;
  maximized: boolean;
} | null = null;

const isCompactBounds = (win: BrowserWindow): boolean => {
  const b = win.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  return (
    b.width <= MIN_W + 8 &&
    Math.abs(b.x + b.width - (wa.x + wa.width)) <= 8 &&
    b.height >= wa.height - 8
  );
};

ipcMain.handle('window:toggle-compact', (event) => {
  if (!isTrustedIpcEvent(event)) return false;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return false;
  try {
    const wa = screen.getDisplayMatching(win.getBounds()).workArea;
    if (isCompactBounds(win)) {
      // Restore previous bounds, or a centered default window.
      const prev = preCompactBounds;
      preCompactBounds = null;
      if (prev) {
        win.setBounds(prev.bounds);
        if (prev.maximized) win.maximize();
      } else {
        win.setBounds({
          x: wa.x + Math.max(0, (wa.width - DEFAULT_W) / 2),
          y: wa.y + Math.max(0, (wa.height - DEFAULT_H) / 2),
          width: DEFAULT_W,
          height: DEFAULT_H,
        });
      }
      return false;
    }

    const wasMaximized = win.isMaximized();
    preCompactBounds = {
      bounds: wasMaximized ? win.getNormalBounds() : win.getBounds(),
      maximized: wasMaximized,
    };
    if (wasMaximized) win.unmaximize();
    win.setBounds({
      x: wa.x + wa.width - MIN_W,
      y: wa.y,
      width: MIN_W,
      height: wa.height,
    });
    return true;
  } catch (err) {
    console.error('Failed to toggle compact window bounds:', err);
    return false;
  }
});

// Always-on-top: pins the window above all normal windows until toggled off.
ipcMain.handle('window:toggle-always-on-top', (event) => {
  if (!isTrustedIpcEvent(event)) return false;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return false;
  try {
    const next = !win.isAlwaysOnTop();
    // 'screen-saver' keeps the window above regular and maximized windows.
    win.setAlwaysOnTop(next, 'screen-saver');
    return next;
  } catch (err) {
    console.error('Failed to toggle always-on-top:', err);
    return win.isAlwaysOnTop();
  }
});

// Hide/show the Windows title bar overlay (min/max/close buttons) when
// modals are open so they don't overlap popup content. Only applies on
// Windows where titleBarOverlay is used.
ipcMain.handle('window:set-title-bar-overlay', (event, visible: boolean) => {
  if (!isTrustedIpcEvent(event)) return;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return;
  // Only Windows uses titleBarOverlay; macOS/Linux have native controls
  if (process.platform !== 'win32') return;
  try {
    if (visible) {
      win.setTitleBarOverlay({
        color: '#00000000',
        symbolColor: '#a1a1aa',
        height: 36,
      });
    } else {
      // Height 0 removes the buttons entirely from the title bar
      win.setTitleBarOverlay({ height: 0 });
    }
  } catch (err) {
    console.error('Failed to set title bar overlay:', err);
  }
});

// Clipboard writes go through the main process: the renderer's permission
// handlers deny every web permission (including clipboard-write), which makes
// navigator.clipboard.writeText fail intermittently in Electron.
ipcMain.handle('app:clipboard-write', (event, text: string) => {
  if (!isTrustedIpcEvent(event)) return false;
  try {
    clipboard.writeText(typeof text === 'string' ? text : '');
    return true;
  } catch (err) {
    console.error('Failed to write clipboard:', err);
    return false;
  }
});

ipcMain.handle('app:open-external', async (event, url: string) => {
  if (!isTrustedIpcEvent(event)) return;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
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
    // Electron approves every permission request by default; the app needs
    // none (no notifications, media, serial, HID, etc.).
    const denyPermission = (_wc: Electron.WebContents, _permission: string, callback: (allowed: boolean) => void) => callback(false);
    session.defaultSession.setPermissionRequestHandler(denyPermission);
    session.defaultSession.setPermissionCheckHandler(() => false);

    const recovery = recoverUserDataAfterUpdate();
    if (!recovery.success) {
      dialog.showErrorBox(
        'Quite data recovery failed',
        `Quite could not restore your saved chats and settings after an update. Your recovery copy was kept at:\n\n${app.getPath('userData')}.update-recovery\n\n${recovery.error || ''}`
      );
      app.quit();
      return;
    }

    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('will-quit', (event) => {
  if (!app.isPackaged) return;

  // Keep the app alive until Windows confirms that the silent installer
  // process has actually started. Otherwise Electron can exit first and
  // leave the downloaded update unapplied.
  const fallbackInstall = installFallbackUpdateOnQuit();
  if (fallbackInstall) {
    event.preventDefault();
    void fallbackInstall.then((launched) => {
      if (!launched) {
        console.error('The downloaded update installer could not be started.');
      }
      const backup = backupUserDataForUpdate();
      if (!backup.success) {
        console.error('Quite is closing without an update recovery copy:', backup.error);
      }
      app.exit(0);
    });
    return;
  }

  const backup = backupUserDataForUpdate();
  if (!backup.success) {
    console.error('Quite is closing without an update recovery copy:', backup.error);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
