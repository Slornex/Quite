import { contextBridge, ipcRenderer } from 'electron';

export interface AiRequestPayload {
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
  dbLoad: () => Promise<any>;
  dbSave: (payload: string) => Promise<{ success: boolean; error?: string }>;
  request: (
    payload: AiRequestPayload
  ) => Promise<{ ok: boolean; status: number; text: string; error?: string }>;
  streamChat: (payload: AiRequestPayload, handlers: AiStreamHandlers) => void;
  setTitleBarTheme: (payload: {
    color: string;
    symbolColor: string;
    backgroundColor: string;
  }) => void;
  updater: {
    getVersion: () => Promise<string>;
    checkForUpdates: (silent?: boolean) => Promise<{ ok: boolean; error?: string }>;
    downloadUpdate: () => Promise<{ ok: boolean; error?: string; openedExternal?: boolean }>;
    installUpdate: () => Promise<void>;
    onEvent: (handler: (event: UpdaterEvent) => void) => () => void;
  };
  platform: string;
}

let streamCounter = 0;

const api: ElectronAPI = {
  dbLoad: () => ipcRenderer.invoke('db-load'),
  dbSave: (payload: string) => ipcRenderer.invoke('db-save', payload),
  request: (payload: AiRequestPayload) => ipcRenderer.invoke('ai:request', payload),
  streamChat: (payload: AiRequestPayload, handlers: AiStreamHandlers) => {
    const id = `ai-${Date.now()}-${streamCounter++}`;

    const cleanup = () => {
      ipcRenderer.removeListener('ai:chunk', onChunk);
      ipcRenderer.removeListener('ai:done', onDone);
      ipcRenderer.removeListener('ai:error', onError);
      ipcRenderer.removeListener('ai:aborted', onAborted);
    };

    const onChunk = (_event: Electron.IpcRendererEvent, data: { id: string; text: string }) => {
      if (data.id === id) handlers.onChunk(data.text);
    };
    const onDone = (_event: Electron.IpcRendererEvent, data: { id: string }) => {
      if (data.id !== id) return;
      cleanup();
      handlers.onDone();
    };
    const onError = (_event: Electron.IpcRendererEvent, data: { id: string; message: string }) => {
      if (data.id !== id) return;
      cleanup();
      handlers.onError(data.message);
    };
    const onAborted = (_event: Electron.IpcRendererEvent, data: { id: string }) => {
      if (data.id !== id) return;
      cleanup();
      handlers.onAbort?.();
    };

    ipcRenderer.on('ai:chunk', onChunk);
    ipcRenderer.on('ai:done', onDone);
    ipcRenderer.on('ai:error', onError);
    ipcRenderer.on('ai:aborted', onAborted);

    ipcRenderer.send('ai:start', { id, ...payload });
  },
  setTitleBarTheme: (payload) => ipcRenderer.send('app:set-theme', payload),
  updater: {
    getVersion: () => ipcRenderer.invoke('updater:get-version'),
    checkForUpdates: (silent = false) => ipcRenderer.invoke('updater:check', silent),
    downloadUpdate: () => ipcRenderer.invoke('updater:download'),
    installUpdate: () => ipcRenderer.invoke('updater:install'),
    onEvent: (handler) => {
      const listener = (_event: Electron.IpcRendererEvent, data: UpdaterEvent) => {
        handler(data);
      };
      ipcRenderer.on('updater:event', listener);
      return () => {
        ipcRenderer.removeListener('updater:event', listener);
      };
    },
  },
  platform: process.platform,
};

contextBridge.exposeInMainWorld('electronAPI', api);
