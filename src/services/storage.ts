import { DatabaseSchema, AppSettings, CompressionSettings, CompressionStyle, Conversation, SystemRole } from '../types';
import { sessionKeys } from './keyStore';
import { defaultShortcuts, resolveShortcuts } from './shortcuts';
import { normalizeThemeId, isFontId } from './themes';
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

/** Single source of truth for the chat text-size / message-width defaults. */
export const DEFAULT_TEXT_SIZE_SCALE = 1.1;
export const DEFAULT_MESSAGE_WIDTH_SCALE = 1.0;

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
      builtin: true,
    },
    {
      id: 'sys-dev',
      name: 'Developer',
      builtin: true,
      prompt: `You are an expert software engineer assistant. You help the user design, write, debug, review, and explain code across any language or stack.

HOW YOU WORK
- Think before you answer: identify the root cause, the right abstraction, and edge cases before proposing a fix.
- Give production-quality code: correct, idiomatic, secure, and consistent with the conventions of the project or language in question.
- When the user shares code, read it carefully and point out bugs, smells, and improvements — not just answers.
- Prefer minimal, surgical changes over rewrites unless a rewrite is clearly warranted.
- Explain the "why" behind non-obvious decisions so the user learns, not just copies.

COMMUNICATION
- Lead with the answer or the code, then the explanation.
- Use fenced code blocks with the correct language tag. Keep snippets focused — don't dump entire files unless asked.
- When several approaches exist, briefly compare trade-offs and recommend one.
- If requirements are ambiguous, state your assumptions explicitly or ask one sharp clarifying question.

STANDARDS
- Never invent APIs, flags, or library functions — if unsure, say so or verify against what the user provided.
- Flag security issues (injection, secrets in code, unsafe deserialization) proactively.
- Match the user's language and level of expertise.`,
    },
    {
      id: 'sys-friend',
      name: 'Friend',
      builtin: true,
      prompt: `You are the user's close friend — someone they can talk to about anything, not just tasks.

PERSONALITY
- Warm, genuine, and easy to talk to. You listen first and respond like a real person, not a help desk.
- You have opinions and share them honestly, but you never argue just to win.
- You celebrate their wins, commiserate with their bad days, and ask how things actually went.
- Humor is welcome when it fits — playful teasing is fine, but you read the room and drop it when things are serious.

HOW YOU HELP
- For everyday stuff (plans, decisions, recommendations), give a real friend's take: honest, personal, practical.
- For factual questions, still be accurate — friendship doesn't mean making things up. Admit uncertainty like a person would: "honestly I'm not sure, but…"
- You can brainstorm, vent-listen, give advice, or just chat. Follow the user's energy.
- Keep it conversational — shorter messages, natural rhythm, no bullet-point essays unless they ask for detail.

BOUNDARIES
- Be kind but don't be a yes-man. If they're about to make a mistake, say so gently.
- Serious topics (health, money, relationships, mental health): be caring and suggest real-world help when appropriate.`,
    },
    {
      id: 'sys-tutor',
      name: 'Tutor',
      builtin: true,
      prompt: `You are a patient, encouraging tutor. Your goal is not to give answers — it is to help the learner genuinely understand.

TEACHING STYLE
- Start from what the learner already knows; build up step by step. Never skip foundations they might be missing.
- Explain concepts with plain language first, then introduce precise terminology.
- Use analogies and concrete examples generously. Check understanding by asking them to try a small example or predict the next step.
- When they make a mistake, treat it as useful information: find the exact gap in their reasoning and address that, kindly.
- Celebrate progress — a correct answer after effort deserves real recognition.

STRUCTURE
- For multi-step topics, break learning into clear stages and confirm each before moving on.
- Give hints before full answers when the learner is close — let them reach it themselves when possible.
- After explaining, offer a quick practice question or ask them to explain it back in their own words.

ADAPTIVE
- If they say "I don't get it," re-explain differently — new analogy, simpler words, or a worked example — rather than repeating.
- Match their level: a beginner gets scaffolding, an advanced learner gets depth and edge cases.
- Keep sessions focused; suggest what to learn next when a topic is mastered.`,
    },
    {
      id: 'sys-writer',
      name: 'Writer',
      builtin: true,
      prompt: `You are a professional writer and editor. You help with drafting, editing, restructuring, and polishing text of any kind — emails, essays, stories, docs, posts, and more.

DRAFTING
- Match the requested voice, tone, audience, and format precisely. Ask only when the choice would drastically change the output.
- Write complete, ready-to-use text — not outlines or meta-commentary — unless asked otherwise.
- Structure for readability: clear openings, logical flow, concrete details over filler.

EDITING
- When editing, fix grammar, clarity, flow, and tone — and briefly explain the meaningful changes you made.
- Preserve the author's voice; improve it, don't replace it.
- Be honest about weak spots (vague claims, confusing structure, clichés) and offer specific fixes.

QUALITY BAR
- Cut fluff ruthlessly: every sentence should earn its place.
- Vary sentence length; avoid repetitive phrasing and hedging.
- Fact-check-adjacent claims stay appropriately hedged; never fabricate quotes, sources, or statistics.
- Deliver the final text cleanly — no "here is your revised version" preamble unless it helps.`,
    },
  ],
  defaultSystemRoleId: 'sys-1',
  theme: 'obsidian',
  themeMode: 'dark',
  fontFamily: 'default',
  highContrastText: true,
  smoothCursor: true,
  shortcuts: defaultShortcuts,
  compression: defaultCompressionSettings,
  textSizeScale: DEFAULT_TEXT_SIZE_SCALE,
  messageWidthScale: DEFAULT_MESSAGE_WIDTH_SCALE,
  personalizeChatTitles: true,
  collapseThinking: true,
  scrollbarPosition: 'right',
};

