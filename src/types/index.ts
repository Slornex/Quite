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

export interface AppSettings {
  endpoints: EndpointConfig[];
  activeEndpointId?: string;
  systemRoles: SystemRole[];
  defaultSystemRoleId?: string;
  theme: 'dark' | 'light';
  shortcuts?: ShortcutConfig;
}

export interface DatabaseSchema {
  conversations: Conversation[];
  settings: AppSettings;
}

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
      platform?: string;
    };
  }
}
