import { app, BrowserWindow, ipcMain, shell } from 'electron';
import electronUpdater from 'electron-updater';
import path from 'path';
import fs from 'fs';
import { Readable, Transform } from 'stream';
import { spawn } from 'child_process';
import { pipeline } from 'stream/promises';
import { createHash } from 'crypto';
import { backupUserDataForUpdate } from './userDataRecovery';
import { isTrustedIpcEvent } from './security';
import {
  compareVersions,
  fetchLatestRelease,
  findWindowsAsset,
  GITHUB_RELEASES_PAGE,
  matchesSha256,
  parseGitHubSha256,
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
  downloadSha256?: string;
}

let updaterState: UpdaterSessionState = {
  mode: null,
  version: app.getVersion(),
  notes: '',
};
const IDLE_UPDATER_STATE: UpdaterSessionState = {
  mode: null,
  version: app.getVersion(),
  notes: '',
};
let isCheckingSilently = false;
let suppressAutoUpdaterError = false;
let checkInFlight = false;
let downloadInFlight = false;
let installInFlight = false;
let silentCheckScheduled = false;
// Set once the verified fallback installer has been launched so quit-time
// and manual install paths can't spawn it twice.
let fallbackInstallLaunched = false;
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
  // Clear any previously seen update so updater:download can't act on a
  // release that is no longer offered.
  updaterState = { ...IDLE_UPDATER_STATE };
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
  const notes = info.releaseNotes
    ? normalizeReleaseNotes(info.releaseNotes)
    : updaterState.notes || 'No release notes provided.';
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

/**
 * When a re-check finds the same fallback version still available, keep the
 * already-downloaded (hash-verified) installer instead of forgetting it —
 * dropping the path would break Install-on-Quit and force a ~100 MB refetch.
 * The digest must match too: a same-version re-release could ship a different
 * binary, and the cached file was verified against the old digest.
 */
function carryOverVerifiedDownload(next: UpdaterSessionState): UpdaterSessionState {
  const prev = updaterState;
  if (
    prev.mode === 'fallback' &&
    next.mode === 'fallback' &&
    prev.version === next.version &&
    prev.downloadedFilePath &&
    prev.downloadSha256 &&
    prev.downloadSha256 === next.downloadSha256 &&
    fs.existsSync(prev.downloadedFilePath)
  ) {
    return { ...next, downloadedFilePath: prev.downloadedFilePath };
  }
  return next;
}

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
    updaterState = { ...IDLE_UPDATER_STATE };
    if (!silent) {
      sendUpdaterEvent({ type: 'not-available', version: current });
    }
    return { available: false, version: current };
  }

  const exeAsset = findWindowsAsset(release);
  const notes = String(release?.body || 'No release notes provided.');
  const releaseUrl = release?.html_url || GITHUB_RELEASES_PAGE;
  const expectedSha256 = parseGitHubSha256(exeAsset?.digest) || undefined;
  const installerAvailable = Boolean(exeAsset?.browser_download_url && expectedSha256);
  // Only expose a direct download URL when an installer asset exists; without
  // one the UI routes the user to the release page instead.
  const downloadUrl = installerAvailable ? exeAsset?.browser_download_url : undefined;

  updaterState = carryOverVerifiedDownload({
    mode: 'fallback',
    version: cleanLatest,
    notes,
    downloadUrl,
    releaseUrl,
    installerAvailable,
    downloadSha256: expectedSha256,
  });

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
  if (checkInFlight) {
    return silent
      ? { ok: true }
      : { ok: false, error: 'An update check is already in progress.' };
  }
  checkInFlight = true;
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
    checkInFlight = false;
  }
}

ipcMain.handle('updater:get-version', (event) =>
  isTrustedIpcEvent(event) ? app.getVersion() : null
);

ipcMain.handle('updater:check', async (event, silent = false) => {
  if (!isTrustedIpcEvent(event)) return { ok: false, error: 'Untrusted app frame.' };
  return runUpdateCheck(Boolean(silent));
});

