import { app, BrowserWindow, ipcMain, shell } from 'electron';
import electronUpdater from 'electron-updater';
import path from 'path';
import fs from 'fs';
import { Readable, Transform } from 'stream';
import { spawn } from 'child_process';
import { pipeline } from 'stream/promises';
import {
  compareVersions,
  fetchLatestRelease,
  findWindowsAsset,
  GITHUB_RELEASES_PAGE,
} from '../src/services/releases';

const { autoUpdater } = electronUpdater;

type UpdaterEventPayload =
  | { type: 'checking' }
  | {
      type: 'available';
      version: string;
      notes: string;
      releaseUrl?: string;
      downloadUrl?: string;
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

interface UpdaterSessionState {
  mode: 'auto' | 'fallback' | null;
  version: string;
  notes: string;
  downloadUrl?: string;
  releaseUrl?: string;
  installerAvailable?: boolean;
  downloadedFilePath?: string;
}

let updaterState: UpdaterSessionState = {
  mode: null,
  version: app.getVersion(),
  notes: '',
};
let isCheckingSilently = false;
let suppressAutoUpdaterError = false;
let getMainWindow: () => BrowserWindow | null = () => null;

function sendUpdaterEvent(payload: UpdaterEventPayload) {
  const win = getMainWindow();
  if (!win || win.isDestroyed()) return;
  win.webContents.send('updater:event', payload);
}

function normalizeReleaseNotes(
  releaseNotes: string | Array<{ version?: string; note?: string | null }> | null | undefined
): string {
  if (!releaseNotes) return 'No release notes provided.';
  if (typeof releaseNotes === 'string') return releaseNotes;
  if (Array.isArray(releaseNotes)) {
    const joined = releaseNotes
      .map((entry) => entry?.note || '')
      .filter(Boolean)
      .join('\n\n');
    return joined || 'No release notes provided.';
  }
  return 'No release notes provided.';
}

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;

autoUpdater.on('checking-for-update', () => {
  if (!isCheckingSilently) {
    sendUpdaterEvent({ type: 'checking' });
  }
});

autoUpdater.on('update-available', (info) => {
  const notes = normalizeReleaseNotes(info.releaseNotes);
  updaterState = {
    mode: 'auto',
    version: info.version,
    notes,
    installerAvailable: true,
  };
  sendUpdaterEvent({
    type: 'available',
    version: info.version,
    notes,
    mode: 'auto',
    installerAvailable: true,
  });
});

autoUpdater.on('update-not-available', (info) => {
  if (!isCheckingSilently) {
    sendUpdaterEvent({
      type: 'not-available',
      version: info?.version || app.getVersion(),
    });
  }
});

autoUpdater.on('download-progress', (progress) => {
  sendUpdaterEvent({
    type: 'progress',
    percent: progress.percent,
    bytesPerSecond: progress.bytesPerSecond,
    transferred: progress.transferred,
    total: progress.total,
  });
});

autoUpdater.on('update-downloaded', (info) => {
  const notes = normalizeReleaseNotes(info.releaseNotes) || updaterState.notes;
  updaterState = {
    ...updaterState,
    mode: 'auto',
    version: info.version,
    notes,
  };
  sendUpdaterEvent({
    type: 'downloaded',
    version: info.version,
    notes,
    mode: 'auto',
  });
});

autoUpdater.on('error', (err) => {
  if (suppressAutoUpdaterError || isCheckingSilently) return;
  sendUpdaterEvent({
    type: 'error',
    message: err?.message || 'Update check failed.',
  });
});

async function checkGithubFallback(silent: boolean) {
  if (!silent) sendUpdaterEvent({ type: 'checking' });
  const release = await fetchLatestRelease();
  if (!release) {
    throw new Error('Could not reach GitHub Releases');
  }

  const latestTag = String(release?.tag_name || '').trim();
  const cleanLatest = latestTag.replace(/^v/i, '');
  const current = app.getVersion();

  if (!cleanLatest || compareVersions(cleanLatest, current) <= 0) {
    if (!silent) {
      sendUpdaterEvent({ type: 'not-available', version: current });
    }
    return { available: false, version: current };
  }

  const exeAsset = findWindowsAsset(release);
  const notes = String(release?.body || 'No release notes provided.');
  const releaseUrl = release?.html_url || GITHUB_RELEASES_PAGE;
  const installerAvailable = Boolean(exeAsset?.browser_download_url);
  // Only expose a direct download URL when an installer asset exists; without
  // one the UI routes the user to the release page instead.
  const downloadUrl = exeAsset?.browser_download_url;

  updaterState = {
    mode: 'fallback',
    version: cleanLatest,
    notes,
    downloadUrl,
    releaseUrl,
    installerAvailable,
  };

  sendUpdaterEvent({
    type: 'available',
    version: cleanLatest,
    notes,
    releaseUrl,
    downloadUrl,
    installerAvailable,
    mode: 'fallback',
  });
  return { available: true, version: cleanLatest };
}

async function runUpdateCheck(silent: boolean) {
  isCheckingSilently = silent;
  try {
    if (app.isPackaged) {
      suppressAutoUpdaterError = true;
      // checkForUpdates() reports failure via the 'error' event (which is
      // suppressed above) rather than by rejecting, so watch for it and fall
      // back to the GitHub Releases API in that case too.
      let updaterErrored = false;
      const onUpdaterError = () => {
        updaterErrored = true;
      };
      autoUpdater.once('error', onUpdaterError);
      try {
        await autoUpdater.checkForUpdates();
        if (updaterErrored) {
          await checkGithubFallback(silent);
        }
        return { ok: true };
      } catch {
        // Fallback to GitHub Releases API if latest.yml is missing or unreachable
        await checkGithubFallback(silent);
        return { ok: true };
      } finally {
        autoUpdater.removeListener('error', onUpdaterError);
        suppressAutoUpdaterError = false;
      }
    } else {
      await checkGithubFallback(silent);
      return { ok: true };
    }
  } catch (err: any) {
    const message = err?.message || 'Failed to check for updates.';
    if (!silent) {
      sendUpdaterEvent({ type: 'error', message });
    }
    return { ok: false, error: message };
  } finally {
    isCheckingSilently = false;
  }
}

ipcMain.handle('updater:get-version', () => app.getVersion());

ipcMain.handle('updater:check', async (_event, silent = false) => {
  return runUpdateCheck(Boolean(silent));
});

ipcMain.handle('updater:download', async () => {
  try {
    if (updaterState.mode === 'auto') {
      await autoUpdater.downloadUpdate();
      return { ok: true };
    }

    if (updaterState.mode === 'fallback') {
      // No installer asset on the release: send the user to the release page.
      const manualUrl = updaterState.releaseUrl || updaterState.downloadUrl;
      if (!updaterState.installerAvailable || !updaterState.downloadUrl) {
        if (manualUrl) {
          await shell.openExternal(manualUrl);
          return { ok: true, openedExternal: true };
        }
        return { ok: false, error: 'No release page available for this update.' };
      }
      if (!updaterState.downloadUrl.toLowerCase().endsWith('.exe')) {
        await shell.openExternal(manualUrl || updaterState.downloadUrl);
        return { ok: true, openedExternal: true };
      }

      const res = await fetch(updaterState.downloadUrl);
      if (!res.ok || !res.body) {
        throw new Error(`Failed to download update (${res.status})`);
      }

      const total = Number(res.headers.get('content-length') || 0);
      const fileName =
        path.basename(new URL(updaterState.downloadUrl).pathname) ||
        `Quite.Setup.${updaterState.version}.exe`;
      const destPath = path.join(app.getPath('temp'), fileName);

      // pipeline() handles backpressure and surfaces stream errors; the
      // Transform counts bytes for progress events on the way through.
      let transferred = 0;
      let lastTick = Date.now();
      let lastBytes = 0;
      const counter = new Transform({
        transform(chunk, _encoding, callback) {
          transferred += (chunk as Buffer).length;
          const now = Date.now();
          if (now - lastTick >= 150 || (total > 0 && transferred >= total)) {
            const dt = Math.max((now - lastTick) / 1000, 0.05);
            sendUpdaterEvent({
              type: 'progress',
              percent: total > 0 ? Math.min(100, (transferred / total) * 100) : 0,
              bytesPerSecond: Math.round((transferred - lastBytes) / dt),
              transferred,
              total,
            });
            lastTick = now;
            lastBytes = transferred;
          }
          callback(null, chunk);
        },
      });

      await pipeline(
        Readable.fromWeb(res.body as unknown as import('stream/web').ReadableStream),
        counter,
        fs.createWriteStream(destPath)
      );

      updaterState.downloadedFilePath = destPath;
      sendUpdaterEvent({
        type: 'downloaded',
        version: updaterState.version,
        notes: updaterState.notes,
        mode: 'fallback',
      });
      return { ok: true };
    }

    return { ok: false, error: 'No pending update to download.' };
  } catch (err: any) {
    const message = err?.message || 'Failed to download update.';
    sendUpdaterEvent({ type: 'error', message });
    return { ok: false, error: message };
  }
});

ipcMain.handle('updater:install', async () => {
  if (updaterState.mode === 'auto') {
    autoUpdater.quitAndInstall(false, true);
    return;
  }
  if (updaterState.mode === 'fallback' && updaterState.downloadedFilePath) {
    // Run the NSIS installer silently: /S skips the wizard, customInit in
    // installer.nsh restores $INSTDIR from the registry (current install
    // path), and the clean-install page never runs so user data survives.
    spawn(updaterState.downloadedFilePath, ['/S'], {
      detached: true,
      stdio: 'ignore',
    }).unref();
    app.quit();
  }
});

/**
 * Wires the updater IPC + listeners and schedules the silent startup check.
 * Must be called once the app is ready.
 */
export function initUpdater(windowGetter: () => BrowserWindow | null) {
  getMainWindow = windowGetter;

  if (app.isPackaged) {
    setTimeout(() => {
      void runUpdateCheck(true);
    }, 3500);
  }
}
