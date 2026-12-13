import { app, BrowserWindow, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { fileURLToPath } from 'url';
import path from 'path';

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

export function isTrustedAppUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (DEV_URL) return url.origin === new URL(DEV_URL).origin;
    if (url.protocol !== 'file:') return false;

    const actualPath = path.resolve(fileURLToPath(url));
    const appPagePath = path.resolve(app.getAppPath(), 'dist', 'index.html');
    return process.platform === 'win32'
      ? actualPath.toLowerCase() === appPagePath.toLowerCase()
      : actualPath === appPagePath;
  } catch {
    return false;
  }
}

export function isTrustedIpcEvent(
  event: IpcMainEvent | IpcMainInvokeEvent
): boolean {
  try {
    const frame = event.senderFrame;
    const window = BrowserWindow.fromWebContents(event.sender);
    return Boolean(
      frame &&
        frame === event.sender.mainFrame &&
        window &&
        isTrustedAppUrl(frame.url)
    );
  } catch {
    return false;
  }
}
