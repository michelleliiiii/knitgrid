import { beforeEach, describe, expect, it } from 'vitest';
import { deleteUnusedAssets } from '../../src/storage/assets';
import { setDbForTests } from '../../src/state/db';
import { useLibrary, type GaugeDraft, type YarnDraft } from '../../src/state/libraryStore';
import { useSettings } from '../../src/state/settingsStore';
import { listEntities, putEntities } from '../../src/storage/repositories';
import { isUuid } from '../../src/core/model/ids';
import { freshDb } from '../storage/helpers';
import { sampleLibrary } from '../fixtures/library';
import { uid } from '../fixtures/example';
import type { KnitGridDb } from '../../src/storage/db';

const yarnDraft: YarnDraft = { name: ' Merino ', weight: 'dk', colors: [{ hex: '#2f8fd8', name: '' }], notes: ' soft ', skein: null };
const gaugeDraft = (yarnId: string | null): GaugeDraft => ({
  yarnId, stitchType: 'double-knitting', stitchTypeLabel: 'ignored', needleSize: ' 3.5 mm ', stitchesPer10cm: 22, rowsPer10cm: 30,
});

let db: KnitGridDb;
beforeEach(async () => {
  db = freshDb();
  setDbForTests(db);
  useLibrary.setState({ status: 'idle', yarns: [], gauges: [], folders: [], charts: [], projects: [] });
  await useLibrary.getState().load();
});

describe('library store', () => {
  it('creates a yarn: trimmed, hex upper case, empty optional fields left out, saved to the database', async () => {
    const y = await useLibrary.getState().saveYarn(yarnDraft);
    expect(isUuid(y.id)).toBe(true);
    expect(y).toMatchObject({ name: 'Merino', weight: 'dk', notes: 'soft' });
    expect(y.colors).toEqual([{ id: expect.any(String), hex: '#2F8FD8' }]);
    expect(await listEntities(db, 'yarn')).toEqual([y]);
    expect(useLibrary.getState().yarns).toEqual([y]);
  });

  it('edits keep id and createdAt', async () => {
    const y = await useLibrary.getState().saveYarn(yarnDraft);
    const edited = await useLibrary.getState().saveYarn({ ...yarnDraft, name: 'Merino 2' }, y.id);
    expect(edited).toMatchObject({ id: y.id, createdAt: y.createdAt, name: 'Merino 2' });
    expect(useLibrary.getState().yarns).toHaveLength(1);
  });

  it('refuses an invalid yarn and keeps memory unchanged', async () => {
    await expect(useLibrary.getState().saveYarn({ ...yarnDraft, name: ' ' })).rejects.toThrow();
    expect(useLibrary.getState().yarns).toEqual([]);
  });

  it('creates a gauge (label only for "other") and deleting its yarn unlinks it (LIB-06)', async () => {
    const y = await useLibrary.getState().saveYarn(yarnDraft);
    const g = await useLibrary.getState().saveGauge(gaugeDraft(y.id));
    expect(g).toMatchObject({ yarnId: y.id, needleSize: '3.5 mm' });
    expect('stitchTypeLabel' in g).toBe(false);
    await useLibrary.getState().deleteYarn(y.id);
    expect(useLibrary.getState().yarns).toEqual([]);
    expect(useLibrary.getState().gauges[0]!.yarnId).toBeNull();
  });

  it('chart actions: rename, duplicate, delete', async () => {
    const lib = sampleLibrary();
    await putEntities(db, 'chart', lib.charts);
    await db.assets.bulkPut(lib.assets);
    await useLibrary.getState().load();
    await useLibrary.getState().renameChart(uid(31), ' Shaped 2 ');
    expect(useLibrary.getState().charts.find((c) => c.id === uid(31))!.name).toBe('Shaped 2');
    const copy = await useLibrary.getState().duplicateChart(uid(30), 'Example motif copy');
    expect(copy.derivedFromId).toBe(uid(30));
    expect(await db.charts.count()).toBe(3);
    // Deleted charts go to the Recently deleted bin (owner 2026-12-06); their image stays while they are there.
    await useLibrary.getState().deleteChart(uid(30));
    await useLibrary.getState().deleteChart(copy.id);
    expect(useLibrary.getState().charts.map((c) => c.id)).toEqual([uid(31)]);
    expect(await db.trash.count()).toBe(2);
    expect(await deleteUnusedAssets(db)).toEqual([]);
    await db.trash.clear();
    expect(await deleteUnusedAssets(db)).toHaveLength(1);
  });
});

describe('settings store', () => {
  it('loads defaults on first run and saves updates', async () => {
    useSettings.setState({ settings: null });
    const s = await useSettings.getState().load();
    expect(s.lengthUnit).toBe('cm');
    await useSettings.getState().update({ lengthUnit: 'in' });
    useSettings.setState({ settings: null });
    expect((await useSettings.getState().load()).lengthUnit).toBe('in');
  });
});

describe('yarn skein fields', () => {
  it('stores length and weight when given', async () => {
    const y = await useLibrary.getState().saveYarn({ ...yarnDraft, skein: { length: 380, unit: 'm', grams: 100 } });
    expect(y).toMatchObject({ skeinLength: 380, skeinLengthUnit: 'm', skeinGrams: 100 });
    const cleared = await useLibrary.getState().saveYarn({ ...yarnDraft, skein: null }, y.id);
    expect('skeinLength' in cleared).toBe(false);
  });
});

describe('change tracking for the backup reminder (BKP-04)', () => {
  it('records firstRunAt on load and lastChangeAt after a change', async () => {
    useSettings.setState({ settings: null });
    const s = await useSettings.getState().load();
    expect(s.firstRunAt).toBeDefined();
    expect(s.lastChangeAt).toBeUndefined();
    await useLibrary.getState().saveYarn(yarnDraft);
    expect(useSettings.getState().settings!.lastChangeAt).toBeDefined();
  });
});
