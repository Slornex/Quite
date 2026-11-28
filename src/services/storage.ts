import { DatabaseSchema, AppSettings, Conversation } from '../types';
import { sessionKeys } from './keyStore';
import { defaultShortcuts } from './shortcuts';
import { migrateConversation } from './branches';

const STORAGE_KEY = 'quite_offline_backup';

export const defaultSettings: AppSettings = {
  endpoints: [],
  activeEndpointId: undefined,
  systemRoles: [
    {
      id: 'sys-1',
      name: 'Default',
      prompt: 'You are a helpful, direct, and intelligent assistant.',
      isDefault: true,
    },
  ],
  defaultSystemRoleId: 'sys-1',
  theme: 'dark',
  shortcuts: defaultShortcuts,
};

const initialDb: DatabaseSchema = {
  conversations: [],
  settings: defaultSettings,
};

/** Upgrades stored conversations to the branch-tree message format. */
function migrateDb(db: DatabaseSchema): DatabaseSchema {
  return {
    ...db,
    conversations: ((db.conversations ?? []) as Conversation[]).map(
      migrateConversation
    ),
  };
}

export async function loadDatabase(): Promise<DatabaseSchema> {
  try {
    if (window.electronAPI?.dbLoad) {
      const data = await window.electronAPI.dbLoad();
      if (data && data.settings) {
        // Migrate legacy settings that had globalSystemPrompt instead of systemRoles.
        const settings = data.settings as AppSettings & { globalSystemPrompt?: string };
        if (!settings.systemRoles && settings.globalSystemPrompt) {
          settings.systemRoles = [
            {
              id: 'sys-1',
              name: 'Default',
              prompt: settings.globalSystemPrompt,
              isDefault: true,
            },
          ];
          settings.defaultSystemRoleId = 'sys-1';
          delete settings.globalSystemPrompt;
        }
        // Repopulate in-memory key cache from persisted data.
        for (const ep of settings.endpoints) {
          if (ep.apiKey) {
            sessionKeys.set(ep.id, ep.apiKey);
          }
        }
        return migrateDb(data);
      }
    }
    
    // Fallback to localStorage if in browser preview
    const local = localStorage.getItem(STORAGE_KEY);
    if (local) {
      const parsed = JSON.parse(local);
      const settings = parsed.settings as AppSettings & { globalSystemPrompt?: string };
      if (!settings.systemRoles && settings.globalSystemPrompt) {
        settings.systemRoles = [
          {
            id: 'sys-1',
            name: 'Default',
            prompt: settings.globalSystemPrompt,
            isDefault: true,
          },
        ];
        settings.defaultSystemRoleId = 'sys-1';
        delete settings.globalSystemPrompt;
      }
      for (const ep of settings.endpoints) {
        if (ep.apiKey) {
          sessionKeys.set(ep.id, ep.apiKey);
        }
      }
      return migrateDb(parsed);
    }
  } catch (err) {
    console.error('Failed to load database:', err);
  }
  return initialDb;
}

export async function saveDatabase(data: DatabaseSchema): Promise<void> {
  // Cache plaintext keys in memory for the running session
  for (const ep of data.settings.endpoints) {
    if (ep.apiKey) {
      sessionKeys.set(ep.id, ep.apiKey);
    }
  }

  const isElectron = Boolean(window.electronAPI?.dbSave);

  if (isElectron) {
    // When running in Electron, the main process encrypts apiKeys with OS safeStorage (DPAPI/Keychain)
    const json = JSON.stringify(data, null, 2);
    try {
      await window.electronAPI!.dbSave(json);
    } catch (err) {
      console.error('Failed to save to electron db:', err);
    }
  } else {
    // Web/browser preview fallback: Never write plaintext API keys to unencrypted localStorage.
    // Strip apiKey before saving to localStorage; runtime session uses sessionKeys in memory.
    const sanitized: DatabaseSchema = {
      conversations: data.conversations,
      settings: {
        ...data.settings,
        endpoints: data.settings.endpoints.map((e) => ({
          ...e,
          apiKey: '',
        })),
      },
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized, null, 2));
    } catch (err) {
      console.error('Failed to save to localStorage:', err);
    }
  }
}
