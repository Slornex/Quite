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

interface DecryptedSecret {
  plaintext: string;
  reencrypted?: string;
}

// Helper to safely encrypt a secret string with OS keychain / DPAPI
async function encryptSecret(plaintext: string): Promise<string> {
  if (!plaintext) return '';
  const available = await safeStorage.isAsyncEncryptionAvailable().catch(() => false);
  if (!available) {
    throw new Error('OS secure storage is unavailable; API keys cannot be saved safely.');
  }
  try {
    const buffer = await safeStorage.encryptStringAsync(plaintext);
    return 'enc:' + buffer.toString('base64');
  } catch (err) {
    console.error('OS secure storage could not encrypt an API key:', err);
    throw new Error('OS secure storage could not encrypt the API key.');
  }
}

// Helper to safely decrypt a secret string
async function decryptSecret(cipherOrPlain: string): Promise<DecryptedSecret> {
  if (!cipherOrPlain) return { plaintext: '' };
  if (!cipherOrPlain.startsWith('enc:')) {
    // Plaintext is accepted only for legacy migration. All new writes go through
    // safeStorage, and legacy values are encrypted or removed during load.
    return { plaintext: cipherOrPlain };
  }

  const available = await safeStorage.isAsyncEncryptionAvailable().catch(() => false);
  if (!available) {
    console.warn('OS secure storage is unavailable; encrypted API keys cannot be decrypted.');
    return { plaintext: '' };
  }

  let plaintext: string;
  let shouldReEncrypt = false;
  try {
    const buffer = Buffer.from(cipherOrPlain.slice(4), 'base64');
    const decrypted = await safeStorage.decryptStringAsync(buffer);
    plaintext = decrypted.result;
    shouldReEncrypt = decrypted.shouldReEncrypt;
  } catch (err) {
    console.error('Could not decrypt an API key with OS secure storage:', err);
    return { plaintext: '' };
  }

  if (!shouldReEncrypt) return { plaintext };

  try {
    return { plaintext, reencrypted: await encryptSecret(plaintext) };
  } catch (err) {
    console.warn('Could not re-encrypt an API key after OS key rotation:', err);
    return { plaintext };
  }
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
      const loaded = await loadEndpointKeys(db.settings);
      if (loaded.changed) {
        const write = writeJsonFile(p, { ...db, settings: loaded.persistedSettings });
        if (!write.success) {
          console.error('Could not migrate API keys in quite_db.json:', write.error);
        }
        if (!loaded.keysPersisted) {
          console.warn('Legacy plaintext API keys were cleared from disk because secure storage is unavailable.');
        }
      }
      db.settings = loaded.settings;
    }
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
    const migration = await encryptEndpointKeys(db?.settings);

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

interface EndpointKeysLoadResult {
  settings: any;
  persistedSettings: any;
  changed: boolean;
  keysPersisted: boolean;
}

async function loadEndpointKeys(settings: any): Promise<EndpointKeysLoadResult> {
  if (!settings || !Array.isArray(settings.endpoints)) {
    return { settings, persistedSettings: settings, changed: false, keysPersisted: true };
  }

  const decryptedSettings = JSON.parse(JSON.stringify(settings));
  const persistedSettings = JSON.parse(JSON.stringify(settings));
  let changed = false;
  let keysPersisted = true;

  for (let i = 0; i < decryptedSettings.endpoints.length; i++) {
    const ep = decryptedSettings.endpoints[i];
    const persistedEp = persistedSettings.endpoints[i];
    if (!ep || typeof ep.apiKey !== 'string' || !ep.apiKey) continue;

    if (ep.apiKey.startsWith('enc:')) {
      const decrypted = await decryptSecret(ep.apiKey);
      ep.apiKey = decrypted.plaintext;
      if (decrypted.reencrypted) {
        persistedEp.apiKey = decrypted.reencrypted;
        changed = true;
      }
      continue;
    }

    try {
      persistedEp.apiKey = await encryptSecret(ep.apiKey);
      changed = true;
    } catch {
      // Never preserve plaintext when the OS key store is unavailable.
      persistedEp.apiKey = '';
      keysPersisted = false;
      changed = true;
    }
  }

  return { settings: decryptedSettings, persistedSettings, changed, keysPersisted };
}

async function encryptEndpointKeys(settings: any) {
  let keysPersisted = true;
  let changed = false;
  if (settings && Array.isArray(settings.endpoints)) {
    for (const ep of settings.endpoints) {
      if (!ep || typeof ep.apiKey !== 'string' || !ep.apiKey || ep.apiKey.startsWith('enc:')) continue;
      changed = true;
      try {
        ep.apiKey = await encryptSecret(ep.apiKey);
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

  const loaded = await loadEndpointKeys(raw);
  if (loaded.changed) {
    const write = writeJsonFile(getSettingsPath(), loaded.persistedSettings);
    if (!write.success) {
      console.error('Could not migrate API keys in settings.json:', write.error);
    }
    if (!loaded.keysPersisted) {
      console.warn('Legacy plaintext API keys were cleared from disk because secure storage is unavailable.');
    }
  }
  return loaded.settings;
});

ipcMain.handle('settings-save', async (event, payload: string) => {
  if (!isTrustedIpcEvent(event)) return { success: false, error: 'Untrusted app frame.' };
  try {
    const settings = JSON.parse(payload);
    const migration = await encryptEndpointKeys(settings);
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
