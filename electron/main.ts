import { app, BrowserWindow, ipcMain, safeStorage, shell } from 'electron';
import path from 'path';
import fs from 'fs';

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
    backgroundColor: '#212121',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#171717',
      symbolColor: '#9ca3af',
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