ipcMain.handle('updater:download', async (event) => {
  if (!isTrustedIpcEvent(event)) return { ok: false, error: 'Untrusted app frame.' };
  // Two overlapping calls (UpdateModal + SettingsModal) would pipeline two
  // streams into the same temp file and corrupt the installer.
  if (downloadInFlight) {
    return { ok: false, error: 'An update download is already in progress.' };
  }
  downloadInFlight = true;
  try {
    if (updaterState.mode === 'auto') {
      await autoUpdater.downloadUpdate();
      return { ok: true };
    }

    if (updaterState.mode === 'fallback') {
      // Already fetched and hash-verified: don't download it again.
      if (
        updaterState.downloadedFilePath &&
        fs.existsSync(updaterState.downloadedFilePath)
      ) {
        sendUpdaterEvent({
          type: 'downloaded',
          version: updaterState.version,
          notes: updaterState.notes,
          mode: 'fallback',
        });
        return { ok: true };
      }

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

      if (!updaterState.downloadSha256) {
        throw new Error('GitHub did not provide a valid SHA-256 digest. Open the release page to download manually.');
      }

      const installerUrl = new URL(updaterState.downloadUrl);
      if (
        installerUrl.protocol !== 'https:' ||
        installerUrl.hostname !== 'github.com' ||
        !installerUrl.pathname.startsWith('/slornex/Quite/releases/download/')
      ) {
        throw new Error('The update installer URL is not an official Quite GitHub release asset.');
      }

      const res = await fetch(updaterState.downloadUrl, {
        // Generous ceiling so a stalled connection can't hang the download
        // forever; ~100 MB installers need well under this on slow links.
        signal: AbortSignal.timeout(10 * 60 * 1000),
      });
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
      const installerHash = createHash('sha256');
      const counter = new Transform({
        transform(chunk, _encoding, callback) {
          transferred += (chunk as Buffer).length;
          installerHash.update(chunk);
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

      const downloadedSha256 = installerHash.digest('hex');
      if (!matchesSha256(downloadedSha256, updaterState.downloadSha256)) {
        fs.rmSync(destPath, { force: true });
        throw new Error('The downloaded installer failed its SHA-256 integrity check. It was deleted.');
      }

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
  } finally {
    downloadInFlight = false;
  }
});

/**
 * Launches the verified fallback installer (silent NSIS) exactly once.
 * Used by the manual install path and by the quit-time hook so a downloaded
 * fallback update installs on app quit like autoUpdater's own downloads do.
 */
function launchFallbackInstaller(): Promise<boolean> {
  if (fallbackInstallLaunched) return Promise.resolve(false);
  const installerPath = updaterState.downloadedFilePath;
  if (updaterState.mode !== 'fallback' || !installerPath || !fs.existsSync(installerPath)) {
    return Promise.resolve(false);
  }

  fallbackInstallLaunched = true;
  return new Promise((resolve) => {
    let didSpawn = false;
    try {
      // Run the NSIS installer silently: /S skips the wizard, customInit in
      // installer.nsh restores $INSTDIR from the registry (current install
      // path), and the clean-install page never runs so user data survives.
      const child = spawn(installerPath, ['/S'], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });

      child.once('spawn', () => {
        didSpawn = true;
        child.unref();
        resolve(true);
      });

      child.once('error', (err) => {
        console.error('Could not launch the downloaded update installer:', err);
        if (!didSpawn) {
          // Allow another attempt if Windows rejected the process launch.
          fallbackInstallLaunched = false;
          resolve(false);
        }
      });
    } catch (err) {
      console.error('Could not launch the downloaded update installer:', err);
      fallbackInstallLaunched = false;
      resolve(false);
    }
  });
}

/**
 * Quit-time hook: if a verified fallback installer is waiting, launch it and
 * let the caller wait for the OS spawn confirmation before exiting.
 * Returns null when there is no fallback installer waiting to be launched.
 */
export function installFallbackUpdateOnQuit(): Promise<boolean> | null {
  if (
    !app.isPackaged ||
    updaterState.mode !== 'fallback' ||
    !updaterState.downloadedFilePath ||
    fallbackInstallLaunched
  ) {
    return null;
  }
  return launchFallbackInstaller();
}

ipcMain.handle('updater:install', async (event) => {
  if (!isTrustedIpcEvent(event)) return { ok: false, error: 'Untrusted app frame.' };
  // A double-click would otherwise run the backup twice and make the second
  // fallback launch report "installer no longer available".
  if (installInFlight) return { ok: true };
  installInFlight = true;
  try {
    return await installUpdateInternal();
  } finally {
    installInFlight = false;
  }
});

async function installUpdateInternal(): Promise<{ ok: boolean; error?: string }> {
  const backup = backupUserDataForUpdate();
  if (!backup.success) {
    const message = `Update paused because Quite could not protect your saved data: ${backup.error || 'backup failed.'}`;
    sendUpdaterEvent({ type: 'error', message });
    return { ok: false, error: message };
  }

  if (updaterState.mode === 'auto') {
    try {
      autoUpdater.quitAndInstall(false, true);
      return { ok: true };
    } catch (err: any) {
      const message = err?.message || 'No downloaded update is ready to install.';
      sendUpdaterEvent({ type: 'error', message });
      return { ok: false, error: message };
    }
  }
  if (updaterState.mode === 'fallback') {
    if (await launchFallbackInstaller()) {
      app.quit();
      return { ok: true };
    }
    const message = 'Windows could not start the downloaded installer. Please try the update again.';
    sendUpdaterEvent({ type: 'error', message });
    return { ok: false, error: message };
  }

  const message = 'No update is ready to install.';
  sendUpdaterEvent({ type: 'error', message });
  return { ok: false, error: message };
}

/**
 * Wires the updater IPC + listeners and schedules the silent startup check.
 * Must be called once the app is ready.
 */
export function initUpdater(windowGetter: () => BrowserWindow | null) {
  getMainWindow = windowGetter;

  // The silent startup check is scheduled once per process; createWindow()
  // can run again on macOS 'activate' and must not stack duplicate checks.
  if (app.isPackaged && !silentCheckScheduled) {
    silentCheckScheduled = true;
    setTimeout(() => {
      void runUpdateCheck(true);
    }, 3500);
  }
}
