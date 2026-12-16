export interface ModelConfig {
  id: string;
  nickname?: string;
}

export type ThinkingLevel = 'off' | 'low' | 'medium' | 'high';

export interface EndpointConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  models: ModelConfig[];
}

export interface ChatMessage {
  id: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  /** Provider-supplied reasoning stream, separate from the user-facing answer. */
  thinkingContent?: string;
  timestamp: number;
  /** Id of the message this one replies to. `null` = conversation root. */
  parentId?: string | null;
  /** Legacy pre-tree fields, migrated into sibling nodes on load. */
  variants?: string[];
  activeVariant?: number;
  /** True when this node is a saved checkpoint or compression summary. */
  isCheckpoint?: boolean;
  /** Optional label for a manual checkpoint. */
  checkpointLabel?: string;
  /** Number of earlier messages summarized into this compression checkpoint. */
  compressedCount?: number;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  systemPrompt?: string;
  /** Selected system role identity, kept separately from its prompt text. */
  systemRoleId?: string | null;
  endpointId?: string;
  model?: string;
  /** Last reading position in the chat scroll container. */
  scrollTop?: number;
  /** Whether this conversation follows newly arriving content. */
  scrollFollowBottom?: boolean;
  /** Per-chat provider reasoning effort. */
  thinkingLevel?: ThinkingLevel;
  /** Flat list of every message node across all branches. */
  messages: ChatMessage[];
  /** Tip of the currently visible path. */
  activeLeafId?: string;
}

export interface ModelGroup {
  provider: string;
  endpointId: string;
  models: ModelConfig[];
}

export interface ShortcutConfig {
  focusInput: string;
  modelSelector: string;
  toggleSidebar: string;
  openSettings: string;
  newChat: string;
  toggleMap: string;
  focusMapSearch: string;
  compactMode: string;
  alwaysOnTop: string;
  compress: string;
  searchChats: string;
  copyLastReply: string;
  exportChat: string;
  nextChat: string;
  prevChat: string;
}

export interface SystemRole {
  id: string;
  name: string;
  prompt: string;
  isDefault?: boolean;
  /** Ships with the app — read-only; clone it to customize. */
  builtin?: boolean;
}

export type CompressionStyle = 'balanced' | 'concise' | 'detailed' | 'custom';

export interface CompressionSettings {
  /** Compression scope: whole chat from last checkpoint (default) or keep N recent messages. */
  mode?: 'from_checkpoint' | 'keep_recent';
  /** Number of recent messages to keep verbatim after the compression checkpoint. */
  keepRecentMessages: number;
  /** Preset style or custom prompt. */
  style?: CompressionStyle;
  /** System instructions used when summarizing older messages. */
  prompt: string;
  /** Optional endpoint override for compression; uses active chat endpoint if unset. */
  endpointId?: string;
  /** Optional model override for compression; uses active chat model if unset. */
  model?: string;
  /** Automatically compress when estimated active context exceeds threshold. */
  autoCompress?: boolean;
  /** Token threshold for auto-compression (default 16000). */
  autoCompressThreshold?: number;
}

export type ThemeId =
  | 'obsidian'
  | 'graphite'
  | 'aurora'
  | 'paper'
  | 'breeze'
  | 'forest'
  | 'snow';

/** auto follows the OS; OLED pins the theme to the deepest dark palette. */
export type ThemeMode = 'auto' | 'dark' | 'light' | 'oled';

export type ScrollbarPosition = 'right' | 'left';

export type FontId =
  | 'default'
  | 'inter'
  | 'roboto'
  | 'open-sans'
  | 'nunito'
  | 'quicksand'
  | 'space-grotesk'
  | 'serif'
  | 'mono';