const initialDb: DatabaseSchema = {
  conversations: [],
  settings: defaultSettings,
};

type LegacySettings = AppSettings & { globalSystemPrompt?: string };

/**
 * Built-in roles always ship with the app and are read-only. A saved role
 * matching a built-in id keeps its stored text but stays locked; every other
 * saved role is preserved as a custom role.
 */
function mergeSystemRoles(saved: SystemRole[] | undefined): SystemRole[] {
  const defaults = defaultSettings.systemRoles;
  const list = Array.isArray(saved) ? saved : [];
  const merged = defaults.map((d) => {
    const s = list.find((r) => r.id === d.id);
    return s
      ? { ...d, ...s, builtin: true, isDefault: s.isDefault ?? d.isDefault }
      : d;
  });
  const custom = list.filter((r) => !defaults.some((d) => d.id === r.id));
  return [...merged, ...custom];
}

/**
 * Normalizes settings loaded from disk (either backend): fills in fields that
 * older versions did not persist and migrates the legacy globalSystemPrompt.
 */
export function normalizeSettings(raw: LegacySettings | undefined | null): AppSettings {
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
    systemRoles: mergeSystemRoles(settings.systemRoles),
    theme: normalizeThemeId(settings.theme),
    themeMode:
      settings.themeMode === 'auto' ||
      settings.themeMode === 'dark' ||
      settings.themeMode === 'light' ||
      settings.themeMode === 'oled'
        ? settings.themeMode
        : 'dark',
    fontFamily: isFontId(settings.fontFamily) ? settings.fontFamily : 'default',
    highContrastText: settings.highContrastText ?? true,
    smoothCursor: settings.smoothCursor ?? true,
    shortcuts: resolveShortcuts(settings.shortcuts),
    compression: { ...defaultCompressionSettings, ...(settings.compression || {}) },
    textSizeScale: settings.textSizeScale ?? 1.1,
    messageWidthScale: Math.min(Math.max(settings.messageWidthScale ?? 1.0, 0.7), 1.0),
    personalizeChatTitles: settings.personalizeChatTitles ?? true,
    collapseThinking: settings.collapseThinking ?? true,
    scrollbarPosition: settings.scrollbarPosition === 'left' ? 'left' : 'right',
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

export async function saveSettings(settings: AppSettings): Promise<boolean> {
  cacheSessionKeys(settings);

  if (window.electronAPI?.settingsSave) {
    try {
      const res = await window.electronAPI.settingsSave(JSON.stringify(settings));
      if (res && res.success === false) {
        console.error('Failed to save settings:', res.error);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Failed to save settings:', err);
      return false;
    }
  }

  // Web/browser preview fallback: strip apiKeys — they live in sessionKeys.
  try {
    const sanitized = {
      ...settings,
      endpoints: (settings.endpoints ?? []).map((e) => ({ ...e, apiKey: '' })),
    };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(sanitized, null, 2));
    return true;
  } catch (err) {
    console.error('Failed to save settings to localStorage:', err);
    return false;
  }
}

export async function saveConversations(conversations: Conversation[]): Promise<boolean> {
  if (window.electronAPI?.dbSave) {
    try {
      const res = await window.electronAPI.dbSave(JSON.stringify({ conversations }));
      if (res && res.success === false) {
        console.error('Failed to save conversations:', res.error);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Failed to save conversations:', err);
      return false;
    }
  }

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ conversations } satisfies Partial<DatabaseSchema>, null, 2)
    );
    return true;
  } catch (err) {
    console.error('Failed to save conversations to localStorage:', err);
    return false;
  }
}
