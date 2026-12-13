import { app } from 'electron';
import fs from 'fs';
import path from 'path';

const PERSISTED_FILES = ['quite_db.json', 'settings.json', 'window-state.json'];
const RECOVERY_SUFFIX = '.update-recovery';

function getRecoveryPaths() {
  const userDataPath = app.getPath('userData');
  return {
    userDataPath,
    recoveryPath: `${userDataPath}${RECOVERY_SUFFIX}`,
    stagingPath: `${userDataPath}${RECOVERY_SUFFIX}.tmp`,
  };
}

function isValidPersistedFile(filePath: string, fileName: string): boolean {
  try {
    const value: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    if (fileName === 'quite_db.json') {
      return Array.isArray((value as { conversations?: unknown }).conversations);
    }
    return true;
  } catch {
    return false;
  }
}

/** Keep a small copy of Quite's durable files outside userData before an update. */
export function backupUserDataForUpdate(): { success: boolean; error?: string } {
  const { userDataPath, recoveryPath, stagingPath } = getRecoveryPaths();
  try {
    if (!fs.existsSync(userDataPath)) {
      fs.rmSync(recoveryPath, { recursive: true, force: true });
      return { success: true };
    }

    fs.rmSync(stagingPath, { recursive: true, force: true });
    fs.mkdirSync(stagingPath, { recursive: true });
    let copied = false;
    for (const fileName of PERSISTED_FILES) {
      const source = path.join(userDataPath, fileName);
      if (!fs.existsSync(source)) continue;
      fs.copyFileSync(source, path.join(stagingPath, fileName));
      copied = true;
    }

    fs.rmSync(recoveryPath, { recursive: true, force: true });
    if (copied) fs.renameSync(stagingPath, recoveryPath);
    else fs.rmSync(stagingPath, { recursive: true, force: true });
    return { success: true };
  } catch (error: any) {
    try {
      fs.rmSync(stagingPath, { recursive: true, force: true });
    } catch {
      // Preserve the original backup error.
    }
    console.error('Could not back up Quite user data before update:', error);
    return { success: false, error: error?.message || 'Unable to back up app data.' };
  }
}

/** Restore files removed by a legacy NSIS uninstaller before the app loads them. */
export function recoverUserDataAfterUpdate(): { success: boolean; recovered: boolean; error?: string } {
  const { userDataPath, recoveryPath } = getRecoveryPaths();
  if (!fs.existsSync(recoveryPath)) return { success: true, recovered: false };

  try {
    const filesToRestore = PERSISTED_FILES.filter((fileName) => {
      const backupFile = path.join(recoveryPath, fileName);
      if (!fs.existsSync(backupFile)) return false;
      return !isValidPersistedFile(path.join(userDataPath, fileName), fileName);
    });

    for (const fileName of filesToRestore) {
      fs.mkdirSync(userDataPath, { recursive: true });
      fs.copyFileSync(
        path.join(recoveryPath, fileName),
        path.join(userDataPath, fileName)
      );
    }

    // If the data is already intact, the recovery copy is stale and can be
    // discarded. Otherwise it is removed only after every restore succeeded.
    fs.rmSync(recoveryPath, { recursive: true, force: true });
    return { success: true, recovered: filesToRestore.length > 0 };
  } catch (error: any) {
    console.error('Could not restore Quite user data after update:', error);
    return { success: false, recovered: false, error: error?.message || 'Unable to restore app data.' };
  }
}
