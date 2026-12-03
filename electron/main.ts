import { app, BrowserWindow, ipcMain, safeStorage, shell } from 'electron';
import electronUpdater from 'electron-updater';
import path from 'path';
import fs from 'fs';

const { autoUpdater } = electronUpdater;

let mainWindow: BrowserWindow | null = null;
let dbPath: string;

function getDbPath(): string {
  if (!dbPath) {
    dbPath = path.join(app.getPath('userData'), 'quite_db.json');
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  return dbPath;
}

function getWindowIcon(): string | undefined {
  const candidates = [
    path.join(import.meta.dirname, '../build/icon.ico'),
    path.join(import.meta.dirname, '../dist/icon.ico'),
    path.join(import.meta.dirname, '../public/icon.ico'),
    path.join(import.meta.dirname, '../dist/icon.png'),
    path.join(import.meta.dirname, '../public/icon.png'),
    path.join(import.meta.dirname, '../dist/logo.svg'),
    path.join(import.meta.dirname, '../public/logo.svg'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function createWindow() {
  const iconPath = getWindowIcon();

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    icon: iconPath,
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
      preload: path.join(import.meta.dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(url);
      }
    } catch {
      // Ignore invalid URLs
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl && url.startsWith(devUrl)) return;
    if (url.startsWith('file://')) return;
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        event.preventDefault();
        shell.openExternal(url);
      }
    } catch {
      // Ignore invalid URLs
    }
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(import.meta.dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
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

// Helper to safely encrypt a secret string with OS keychain / DPAPI
function encryptSecret(plaintext: string): string {
  if (!plaintext) return '';
  try {
    if (safeStorage.isEncryptionAvailable()) {
      const buffer = safeStorage.encryptString(plaintext);
      return 'enc:' + buffer.toString('base64');
    }
  } catch (err) {
    console.error('safeStorage encryption failed:', err);
  }
  return plaintext;
}

// Helper to safely decrypt a secret string
function decryptSecret(cipherOrPlain: string): string {
  if (!cipherOrPlain) return '';
  if (cipherOrPlain.startsWith('enc:')) {
    try {
      if (safeStorage.isEncryptionAvailable()) {
        const buffer = Buffer.from(cipherOrPlain.slice(4), 'base64');
        return safeStorage.decryptString(buffer);
      }
    } catch (err) {
      console.error('safeStorage decryption failed:', err);
    }
  }
  return cipherOrPlain;
}

// Persistence storage IPC handler (Stores conversations, endpoints/keys, configurations safely)
ipcMain.handle('db-load', async () => {
  try {
    const p = getDbPath();
    if (!fs.existsSync(p)) {
      return null;
    }
    const data = fs.readFileSync(p, 'utf-8');
    const db = JSON.parse(data);

    // Decrypt endpoint apiKeys if present
    if (db && db.settings && Array.isArray(db.settings.endpoints)) {
      for (const ep of db.settings.endpoints) {
        if (ep && ep.apiKey) {
          ep.apiKey = decryptSecret(ep.apiKey);
        }
      }
    }

    return db;
  } catch (err) {
    console.error('Error reading db:', err);
    return null;
  }
});

ipcMain.handle('db-save', async (_event, payload: string) => {
  try {
    const db = JSON.parse(payload);

    // Encrypt endpoint apiKeys before persisting to disk
    if (db && db.settings && Array.isArray(db.settings.endpoints)) {
      for (const ep of db.settings.endpoints) {
        if (ep && ep.apiKey) {
          ep.apiKey = encryptSecret(ep.apiKey);
        }
      }
    }

    const securePayload = JSON.stringify(db, null, 2);
    const p = getDbPath();
    const tmp = p + '.tmp';
    fs.writeFileSync(tmp, securePayload, 'utf-8');
    fs.renameSync(tmp, p);
    return { success: true };
  } catch (err: any) {
    console.error('Error saving db:', err);
    return { success: false, error: err.message };
  }
});

// --- AI request proxy ------------------------------------------------------
// The renderer is subject to CORS, and many local OpenAI-compatible servers
// (Ollama wrappers, copilot-api, llama.cpp, …) reject the browser preflight.
// Requests therefore go through the main process, which is not a browser.
interface AiProxyPayload {
  id?: string;
  url: string;
  headers: Record<string, string>;
  body: string;
}

const activeAiRequests = new Map<string, AbortController>();

ipcMain.handle('ai:request', async (_event, payload: AiProxyPayload) => {
  try {
    const response = await fetch(payload.url, {
      method: 'POST',
      headers: payload.headers,
      body: payload.body,
    });
    const text = await response.text();
    return { ok: response.ok, status: response.status, text };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      text: '',
      error: err?.message || 'Request failed',
    };
  }
});

ipcMain.on('ai:start', async (event, payload: AiProxyPayload) => {
  const id = payload.id || `ai-${Date.now()}`;
  const controller = new AbortController();
  activeAiRequests.set(id, controller);

  const send = (channel: string, data: Record<string, unknown>) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send(channel, { id, ...data });
    }
  };

  try {
    const response = await fetch(payload.url, {
      method: 'POST',
      headers: payload.headers,
      body: payload.body,
      signal: controller.signal,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      send('ai:error', {
        message: `API Error (${response.status}): ${text}`,
      });
      return;
    }

    if (!response.body) {
      send('ai:chunk', { text: await response.text() });
      send('ai:done', {});
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      send('ai:chunk', { text: decoder.decode(value, { stream: true }) });
    }
    const tail = decoder.decode();
    if (tail) send('ai:chunk', { text: tail });
    send('ai:done', {});
  } catch (err: any) {
    if (controller.signal.aborted) {
      send('ai:aborted', {});
    } else {
      send('ai:error', { message: err?.message || 'Request failed' });
    }
  } finally {
    activeAiRequests.delete(id);
  }
});

ipcMain.on('ai:abort', (_event, id: string) => {
  activeAiRequests.get(id)?.abort();
  activeAiRequests.delete(id);
});

ipcMain.on(
  'app:set-theme',
  (
    _event,
    payload: { color: string; symbolColor: string; backgroundColor: string }
  ) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
      if (payload.backgroundColor) {
        mainWindow.setBackgroundColor(payload.backgroundColor);
      }
      if (typeof mainWindow.setTitleBarOverlay === 'function') {
        mainWindow.setTitleBarOverlay({
          color: payload.color,
          symbolColor: payload.symbolColor,
          height: 36,
        });
      }
    } catch (err) {
      console.error('Failed to update title bar overlay:', err);
    }
  }
);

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

