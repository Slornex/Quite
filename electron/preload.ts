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

export interface ElectronAPI {
  dbLoad: () => Promise<any>;
  dbSave: (payload: string) => Promise<{ success: boolean; error?: string }>;
  request: (
    payload: AiRequestPayload
  ) => Promise<{ ok: boolean; status: number; text: string; error?: string }>;
  streamChat: (payload: AiRequestPayload, handlers: AiStreamHandlers) => void;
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
  platform: process.platform,
};

contextBridge.exposeInMainWorld('electronAPI', api);
