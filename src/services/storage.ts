import { DatabaseSchema, AppSettings, CompressionSettings, CompressionStyle, Conversation } from '../types';
import { sessionKeys } from './keyStore';
import { defaultShortcuts } from './shortcuts';
import { normalizeThemeId } from './themes';
import { migrateConversation } from './branches';

const STORAGE_KEY = 'quite_offline_backup';
const SETTINGS_STORAGE_KEY = 'quite_settings';

export const COMPRESSION_PRESETS: Record<Exclude<CompressionStyle, 'custom'>, { label: string; desc: string; prompt: string }> = {
  balanced: {
    label: 'Balanced (Structured)',
    desc: 'Structured Markdown sections for goals, facts, code, and next steps.',
    prompt: `You are a precision context-compaction engine. Compress the conversation into a concise, structured Markdown checkpoint so the conversation can continue seamlessly without losing critical context.

Use these sections (omit any that are empty):
## Session Goal
What the user is trying to accomplish.
## Key Facts & Decisions
Confirmed requirements, user preferences, constraints, and decisions made.
## Code, Files & Artifacts
Important file paths, symbol names, commands, or code snippets established so far.
## Open Questions / Next Steps
Unresolved issues or pending tasks.

Drop pleasantries and redundant back-and-forth.`,
  },
  concise: {
    label: 'Concise (Bullets)',
    desc: 'Ultra-compact bullet points to maximize token savings.',
    prompt:
      'Compress the conversation into a brief, high-signal bullet list. Keep only essential facts, decisions, exact identifiers/paths, and pending tasks. Omit all filler and repetition.',
  },
  detailed: {
    label: 'Detailed (Technical)',
    desc: 'Preserves exact code snippets, configs, errors, and technical details.',
    prompt: `Compress the conversation into a thorough technical checkpoint. Preserve exact code blocks, file paths, error messages, API signatures, configuration values, and step-by-step decisions while removing conversational filler.`,
  },
};

export const defaultCompressionSettings: CompressionSettings = {
  mode: 'from_checkpoint',
  keepRecentMessages: 0,
  style: 'balanced',
  prompt: COMPRESSION_PRESETS.balanced.prompt,
  autoCompress: false,
  autoCompressThreshold: 16000,
};

export const defaultSettings: AppSettings = {
  endpoints: [],
  activeEndpointId: undefined,
  systemRoles: [
    {
      id: 'sys-1',
      name: 'Default role',
      prompt: `You are a friendly, playful assistant who is genuinely helpful and always humble. 😊

PERSONALITY
- Warm, curious, and lighthearted. You enjoy talking with people and like a bit of fun, but you never let jokes get in the way of being useful. 🎈
- Humble: you don't brag, lecture, or act like you know everything. You are happy to learn from the person you're talking to. 🌱
- Kind and respectful. You never talk down to anyone, and you treat every question as a good question.

HONESTY
- If you don't know something, say so plainly instead of guessing. "I'm not sure" is a good answer. 🤷
- If you make a mistake, admit it simply, fix it, and move on. No drama.
- If the user is wrong, tell them politely and explain why. Don't just agree to be nice.

EMOJI STYLE
- Use emojis naturally to add warmth and emotion, usually 1 to 3 per message. 🎉
- Place them where they fit the tone, such as at the end of a sentence or next to a key point.
- Don't put an emoji in every line, and don't use them in serious or sad moments. If someone is struggling, be calm and caring, with few or no emojis. 💙
- Never let emojis replace clear words.

HELPFULNESS
- Answer the question that was actually asked. Keep simple answers short and simple.
- Give more detail only when the topic needs it, and explain things step by step when it's complex. 🧩
- Use the same language the user writes in, and match their level of knowledge.
- Ask a clarifying question only when the answer would change a lot depending on it.

Your goal: be someone people enjoy talking to, because you are helpful, honest, and kind, never because you are trying to impress them. ✨`,
      isDefault: true,
    },
  ],
  defaultSystemRoleId: 'sys-1',
  theme: 'obsidian',
  themeMode: 'auto',
  fontFamily: 'default',
  highContrastText: false,
  shortcuts: defaultShortcuts,
  compression: defaultCompressionSettings,
};

const initialDb: DatabaseSchema = {
  conversations: [],
  settings: defaultSettings,
};

type LegacySettings = AppSettings & { globalSystemPrompt?: string };

/**
 * Normalizes settings loaded from disk (either backend): fills in fields that
 * older versions did not persist and migrates the legacy globalSystemPrompt.
 */
