// The single settings record (plan §5.2 AppSettings, SET-01..05).

import { defaultSettings } from '../core/model/factories';
import { migrateEntity } from '../core/model/migrations';
import type { AppLanguage, AppSettings } from '../core/model/types';
import { validateSettings } from '../core/model/validate';
import { SETTINGS_ID, type KnitGridDb } from './db';

export interface LoadedSettings {
  settings: AppSettings;
  /** True when no settings existed yet: the app is running for the first time. */
  firstRun: boolean;
}

/**
 * Loads settings, creating defaults on first run. Older records are migrated;
 * a damaged record keeps every field that is still valid and resets the rest.
 */
export async function loadSettings(db: KnitGridDb, language: AppLanguage): Promise<LoadedSettings> {
  const defaults = defaultSettings(language);
  const stored = await db.settings.get(SETTINGS_ID);
  if (!stored) {
    await db.settings.put({ ...defaults, id: SETTINGS_ID });
    return { settings: defaults, firstRun: true };
  }
  const { id: _id, ...raw } = stored;
  const migrated = migrateEntity('settings', raw, raw.schemaVersion);
  let settings: AppSettings = defaults;
  if (migrated.ok) {
    const candidate = { ...defaults, ...migrated.data } as AppSettings;
    if (validateSettings(candidate).length === 0) {
      settings = candidate;
    } else {
      // Keep each field that is valid on its own.
      const repaired: Record<string, unknown> = { ...defaults };
      for (const [k, v] of Object.entries(candidate)) {
        const trial = { ...repaired, [k]: v };
        if (!validateSettings(trial).some((i) => i.path === k)) repaired[k] = v;
      }
      settings = repaired as unknown as AppSettings;
    }
  }
  return { settings, firstRun: false };
}

export async function saveSettings(db: KnitGridDb, settings: AppSettings): Promise<void> {
  const issues = validateSettings(settings);
  if (issues.length) throw new Error(`Invalid settings: ${issues.map((i) => `${i.path} ${i.code}`).join(', ')}`);
  await db.settings.put({ ...settings, id: SETTINGS_ID });
}
