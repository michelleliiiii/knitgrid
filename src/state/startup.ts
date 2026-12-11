// Loads settings and the library once at startup (StrictMode may mount twice).

import { purgeExpiredTrash } from '../storage/trash';
import { cleanUpAssets } from './assets';
import { startBackupFolder } from './backupFolder';
import { getDb } from './db';
import { nowIso } from './ids';
import { useLibrary } from './libraryStore';
import { useSettings } from './settingsStore';

let started: Promise<void> | null = null;

export function startApp(): Promise<void> {
  started ??= (async () => {
    await useSettings.getState().load();
    await useLibrary.getState().load();
    // The Recently deleted bin keeps items 7 days (owner 2026-12-06); then images
    // no chart uses any more, e.g. left over when the app closed in the editor (REF-04).
    void purgeExpiredTrash(getDb(), nowIso()).catch(() => 0).then(() => cleanUpAssets());
    // Backup folder on a computer (owner 2026-12-11): automatic backups.
    void startBackupFolder().catch((e: unknown) => console.error(e));
  })();
  return started;
}