// --- Automatic Updater (electron-updater + GitHub Releases fallback) ---

type UpdaterEventPayload =
  | { type: 'checking' }
  | {
      type: 'available';
      version: string;
      notes: string;
      releaseUrl?: string;
      downloadUrl?: string;
      mode: 'auto' | 'fallback';
    }
  | { type: 'not-available'; version: string }
  | {
      type: 'progress';
      percent: number;
      bytesPerSecond: number;
      transferred: number;
      total: number;
    }
  | { type: 'downloaded'; version: string; notes: string; mode: 'auto' | 'fallback' }
  | { type: 'error'; message: string };

interface UpdaterSessionState {
  mode: 'auto' | 'fallback' | null;
  version: string;
  notes: string;
  downloadUrl?: string;
  releaseUrl?: string;
  downloadedFilePath?: string;
}

const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/slornex/Quite/releases/latest';

let updaterState: UpdaterSessionState = {
  mode: null,
  version: app.getVersion(),
  notes: '',
};
let isCheckingSilently = false;
let suppressAutoUpdaterError = false;

function sendUpdaterEvent(payload: UpdaterEventPayload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('updater:event', payload);
}

function normalizeReleaseNotes(
  releaseNotes: string | Array<{ version?: string; note?: string | null }> | null | undefined
): string {
  if (!releaseNotes) return 'No release notes provided.';
  if (typeof releaseNotes === 'string') return releaseNotes;
  if (Array.isArray(releaseNotes)) {
    const joined = releaseNotes
      .map((entry) => entry?.note || '')
      .filter(Boolean)
      .join('\n\n');
    return joined || 'No release notes provided.';
  }
  return 'No release notes provided.';
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;

autoUpdater.on('checking-for-update', () => {
  if (!isCheckingSilently) {
    sendUpdaterEvent({ type: 'checking' });
  }
});

autoUpdater.on('update-available', (info) => {
  const notes = normalizeReleaseNotes(info.releaseNotes);
  updaterState = {
    mode: 'auto',
    version: info.version,
    notes,
  };
  sendUpdaterEvent({
    type: 'available',
    version: info.version,
    notes,
    mode: 'auto',
  });
});

autoUpdater.on('update-not-available', (info) => {
  if (!isCheckingSilently) {
    sendUpdaterEvent({
      type: 'not-available',
      version: info?.version || app.getVersion(),
    });
  }
});

autoUpdater.on('download-progress', (progress) => {
  sendUpdaterEvent({
    type: 'progress',
    percent: progress.percent,
    bytesPerSecond: progress.bytesPerSecond,
    transferred: progress.transferred,
    total: progress.total,
  });
});

autoUpdater.on('update-downloaded', (info) => {
  const notes = normalizeReleaseNotes(info.releaseNotes) || updaterState.notes;
  updaterState = {
    ...updaterState,
    mode: 'auto',
    version: info.version,
    notes,
  };
  sendUpdaterEvent({
    type: 'downloaded',
    version: info.version,
    notes,
    mode: 'auto',
  });
});

autoUpdater.on('error', (err) => {
  if (suppressAutoUpdaterError || isCheckingSilently) return;
  sendUpdaterEvent({
    type: 'error',
    message: err?.message || 'Update check failed.',
  });
});

async function checkGithubFallback(silent: boolean) {
  if (!silent) sendUpdaterEvent({ type: 'checking' });
  const res = await fetch(GITHUB_LATEST_RELEASE_API, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) {
    throw new Error(`GitHub API returned ${res.status}`);
  }
  const release = (await res.json()) as {
    tag_name?: string;
    body?: string;
    html_url?: string;
    assets?: Array<{ name?: string; browser_download_url?: string }>;
  };
  const latestTag = String(release?.tag_name || '').trim();
  const cleanLatest = latestTag.replace(/^v/i, '');
  const current = app.getVersion();

  if (!cleanLatest || compareSemver(cleanLatest, current) <= 0) {
    if (!silent) {
      sendUpdaterEvent({ type: 'not-available', version: current });
    }
    return { available: false, version: current };
  }

  const exeAsset = Array.isArray(release.assets)
    ? release.assets.find((a) => String(a?.name || '').toLowerCase().endsWith('.exe'))
    : undefined;
  const notes = String(release?.body || 'No release notes provided.');
  const releaseUrl = release?.html_url || 'https://github.com/slornex/Quite/releases/latest';
  const downloadUrl = exeAsset?.browser_download_url || releaseUrl;

  updaterState = {
    mode: 'fallback',
    version: cleanLatest,
    notes,
    downloadUrl,
    releaseUrl,
  };

  sendUpdaterEvent({
    type: 'available',
    version: cleanLatest,
    notes,
    releaseUrl,
    downloadUrl,
    mode: 'fallback',
  });
  return { available: true, version: cleanLatest };
}

async function runUpdateCheck(silent: boolean) {
  isCheckingSilently = silent;
  try {
    if (app.isPackaged) {
      suppressAutoUpdaterError = true;
      try {
        await autoUpdater.checkForUpdates();
        return { ok: true };
      } catch {
        // Fallback to GitHub Releases API if latest.yml is missing or unreachable
        await checkGithubFallback(silent);
        return { ok: true };
      } finally {
        suppressAutoUpdaterError = false;
      }
    } else {
      await checkGithubFallback(silent);
      return { ok: true };
    }
  } catch (err: any) {
    const message = err?.message || 'Failed to check for updates.';
    if (!silent) {
      sendUpdaterEvent({ type: 'error', message });
    }
    return { ok: false, error: message };
  } finally {
    isCheckingSilently = false;
  }
}

ipcMain.handle('updater:get-version', () => app.getVersion());

ipcMain.handle('updater:check', async (_event, silent = false) => {
  return runUpdateCheck(Boolean(silent));
});

ipcMain.handle('updater:download', async () => {
  try {
    if (updaterState.mode === 'auto') {
      await autoUpdater.downloadUpdate();
      return { ok: true };
    }

    if (updaterState.mode === 'fallback' && updaterState.downloadUrl) {
      if (!updaterState.downloadUrl.toLowerCase().endsWith('.exe')) {
        await shell.openExternal(updaterState.downloadUrl);
        return { ok: true, openedExternal: true };
      }

      const res = await fetch(updaterState.downloadUrl);
      if (!res.ok || !res.body) {
        throw new Error(`Failed to download update (${res.status})`);
      }

      const total = Number(res.headers.get('content-length') || 0);
      const fileName =
        path.basename(new URL(updaterState.downloadUrl).pathname) ||
        `Quite.Setup.${updaterState.version}.exe`;
      const destPath = path.join(app.getPath('temp'), fileName);

      const fileStream = fs.createWriteStream(destPath);
      const reader = res.body.getReader();
      let transferred = 0;
      let lastTick = Date.now();
      let lastBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = Buffer.from(value);
        fileStream.write(chunk);
        transferred += chunk.length;

        const now = Date.now();
        if (now - lastTick >= 150 || (total > 0 && transferred >= total)) {
          const dt = Math.max((now - lastTick) / 1000, 0.05);
          const bytesPerSecond = Math.round((transferred - lastBytes) / dt);
          const percent = total > 0 ? Math.min(100, (transferred / total) * 100) : 0;
          sendUpdaterEvent({
            type: 'progress',
            percent,
            bytesPerSecond,
            transferred,
            total,
          });
          lastTick = now;
          lastBytes = transferred;
        }
      }

      await new Promise<void>((resolve, reject) => {
        fileStream.on('finish', () => resolve());
        fileStream.on('error', reject);
        fileStream.end();
      });

      updaterState.downloadedFilePath = destPath;
      sendUpdaterEvent({
        type: 'downloaded',
        version: updaterState.version,
        notes: updaterState.notes,
        mode: 'fallback',
      });
      return { ok: true };
    }

    return { ok: false, error: 'No pending update to download.' };
  } catch (err: any) {
    const message = err?.message || 'Failed to download update.';
    sendUpdaterEvent({ type: 'error', message });
    return { ok: false, error: message };
  }
});

ipcMain.handle('updater:install', async () => {
  if (updaterState.mode === 'auto') {
    autoUpdater.quitAndInstall(false, true);
    return;
  }
  if (updaterState.mode === 'fallback' && updaterState.downloadedFilePath) {
    await shell.openPath(updaterState.downloadedFilePath);
    app.quit();
  }
});

app.whenReady().then(() => {
  if (app.isPackaged) {
    setTimeout(() => {
      void runUpdateCheck(true);
    }, 3500);
  }
});
