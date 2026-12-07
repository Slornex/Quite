import { app, ipcMain, safeStorage } from 'electron';
import path from 'path';
import fs from 'fs';

let dbPath: string;
let settingsPath: string;

function getDbPath(): string {
  if (!dbPath) {
    dbPath = path.join(app.getPath('userData'), 'quite_db.json');
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  return dbPath;
}

function getSettingsPath(): string {
  if (!settingsPath) {
    settingsPath = path.join(app.getPath('userData'), 'settings.json');
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  }
  return settingsPath;
}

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
    decryptEndpointKeys(db?.settings);
    return db;
  } catch (err) {
    console.error('Error reading db:', err);
    return null;
  }
});

ipcMain.handle('db-save', async (_event, payload: string) => {
  try {
    const db = JSON.parse(payload);
    encryptEndpointKeys(db?.settings);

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

/* ------------------------------------------------------------------------ */
/* Settings persistence — dedicated settings.json so every preference is    */
/* user-editable. Missing fields fall back to app defaults on load.          */
/* ------------------------------------------------------------------------ */

function readJsonFile(p: string): any | null {
  try {
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, 'utf-8'));
  } catch (err) {
    console.error(`Error reading ${path.basename(p)}:`, err);
    return null;
  }
}

function writeJsonFile(p: string, data: unknown): { success: boolean; error?: string } {
  try {
    const tmp = p + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, p);
    return { success: true };
  } catch (err: any) {
    console.error(`Error saving ${path.basename(p)}:`, err);
    return { success: false, error: err.message };
  }
}

function decryptEndpointKeys(settings: any) {
  if (settings && Array.isArray(settings.endpoints)) {
    for (const ep of settings.endpoints) {
      if (ep && ep.apiKey) ep.apiKey = decryptSecret(ep.apiKey);
    }
  }
  return settings;
}

function encryptEndpointKeys(settings: any) {
  if (settings && Array.isArray(settings.endpoints)) {
    for (const ep of settings.endpoints) {
      if (ep && ep.apiKey) ep.apiKey = encryptSecret(ep.apiKey);
    }
  }
  return settings;
}

ipcMain.handle('settings-load', async () => {
  return decryptEndpointKeys(readJsonFile(getSettingsPath()));
});

ipcMain.handle('settings-save', async (_event, payload: string) => {
  try {
    const settings = encryptEndpointKeys(JSON.parse(payload));
    return writeJsonFile(getSettingsPath(), settings);
  } catch (err: any) {
    console.error('Error saving settings:', err);
    return { success: false, error: err.message };
  }
});
