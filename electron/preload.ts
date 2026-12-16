import { contextBridge, ipcRenderer } from 'electron';
import type {
  AiRequestPayload,
  AiStreamHandlers,
  ElectronAPI,
  UpdaterEvent,
} from '../src/types';

let streamCounter = 0;

const api: ElectronAPI = {
  dbLoad: () => ipcRenderer.invoke('db-load'),
  dbSave: (payload: string) => ipcRenderer.invoke('db-save', payload),
  settingsLoad: () => ipcRenderer.invoke('settings-load'),
  settingsSave: (payload: string) => ipcRenderer.invoke('settings-save', payload),
  request: (payload: AiRequestPayload) => ipcRenderer.invoke('ai:request', payload),
  streamChat: (payload: AiRequestPayload, handlers: AiStreamHandlers) => {
    const id = `ai-${Date.now()}-${streamCounter++}`;
    let settled = false;

    const cleanup = () => {
      ipcRenderer.removeListener('ai:chunk', onChunk);
      ipcRenderer.removeListener('ai:done', onDone);
      ipcRenderer.removeListener('ai:error', onError);
      ipcRenderer.removeListener('ai:aborted', onAborted);
    };

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };

    const onChunk = (_event: Electron.IpcRendererEvent, data: { id: string; text: string }) => {
      if (data.id === id) handlers.onChunk(data.text);
    };
    const onDone = (_event: Electron.IpcRendererEvent, data: { id: string }) => {
      if (data.id !== id) return;
      finish(() => handlers.onDone());
    };
    const onError = (_event: Electron.IpcRendererEvent, data: { id: string; message: string }) => {
      if (data.id !== id) return;
      finish(() => handlers.onError(data.message));
    };
    const onAborted = (_event: Electron.IpcRendererEvent, data: { id: string }) => {
      if (data.id !== id) return;
      finish(() => handlers.onAbort?.());
    };

    ipcRenderer.on('ai:chunk', onChunk);
    ipcRenderer.on('ai:done', onDone);
    ipcRenderer.on('ai:error', onError);
    ipcRenderer.on('ai:aborted', onAborted);

    ipcRenderer.send('ai:start', { id, ...payload });

    return () => {
      if (settled) return;
      settled = true;
      cleanup();
      ipcRenderer.send('ai:abort', id);
    };
  },
  openExternal: (url: string) => ipcRenderer.invoke('app:open-external', url),
  clipboardWrite: (text: string) => ipcRenderer.invoke('app:clipboard-write', text),
  saveFile: (opts) => ipcRenderer.invoke('app:save-file', opts),
  setTitleBarTheme: (payload) => ipcRenderer.send('app:set-theme', payload),
  toggleCompactMode: () => ipcRenderer.invoke('window:toggle-compact'),
  toggleAlwaysOnTop: () => ipcRenderer.invoke('window:toggle-always-on-top'),
  setTitleBarOverlay: (visible: boolean) => ipcRenderer.invoke('window:set-title-bar-overlay', visible),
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
