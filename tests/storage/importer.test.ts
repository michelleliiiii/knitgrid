import { describe, expect, it, vi } from 'vitest';
import { createYarn } from '../../src/core/model/factories';
import type { IncomingData } from '../../src/core/importexport/mergeImport';
import { importIntoDb, mergeDuplicateInDb } from '../../src/storage/importer';
import { getPreviousVersion, hasPreviousVersion, restorePreviousVersion } from '../../src/storage/previousVersions';
import { listEntities, putEntity } from '../../src/storage/repositories';
import { at, exampleChart, uid } from '../fixtures/example';
import { freshDb } from './helpers';

const yarn = (id: number, over = {}) => ({
  ...createYarn({ id: uid(id), now: at(0) }, { name: 'Merino', weight: 'DK', colors: [{ id: uid(id), hex: '#2F8FD8' }] }), ...over,
});
const incoming = (over: Partial<IncomingData> = {}): IncomingData =>
  ({ yarns: [], gauges: [], folders: [], assets: [], charts: [], projects: [], ...over });

describe('importIntoDb (BKP-02)', () => {
  it('imports, and importing again changes nothing', async () => {
    const db = freshDb();
    const data = incoming({ yarns: [yarn(1)], charts: [exampleChart()] });
    const first = await importIntoDb(db, data, at(10));
    expect(first.added).toHaveLength(2);
    const second = await importIntoDb(db, data, at(11));
    expect(second.added).toEqual([]);
    expect(second.skipped).toHaveLength(2);
    expect(await listEntities(db, 'yarn')).toHaveLength(1);
  });

  it('newer wins and the old version is restorable (BKP-03)', async () => {
    const db = freshDb();
    await putEntity(db, 'yarn', yarn(1));
    await importIntoDb(db, incoming({ yarns: [yarn(1, { name: 'Merino Blue', updatedAt: at(5) })] }), at(10));
    expect((await listEntities(db, 'yarn'))[0]!.name).toBe('Merino Blue');
    expect((await getPreviousVersion(db, 'yarn', uid(1)))!.data.name).toBe('Merino');

    const restored = await restorePreviousVersion(db, 'yarn', uid(1), at(20));
    expect(restored).toMatchObject({ name: 'Merino', updatedAt: at(20) });
    // The replaced version went into the slot, so the restore can be undone.
    expect((await getPreviousVersion(db, 'yarn', uid(1)))!.data.name).toBe('Merino Blue');
  });

  it('restoring a deleted entity brings it back and empties the slot', async () => {
    const db = freshDb();
    await putEntity(db, 'yarn', yarn(1));
    await importIntoDb(db, incoming({ yarns: [yarn(1, { name: 'New', updatedAt: at(5) })] }), at(10));
    await db.yarns.delete(uid(1));
    await restorePreviousVersion(db, 'yarn', uid(1), at(20));
    expect((await listEntities(db, 'yarn'))[0]!.name).toBe('Merino');
    expect(await hasPreviousVersion(db, 'yarn', uid(1))).toBe(false);
    await expect(restorePreviousVersion(db, 'yarn', uid(1), at(21))).rejects.toThrow();
  });

  it('rolls back everything when a write fails (plan §5.6 atomic import)', async () => {
    const db = freshDb();
    await putEntity(db, 'yarn', yarn(1));
    const spy = vi.spyOn(db.projects, 'bulkPut').mockRejectedValueOnce(new Error('disk full'));
    await expect(importIntoDb(db, incoming({
      yarns: [yarn(2, { name: 'Alpaca' }), yarn(1, { name: 'Changed', updatedAt: at(5) })],
      charts: [exampleChart()],
    }), at(10))).rejects.toThrow('disk full');
    spy.mockRestore();
    expect((await listEntities(db, 'yarn')).map((y) => y.name)).toEqual(['Merino']);
    expect(await listEntities(db, 'chart')).toEqual([]);
    expect(await hasPreviousVersion(db, 'yarn', uid(1))).toBe(false);
  });

  it('one-tap merge of a possible duplicate yarn', async () => {
    const db = freshDb();
    await putEntity(db, 'yarn', yarn(1));
    const report = await importIntoDb(db, incoming({
      yarns: [yarn(11, { weight: 'Worsted' })],
      charts: [{ ...exampleChart(), palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8', yarnId: uid(11) }] }],
    }), at(10));
    expect(report.possibleDuplicates).toHaveLength(1);
    await mergeDuplicateInDb(db, 'yarn', uid(1), uid(11), at(12));
    expect((await listEntities(db, 'yarn')).map((y) => y.id)).toEqual([uid(1)]);
    expect((await listEntities(db, 'chart'))[0]!.palette[1]!.yarnId).toBe(uid(1));
  });
});
