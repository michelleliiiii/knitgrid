import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../../src/core/model/factories';
import { SETTINGS_ID } from '../../src/storage/db';
import { deleteAllData } from '../../src/storage/maintenance';
import { getStorageStatus, requestPersistentStorage } from '../../src/storage/persistence';
import { putEntity } from '../../src/storage/repositories';
import { loadSettings, saveSettings } from '../../src/storage/settings';
import { at, exampleChart } from '../fixtures/example';
import { freshDb } from './helpers';

describe('settings', () => {
  it('creates defaults on first run, then loads what was saved', async () => {
    const db = freshDb();
    const first = await loadSettings(db, 'zh-CN');
    expect(first).toEqual({ settings: defaultSettings('zh-CN'), firstRun: true });
    await saveSettings(db, { ...first.settings, lengthUnit: 'in', autoAdvance: true });
    const again = await loadSettings(db, 'en');
    expect(again.firstRun).toBe(false);
    expect(again.settings).toMatchObject({ language: 'zh-CN', lengthUnit: 'in', autoAdvance: true });
  });

  it('adds fields missing from an older record and repairs damaged ones', async () => {
    const db = freshDb();
    const { autoAdvance: _a, ...old } = defaultSettings('en');
    await db.settings.put({ ...old, id: SETTINGS_ID, lengthUnit: 'furlong' } as never);
    const { settings } = await loadSettings(db, 'en');
    expect(settings.autoAdvance).toBe(false);
    expect(settings.lengthUnit).toBe('cm');
  });

  it('refuses to save invalid settings', async () => {
    const db = freshDb();
    await expect(saveSettings(db, { ...defaultSettings('en'), guideThickness: 0 })).rejects.toThrow();
  });
});

describe('deleteAllData (SET-05)', () => {
  it('removes all entities but keeps preferences', async () => {
    const db = freshDb();
    await saveSettings(db, { ...defaultSettings('en'), lengthUnit: 'in', lastBackupAt: at(1) });
    await putEntity(db, 'chart', exampleChart());
    await deleteAllData(db);
    expect(await db.charts.count()).toBe(0);
    const { settings } = await loadSettings(db, 'en');
    expect(settings.lengthUnit).toBe('in');
    expect(settings.lastBackupAt).toBeUndefined();
  });
});

describe('persistent storage (BKP-05)', () => {
  it('reports unsupported browsers as null', async () => {
    expect(await requestPersistentStorage(undefined)).toBeNull();
    expect(await getStorageStatus(undefined)).toEqual({ persisted: null, usageBytes: null, quotaBytes: null });
  });

  it('asks only when not yet persisted', async () => {
    let asked = 0;
    const storage = {
      persisted: async () => false,
      persist: async () => { asked++; return true; },
      estimate: async () => ({ usage: 1200, quota: 50_000 }),
    };
    expect(await requestPersistentStorage(storage)).toBe(true);
    expect(asked).toBe(1);
    expect(await requestPersistentStorage({ ...storage, persisted: async () => true })).toBe(true);
    expect(asked).toBe(1);
    expect(await getStorageStatus(storage)).toEqual({ persisted: false, usageBytes: 1200, quotaBytes: 50_000 });
  });

  it('treats a throwing browser API as unknown', async () => {
    const storage = { persist: async () => { throw new Error('no'); } };
    expect(await requestPersistentStorage(storage)).toBeNull();
  });
});
