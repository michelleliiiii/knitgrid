import { describe, expect, it } from 'vitest';
import { isTrashExpired, trashDaysLeft, trashName } from '../../src/core/library/trash';
import type { TrashEntry } from '../../src/core/model/types';
import { putEntities } from '../../src/storage/repositories';
import {
  emptyTrash, listTrash, purgeExpiredTrash, restoreFromTrash, trashCharts, trashGauge, trashProjects, trashYarn,
} from '../../src/storage/trash';
import { deleteAllData } from '../../src/storage/maintenance';
import { at, uid } from '../fixtures/example';
import { sampleLibrary } from '../fixtures/library';
import { freshDb } from './helpers';

const DAY = 24 * 60;

async function filled() {
  const db = freshDb();
  const lib = sampleLibrary();
  await putEntities(db, 'yarn', lib.yarns);
  await putEntities(db, 'gauge', lib.gauges);
  await putEntities(db, 'folder', lib.folders);
  await putEntities(db, 'chart', lib.charts);
  await putEntities(db, 'project', lib.projects);
  return db;
}

describe('Recently deleted bin (owner 2026-12-06)', () => {
  it('keeps entries 7 days', () => {
    const e = { deletedAt: at(0) } as TrashEntry;
    expect(isTrashExpired(e, at(7 * DAY - 1))).toBe(false);
    expect(isTrashExpired(e, at(7 * DAY))).toBe(true);
    expect(trashDaysLeft(e, at(1))).toBe(7);
    expect(trashDaysLeft(e, at(6 * DAY + 5))).toBe(1);
  });

  it('moves charts and projects to the bin and back', async () => {
    const db = await filled();
    await trashCharts(db, [uid(31)], at(5));
    await trashProjects(db, [uid(40)], at(5));
    expect(await db.charts.get(uid(31))).toBeUndefined();
    const entries = await listTrash(db);
    expect(entries.map((e) => [e.kind, trashName(e)]).sort()).toEqual([['chart', 'Shaped'], ['project', 'Scarf project']]);
    expect(await restoreFromTrash(db, 'chart', uid(31), at(6))).toBe('restored');
    expect((await db.charts.get(uid(31)))!.folderId).toBe(uid(20));
    expect(await restoreFromTrash(db, 'chart', uid(31), at(6))).toBe('missing');
  });

  it('a restored chart whose folder is gone has no folder', async () => {
    const db = await filled();
    await trashCharts(db, [uid(31)], at(5));
    await db.folders.clear();
    await restoreFromTrash(db, 'chart', uid(31), at(6));
    expect((await db.charts.get(uid(31)))!.folderId).toBeNull();
  });

  it('restoring a yarn links the chart colors, gauge and project again', async () => {
    const db = await filled();
    await trashYarn(db, uid(2), at(5));
    expect((await db.charts.get(uid(30)))!.palette[1]).toEqual({ id: 1, hex: '#2F8FD8' });
    expect((await db.gauges.get(uid(10)))!.yarnId).toBeNull();
    expect((await db.projects.get(uid(40)))!.yarnIds).toEqual([uid(1)]);
    expect(await restoreFromTrash(db, 'yarn', uid(2), at(6))).toBe('restored');
    expect((await db.charts.get(uid(30)))!.palette[1]).toEqual({ id: 1, hex: '#2F8FD8', yarnId: uid(2), yarnColorId: uid(2) });
    expect((await db.gauges.get(uid(10)))!.yarnId).toBe(uid(2));
    expect((await db.projects.get(uid(40)))!.yarnIds).toEqual([uid(1), uid(2)]);
  });

  it('a chart color changed meanwhile is not linked again', async () => {
    const db = await filled();
    await trashYarn(db, uid(2), at(5));
    const c = (await db.charts.get(uid(30)))!;
    await db.charts.put({ ...c, palette: [c.palette[0]!, { id: 1, hex: '#000000' }] });
    await restoreFromTrash(db, 'yarn', uid(2), at(6));
    expect((await db.charts.get(uid(30)))!.palette[1]).toEqual({ id: 1, hex: '#000000' });
  });

  it('restoring a gauge links charts and projects again', async () => {
    const db = await filled();
    await trashGauge(db, uid(10), at(5));
    expect((await db.charts.get(uid(30)))!.gauge.sourceGaugeId).toBeUndefined();
    expect((await db.projects.get(uid(40)))!.gaugeId).toBeNull();
    await restoreFromTrash(db, 'gauge', uid(10), at(6));
    expect((await db.charts.get(uid(30)))!.gauge.sourceGaugeId).toBe(uid(10));
    expect((await db.projects.get(uid(40)))!.gaugeId).toBe(uid(10));
  });

  it('refuses a restore when the id came back another way', async () => {
    const db = await filled();
    const chart = (await db.charts.get(uid(31)))!;
    await trashCharts(db, [uid(31)], at(5));
    await db.charts.put(chart);
    expect(await restoreFromTrash(db, 'chart', uid(31), at(6))).toBe('exists');
    expect(await db.trash.count()).toBe(1);
  });

  it('purges old entries, empties, and is cleared by Delete all data', async () => {
    const db = await filled();
    await trashCharts(db, [uid(31)], at(0));
    await trashProjects(db, [uid(40)], at(3 * DAY));
    expect(await purgeExpiredTrash(db, at(7 * DAY + 1))).toBe(1);
    expect((await listTrash(db)).map((e) => e.kind)).toEqual(['project']);
    await emptyTrash(db);
    expect(await db.trash.count()).toBe(0);
    await trashCharts(db, [uid(30)], at(0));
    await deleteAllData(db);
    expect(await db.trash.count()).toBe(0);
  });
});