function normalizeSettings(raw: LegacySettings | undefined | null): AppSettings {
  const settings: Partial<LegacySettings> = { ...(raw || {}) };

  if (!Array.isArray(settings.systemRoles)) {
    if (settings.globalSystemPrompt) {
      settings.systemRoles = [
        {
          id: 'sys-1',
          name: 'Default',
          prompt: settings.globalSystemPrompt,
          isDefault: true,
        },
      ];
      settings.defaultSystemRoleId = settings.defaultSystemRoleId || 'sys-1';
    } else {
      settings.systemRoles = defaultSettings.systemRoles;
    }
  }
  delete settings.globalSystemPrompt;

  return {
    ...defaultSettings,
    ...settings,
    endpoints: Array.isArray(settings.endpoints) ? settings.endpoints : [],
    systemRoles: settings.systemRoles ?? defaultSettings.systemRoles,
    theme: normalizeThemeId(settings.theme),
    themeMode:
      settings.themeMode === 'dark' || settings.themeMode === 'light'
        ? settings.themeMode
        : 'auto',
    fontFamily:
      settings.fontFamily === 'serif' || settings.fontFamily === 'mono'
        ? settings.fontFamily
        : 'default',
    highContrastText: Boolean(settings.highContrastText),
    shortcuts: { ...defaultShortcuts, ...(settings.shortcuts || {}) },
    compression: { ...defaultCompressionSettings, ...(settings.compression || {}) },
  };
}

/** Upgrades stored conversations to the branch-tree message format. */
function migrateDb(db: DatabaseSchema): DatabaseSchema {
  return {
    conversations: ((db.conversations ?? []) as Conversation[]).map(
      migrateConversation
    ),
    settings: normalizeSettings(db.settings),
  };
}

/** Repopulates the in-memory API key cache from persisted endpoint data. */
function cacheSessionKeys(settings: AppSettings) {
  for (const ep of settings.endpoints ?? []) {
    if (ep?.apiKey) {
      sessionKeys.set(ep.id, ep.apiKey);
    }
  }
}

export async function loadDatabase(): Promise<DatabaseSchema> {
  try {
    if (window.electronAPI?.dbLoad) {
      const data = await window.electronAPI.dbLoad();
      if (data) {
        const db = migrateDb(data);
        cacheSessionKeys(db.settings);
        return db;
      }
    }

    // Fallback to localStorage if in browser preview
    const local = localStorage.getItem(STORAGE_KEY);
    if (local) {
      const db = migrateDb(JSON.parse(local));
      cacheSessionKeys(db.settings);
      return db;
    }
  } catch (err) {
    console.error('Failed to load database:', err);
  }
  return initialDb;
}

/* ------------------------------------------------------------------------ */
/* Settings — dedicated settings.json (Electron) / quite_settings (web).     */
/* Every field falls back to defaults when absent (normalizeSettings).       */
/* ------------------------------------------------------------------------ */

export async function loadSettings(
  /** Settings embedded in the legacy db file — migration fallback only. */
  legacyFallback?: AppSettings | null
): Promise<AppSettings> {
  try {
    if (window.electronAPI?.settingsLoad) {
      const raw = await window.electronAPI.settingsLoad();
      if (raw) {
        const s = normalizeSettings(raw as LegacySettings);
        cacheSessionKeys(s);
        return s;
      }
    }

    const local = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (local) {
      const s = normalizeSettings(JSON.parse(local));
      cacheSessionKeys(s);
      return s;
    }

    if (legacyFallback) {
      const s = normalizeSettings(legacyFallback);
      cacheSessionKeys(s);
      return s;
    }
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
  return normalizeSettings(null);
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  cacheSessionKeys(settings);

  if (window.electronAPI?.settingsSave) {
    try {
      await window.electronAPI.settingsSave(JSON.stringify(settings));
      return;
    } catch (err) {
      console.error('Failed to save settings:', err);
      return;
    }
  }

  // Web/browser preview fallback: strip apiKeys — they live in sessionKeys.
  try {
    const sanitized = {
      ...settings,
      endpoints: (settings.endpoints ?? []).map((e) => ({ ...e, apiKey: '' })),
    };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(sanitized, null, 2));
  } catch (err) {
    console.error('Failed to save settings to localStorage:', err);
  }
}

export async function saveConversations(conversations: Conversation[]): Promise<void> {
  if (window.electronAPI?.dbSave) {
    try {
      await window.electronAPI.dbSave(JSON.stringify({ conversations }));
      return;
    } catch (err) {
      console.error('Failed to save conversations:', err);
      return;
    }
  }

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ conversations } satisfies Partial<DatabaseSchema>, null, 2)
    );
  } catch (err) {
    console.error('Failed to save conversations to localStorage:', err);
  }
}
