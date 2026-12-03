export interface ModelConfig {
  id: string;
  nickname?: string;
}

export interface EndpointConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  apiKeyHash?: string;
  models: ModelConfig[];
}

export interface ChatMessage {
  id: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  timestamp: number;
  images?: string[];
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
  endpointId?: string;
  model?: string;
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
}

export interface SystemRole {
  id: string;
  name: string;
  prompt: string;
  isDefault?: boolean;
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
  | 'dark'
  | 'forest'
  | 'sky'
  | 'midnight'
  | 'ocean'
  | 'sunset'
  | 'espresso'
  | 'nord'
  | 'sky-light'
  | 'light';

export interface AppSettings {
  endpoints: EndpointConfig[];
  activeEndpointId?: string;
  systemRoles: SystemRole[];
  defaultSystemRoleId?: string;
  theme: ThemeId;
  shortcuts?: ShortcutConfig;
  compression?: CompressionSettings;
}

export interface DatabaseSchema {
  conversations: Conversation[];
  settings: AppSettings;
}

export type UpdaterEvent =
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

declare global {
  interface Window {
    electronAPI?: {
      dbLoad: () => Promise<DatabaseSchema | null>;
      dbSave: (payload: string) => Promise<{ success: boolean; error?: string }>;
      request: (payload: {
        url: string;
        headers: Record<string, string>;
        body: string;
      }) => Promise<{ ok: boolean; status: number; text: string; error?: string }>;
      streamChat: (
        payload: {
          url: string;
          headers: Record<string, string>;
          body: string;
        },
        handlers: {
          onChunk: (text: string) => void;
          onDone: () => void;
          onError: (message: string) => void;
          onAbort?: () => void;
        }
      ) => void;
      setTitleBarTheme?: (payload: {
        color: string;
        symbolColor: string;
        backgroundColor: string;
      }) => void;
      updater?: {
        getVersion: () => Promise<string>;
        checkForUpdates: (silent?: boolean) => Promise<{ ok: boolean; error?: string }>;
        downloadUpdate: () => Promise<{ ok: boolean; error?: string; openedExternal?: boolean }>;
        installUpdate: () => Promise<void>;
        onEvent: (handler: (event: UpdaterEvent) => void) => () => void;
      };
      platform?: string;
    };
  }
}
