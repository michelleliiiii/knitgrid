// Loads settings and the library once at startup (StrictMode may mount twice).

import { useLibrary } from './libraryStore';
import { useSettings } from './settingsStore';

let started: Promise<void> | null = null;

export function startApp(): Promise<void> {
  started ??= (async () => {
    await useSettings.getState().load();
    await useLibrary.getState().load();
  })();
  return started;
}
