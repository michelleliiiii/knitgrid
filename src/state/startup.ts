// Loads settings and the library once at startup (StrictMode may mount twice).

import { cleanUpAssets } from './assets';
import { useLibrary } from './libraryStore';
import { useSettings } from './settingsStore';

let started: Promise<void> | null = null;

export function startApp(): Promise<void> {
  started ??= (async () => {
    await useSettings.getState().load();
    await useLibrary.getState().load();
    // Images left over when the app was closed with the editor open (REF-04).
    void cleanUpAssets();
  })();
  return started;
}
