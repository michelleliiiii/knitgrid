// App settings (plan §5.2 AppSettings) and storage status (BKP-05).

import { create } from 'zustand';
import type { AppSettings } from '../core/model/types';
import { detectLanguage } from '../i18n/detect';
import { getStorageStatus, requestPersistentStorage, type StorageStatus } from '../storage/persistence';
import { loadSettings, saveSettings } from '../storage/settings';
import { getDb } from './db';
import { nowIso } from './ids';

interface SettingsState {
  settings: AppSettings | null;
  storage: StorageStatus | null;
  load: () => Promise<AppSettings>;
  update: (patch: Partial<AppSettings>) => Promise<void>;
  /** Records that library data changed (for the backup reminder, BKP-04). Never throws. */
  markChanged: () => Promise<void>;
  refreshStorageStatus: () => Promise<void>;
}

const browserStorage = () => (typeof navigator === 'undefined' ? undefined : navigator.storage);

export const useSettings = create<SettingsState>()((set, get) => ({
  settings: null,
  storage: null,

  async load() {
    const languages = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]);
    const loaded = await loadSettings(getDb(), detectLanguage(languages));
    const { firstRun } = loaded;
    let { settings } = loaded;
    if (!settings.firstRunAt) {
      settings = { ...settings, firstRunAt: nowIso() };
      await saveSettings(getDb(), settings);
    }
    set({ settings });
    // BKP-05: ask for persistent storage on first run (again after the first chart, Phase 2).
    if (firstRun) await requestPersistentStorage(browserStorage());
    return settings;
  },

  async update(patch) {
    const current = get().settings;
    if (!current) throw new Error('Settings not loaded');
    const next = { ...current, ...patch };
    await saveSettings(getDb(), next);
    set({ settings: next });
  },

  async markChanged() {
    try {
      await get().update({ lastChangeAt: nowIso() });
    } catch (e) {
      console.error(e); // the data itself was saved; only the reminder bookkeeping failed
    }
  },

  async refreshStorageStatus() {
    set({ storage: await getStorageStatus(browserStorage()) });
  },
}));
