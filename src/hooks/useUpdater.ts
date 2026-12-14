import { useState, useEffect, useCallback } from 'react';
import { AppUpdateState } from '../types';
import {
  compareVersions,
  fetchLatestRelease,
  findWindowsAsset,
  GITHUB_RELEASES_PAGE,
} from '../services/releases';

const LAST_SEEN_KEY = 'quite_last_seen_version';

/**
 * App version + auto-updater state machine. Subscribes to the Electron
 * updater IPC events, falls back to the GitHub Releases API in browser/dev
 * contexts, and tracks the "updated" welcome-back modal via localStorage.
 */
export function useUpdater() {
  const [updatedModal, setUpdatedModal] = useState<{ version: string; notes: string } | null>(null);
  const [appVersion, setAppVersion] = useState<string>(__APP_VERSION__);
  const [updateState, setUpdateState] = useState<AppUpdateState>({ status: 'idle' });
  const [updateModalOpen, setUpdateModalOpen] = useState<boolean>(false);

  const dismissUpdatedModal = useCallback(() => {
    try {
      if (updatedModal) localStorage.setItem(LAST_SEEN_KEY, updatedModal.version);
    } catch {
      // ignore storage errors
    }
    setUpdatedModal(null);
  }, [updatedModal]);

  // Sync app version & subscribe to Electron auto-updater events
  useEffect(() => {
    let active = true;
    const updater = window.electronAPI?.updater;

    const initVersion = async () => {
      // getVersion() resolves null for untrusted frames; never let that
      // poison appVersion (compareVersions would crash on null).
      const resolved = updater ? await updater.getVersion().catch(() => null) : null;
      const currentVersion = resolved || __APP_VERSION__;
      if (!active) return;
      setAppVersion(currentVersion);

      try {
        const last = localStorage.getItem(LAST_SEEN_KEY);
        if (!last) {
          localStorage.setItem(LAST_SEEN_KEY, currentVersion);
        } else if (last !== currentVersion) {
          setUpdatedModal({
            version: currentVersion,
            notes: 'Quite has been updated with new features, improvements, and bug fixes.',
          });
          void fetchLatestRelease().then((rel) => {
            const relVer = String(rel?.tag_name || '').replace(/^v/i, '').trim();
            if (rel?.body && relVer === currentVersion) {
              setUpdatedModal((prev) =>
                prev ? { ...prev, notes: String(rel.body) } : prev
              );
            }
          });
        }
      } catch {
        // ignore storage errors
      }
    };

    void initVersion();

    if (!updater) return () => { active = false; };

    const unsubscribe = updater.onEvent((event) => {
      if (event.type === 'checking') {
        setUpdateState((prev) => ({ ...prev, status: 'checking', error: undefined }));
      } else if (event.type === 'available') {
        setUpdateState({
          status: 'available',
          version: event.version,
          notes: event.notes,
          downloadUrl: event.downloadUrl,
          releaseUrl: event.releaseUrl,
          installerAvailable: event.installerAvailable,
        });
        setUpdateModalOpen(true);
      } else if (event.type === 'not-available') {
        setUpdateState({ status: 'latest', version: event.version });
      } else if (event.type === 'progress') {
        setUpdateState((prev) => ({
          ...prev,
          status: 'downloading',
          progress: {
            percent: event.percent,
            bytesPerSecond: event.bytesPerSecond,
            transferred: event.transferred,
            total: event.total,
          },
        }));
      } else if (event.type === 'downloaded') {
        setUpdateState((prev) => ({
          ...prev,
          status: 'downloaded',
          version: event.version,
          notes: event.notes || prev.notes,
        }));
        setUpdateModalOpen(true);
      } else if (event.type === 'error') {
        setUpdateState((prev) => ({
          ...prev,
          status: 'error',
          error: event.message,
        }));
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleCheckForUpdates = useCallback(async () => {
    if (updateState.status === 'checking' || updateState.status === 'downloading') return;
    setUpdateState((prev) => ({ ...prev, status: 'checking', error: undefined }));

    if (window.electronAPI?.updater) {
      const res = await window.electronAPI.updater.checkForUpdates(false);
      // An overlapping check returns { ok:false } without emitting an event;
      // without this the optimistic 'checking' status could stick forever
      // (e.g. when the in-flight check was the silent startup one).
      if (res && !res.ok) {
        setUpdateState((prev) => ({
          ...prev,
          status: 'error',
          error: res.error || 'An update check is already in progress.',
        }));
      }
      return;
    }

    // Browser preview fallback
    try {
      const release = await fetchLatestRelease();
      if (!release) throw new Error('Failed to check updates');
      const latestTag = String(release?.tag_name || '').replace(/^v/i, '').trim();
      if (!latestTag || compareVersions(latestTag, appVersion) <= 0) {
        setUpdateState({ status: 'latest', version: appVersion });
        return;
      }
      const exeAsset = findWindowsAsset(release);
      setUpdateState({
        status: 'available',
        version: latestTag,
        notes: String(release?.body || 'No release notes provided.'),
        downloadUrl:
          exeAsset?.browser_download_url ||
          release?.html_url ||
          GITHUB_RELEASES_PAGE,
        installerAvailable: Boolean(exeAsset?.browser_download_url),
      });
      setUpdateModalOpen(true);
    } catch (err: any) {
      setUpdateState({ status: 'error', error: err?.message || 'Failed to check updates.' });
    }
  }, [updateState.status, appVersion]);

  const handleDownloadUpdate = useCallback(async () => {
    if (window.electronAPI?.updater) {
      setUpdateState((prev) => ({
        ...prev,
        status: 'downloading',
        progress: { percent: 0, bytesPerSecond: 0, transferred: 0, total: 0 },
        error: undefined,
      }));
      const res = await window.electronAPI.updater.downloadUpdate();
      if (res?.openedExternal) {
        setUpdateModalOpen(false);
        setUpdateState((prev) => ({ ...prev, status: 'available' }));
      }
      return;
    }
    if (updateState.downloadUrl) {
      window.open(updateState.downloadUrl, '_blank', 'noreferrer');
    }
  }, [updateState.downloadUrl]);

  const handleInstallUpdate = useCallback(() => {
    void window.electronAPI?.updater?.installUpdate();
  }, []);

  return {
    appVersion,
    updateState,
    updateModalOpen,
    setUpdateModalOpen,
    updatedModal,
    dismissUpdatedModal,
    handleCheckForUpdates,
    handleDownloadUpdate,
    handleInstallUpdate,
  };
}
