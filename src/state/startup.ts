// Loads settings and the library once at startup (StrictMode may mount twice).

import { purgeExpiredTrash } from '../storage/trash';
import { cleanUpAssets } from './assets';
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
  })();
  return started;
}
