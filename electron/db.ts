import { app, ipcMain, safeStorage } from 'electron';
import path from 'path';
import fs from 'fs';
import { isTrustedIpcEvent } from './security';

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
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS secure storage is unavailable; API keys cannot be saved safely.');
  }
  try {
    const buffer = safeStorage.encryptString(plaintext);
    return 'enc:' + buffer.toString('base64');
  } catch (err) {
    console.error('safeStorage encryption failed:', err);
    throw new Error('OS secure storage could not encrypt the API key.');
  }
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
    console.error('An encrypted API key could not be opened because OS secure storage is unavailable.');
    return '';
  }
  // Plaintext is accepted only for legacy migration. All new writes go through
  // safeStorage, and legacy values are encrypted or removed during load.
  return cipherOrPlain;
}

// Persistence storage IPC handler (Stores conversations, endpoints/keys, configurations safely)
ipcMain.handle('db-load', async (event) => {
  if (!isTrustedIpcEvent(event)) return null;
  try {
    const p = getDbPath();
    if (!fs.existsSync(p)) {
      return null;
    }
    const data = fs.readFileSync(p, 'utf-8');
    const db = JSON.parse(data);
    if (db?.settings) {
      const migratedDb = JSON.parse(JSON.stringify(db));
      const migration = encryptEndpointKeys(migratedDb.settings);
      if (migration.changed) {
        const write = writeJsonFile(p, migratedDb);
        if (!write.success) {
          console.error('Could not migrate legacy API keys from quite_db.json:', write.error);
        }
        if (!migration.keysPersisted) {
          console.warn('Legacy plaintext API keys were cleared from disk because secure storage is unavailable.');
        }
      }
    }
    decryptEndpointKeys(db?.settings);
    return db;
  } catch (err) {
    console.error('Error reading db:', err);
    return null;
  }
});

ipcMain.handle('db-save', async (event, payload: string) => {
  if (!isTrustedIpcEvent(event)) return { success: false, error: 'Untrusted app frame.' };
  try {
    const db = JSON.parse(payload);
    const migration = encryptEndpointKeys(db?.settings);

    const securePayload = JSON.stringify(db, null, 2);
    const p = getDbPath();
    const tmp = p + '.tmp';
    fs.writeFileSync(tmp, securePayload, 'utf-8');
    fs.renameSync(tmp, p);
    return migration.keysPersisted
      ? { success: true }
      : { success: false, error: 'API keys were not saved because OS secure storage is unavailable.' };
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
  let keysPersisted = true;
  let changed = false;
  if (settings && Array.isArray(settings.endpoints)) {
    for (const ep of settings.endpoints) {
      if (!ep || typeof ep.apiKey !== 'string' || !ep.apiKey || ep.apiKey.startsWith('enc:')) continue;
      changed = true;
      try {
        ep.apiKey = encryptSecret(ep.apiKey);
      } catch {
        // Never preserve plaintext when the OS key store is unavailable.
        ep.apiKey = '';
        keysPersisted = false;
      }
    }
  }
  return { keysPersisted, changed };
}

ipcMain.handle('settings-load', async (event) => {
  if (!isTrustedIpcEvent(event)) return null;
  const raw = readJsonFile(getSettingsPath());
  if (!raw) return null;

  const migrated = JSON.parse(JSON.stringify(raw));
  const migration = encryptEndpointKeys(migrated);
  if (migration.changed) {
    const write = writeJsonFile(getSettingsPath(), migrated);
    if (!write.success) {
      console.error('Could not migrate legacy plaintext API keys from settings.json:', write.error);
    }
    if (!migration.keysPersisted) {
      console.warn('Legacy plaintext API keys were cleared from disk because secure storage is unavailable.');
    }
  }
  return decryptEndpointKeys(raw);
});

ipcMain.handle('settings-save', async (event, payload: string) => {
  if (!isTrustedIpcEvent(event)) return { success: false, error: 'Untrusted app frame.' };
  try {
    const settings = JSON.parse(payload);
    const migration = encryptEndpointKeys(settings);
    // Don't persist when key encryption failed: the payload now holds blanked
    // apiKeys, and writing it would erase keys that are still intact on disk.
    if (!migration.keysPersisted) {
      return { success: false, error: 'API keys were not saved because OS secure storage is unavailable.' };
    }
    return writeJsonFile(getSettingsPath(), settings);
  } catch (err: any) {
    console.error('Error saving settings:', err);
    return { success: false, error: err.message };
  }
});
