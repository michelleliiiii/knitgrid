// The local database is upgraded from data shape 1 to 2 when the app opens it (owner 2026-12-06).
import { Dexie } from 'dexie';
import { describe, expect, it } from 'vitest';
import { KnitGridDb } from '../../src/storage/db';
import { at, exampleChart, uid } from '../fixtures/example';

describe('IndexedDB upgrade 1 -> 2', () => {
  it('migrates stored yarns, charts and previous versions', async () => {
    const name = 'knitgrid-upgrade-test';
    const old = new Dexie(name);
    old.version(1).stores({
      yarns: 'id, name', gauges: 'id, yarnId', folders: 'id, name', charts: 'id, folderId, updatedAt', assets: 'id',
      projects: 'id, updatedAt', settings: 'id', previousVersions: '[kind+entityId], kind',
    });
    const yarn = { id: uid(1), createdAt: at(0), updatedAt: at(0), name: 'M', weight: 'dk', colorHex: '#FFFFFF' };
    await old.table('yarns').put(yarn);
    await old.table('charts').put({ ...exampleChart(), palette: [{ id: 0, hex: '#FFFFFF', yarnId: uid(1) }, { id: 1, hex: '#2F8FD8' }] });
    await old.table('previousVersions').put({ kind: 'yarn', entityId: uid(1), savedAt: at(1), data: yarn });
    old.close();

    const db = new KnitGridDb(name);
    try {
      expect((await db.yarns.get(uid(1)))?.colors).toEqual([{ id: uid(1), hex: '#FFFFFF' }]);
      const chart = await db.charts.get(exampleChart().id);
      expect(chart?.schemaVersion).toBe(2);
      expect(chart?.palette[0]).toEqual({ id: 0, hex: '#FFFFFF', yarnId: uid(1), yarnColorId: uid(1) });
      expect(chart?.cells).toBeInstanceOf(Uint8Array);
      const prev = await db.previousVersions.get(['yarn', uid(1)]);
      expect((prev?.data as { colors: unknown }).colors).toEqual([{ id: uid(1), hex: '#FFFFFF' }]);
    } finally {
      await db.delete();
    }
  });
});