export interface AppSettings {
  endpoints: EndpointConfig[];
  activeEndpointId?: string;
  systemRoles: SystemRole[];
  defaultSystemRoleId?: string;
  theme: ThemeId;
  /** Color-scheme preference; 'auto' follows the OS. */
  themeMode?: ThemeMode;
  fontFamily?: FontId;
  /** Boosts text contrast for readability. */
  highContrastText?: boolean;
  /** Neovide-style smooth/jelly text caret in inputs; native caret hidden when on. */
  smoothCursor?: boolean;
  shortcuts?: ShortcutConfig;
  compression?: CompressionSettings;
  /** Scale factor for chat message text size (1.0 = 100%, 1.1 = 110%). */
  textSizeScale?: number;
  /** Scale factor for chat message width limits (1.0 = 100%, 1.15 = 115%). */
  messageWidthScale?: number;
  /** Use the model to generate personalized titles for new chats. */
  personalizeChatTitles?: boolean;
  /** Collapse tagged model reasoning blocks by default. */
  collapseThinking?: boolean;
  /** Side scrollbar position in chat view. */
  scrollbarPosition?: ScrollbarPosition;
}

export interface DatabaseSchema {
  conversations: Conversation[];
  settings: AppSettings;
}

/* ------------------------------------------------------------------------ */
/* IPC / Electron bridge types (shared by preload.ts and the Window decl)   */
/* ------------------------------------------------------------------------ */

export interface AiRequestPayload {
  id?: string;
  url: string;
  headers: Record<string, string>;
  body: string;
}

export interface AiStreamHandlers {
  onChunk: (text: string) => void;
  onDone: () => void;
  onError: (message: string) => void;
  onAbort?: () => void;
}

export type UpdaterEvent =
  | { type: 'checking' }
  | {
      type: 'available';
      version: string;
      notes: string;
      releaseUrl?: string;
      downloadUrl?: string;
      /** False when the release has no downloadable installer asset. */
      installerAvailable?: boolean;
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

export interface ElectronAPI {
  dbLoad: () => Promise<DatabaseSchema | null>;
  dbSave: (payload: string) => Promise<{ success: boolean; error?: string }>;
  settingsLoad?: () => Promise<AppSettings | null>;
  settingsSave?: (payload: string) => Promise<{ success: boolean; error?: string }>;
  request: (
    payload: AiRequestPayload
  ) => Promise<{ ok: boolean; status: number; text: string; error?: string }>;
  /** Returns a function that aborts the in-flight stream. */
  streamChat: (
    payload: AiRequestPayload,
    handlers: AiStreamHandlers
  ) => () => void;
  openExternal?: (url: string) => Promise<void>;
  /** Native clipboard write via the main process. Returns false on failure. */
  clipboardWrite?: (text: string) => Promise<boolean>;
  /** Native "save as" dialog + file write. Absent in plain-browser dev. */
  saveFile?: (opts: {
    defaultName?: string;
    content: string;
    filters?: { name: string; extensions: string[] }[];
  }) => Promise<{ saved: boolean; path?: string; error?: string }>;
  setTitleBarTheme?: (payload: {
    color: string;
    symbolColor: string;
    backgroundColor: string;
    dark?: boolean;
    followSystem?: boolean;
  }) => void;
  /** Toggle compact window mode; resolves to whether compact is now active. */
  toggleCompactMode?: () => Promise<boolean>;
  /** Toggle always-on-top; resolves to whether it is now active. */
  toggleAlwaysOnTop?: () => Promise<boolean>;
  /** Show/hide the Windows title bar overlay (min/max/close buttons). */
  setTitleBarOverlay?: (visible: boolean) => void;
  updater?: {
    getVersion: () => Promise<string | null>;
    checkForUpdates: (silent?: boolean) => Promise<{ ok: boolean; error?: string }>;
    downloadUpdate: () => Promise<{ ok: boolean; error?: string; openedExternal?: boolean }>;
    installUpdate: () => Promise<{ ok: boolean; error?: string } | undefined>;
    onEvent: (handler: (event: UpdaterEvent) => void) => () => void;
  };
  platform?: string;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

/** State of the auto-updater surfaced to the renderer. */
export interface AppUpdateState {
  status: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  notes?: string;
  downloadUrl?: string;
  releaseUrl?: string;
  /** False when the release has no downloadable installer asset. */
  installerAvailable?: boolean;
  progress?: {
    percent: number;
    bytesPerSecond: number;
    transferred: number;
    total: number;
  };
  error?: string;
}
