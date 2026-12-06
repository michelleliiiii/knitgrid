import { describe, expect, it } from 'vitest';
import { BackupError } from '../../src/core/importexport/backupFormat';
import { exportBackup, importBackupFile, unzipFiles, zipFiles } from '../../src/storage/backup';
import { listEntities, putEntities } from '../../src/storage/repositories';
import { at, exampleJson, uid } from '../fixtures/example';
import { sampleLibrary } from '../fixtures/library';
import { freshDb } from './helpers';
import type { KnitGridDb } from '../../src/storage/db';

async function fill(db: KnitGridDb) {
  const lib = sampleLibrary();
  await putEntities(db, 'yarn', lib.yarns);
  await putEntities(db, 'gauge', lib.gauges);
  await putEntities(db, 'folder', lib.folders);
  await putEntities(db, 'chart', lib.charts);
  await putEntities(db, 'project', lib.projects);
  await db.assets.bulkPut(lib.assets);
}

async function snapshot(db: KnitGridDb) {
  const sort = <T extends { id: string }>(xs: T[]) => xs.sort((a, b) => (a.id < b.id ? -1 : 1));
  return {
    yarns: sort(await listEntities(db, 'yarn')),
    gauges: sort(await listEntities(db, 'gauge')),
    folders: sort(await listEntities(db, 'folder')),
    charts: sort(await listEntities(db, 'chart')),
    projects: sort(await listEntities(db, 'project')),
    assetIds: (await db.assets.toArray()).map((a) => a.id),
  };
}

const now = new Date(2026, 11, 5, 9, 7);

describe('backup zip (BKP-01, BKP-02)', () => {
  it('export, wipe, import: everything is back; import again: no duplicates (Phase 1 exit, S4)', async () => {
    const pc = freshDb();
    await fill(pc);
    const backup = await exportBackup(pc, { now, appVersion: '0.1.0' });
    expect(backup.fileName).toBe('knitgrid-backup-20261205-0907.zip');

    const phone = freshDb();
    const first = await importBackupFile(phone, backup.fileName, backup.bytes, at(30));
    expect(first.added).toHaveLength(8);
    expect(first.assets).toEqual({ added: 1, skipped: 0 });
    expect(first.unreadable).toEqual([]);
    expect(await snapshot(phone)).toEqual(await snapshot(pc));

    const again = await importBackupFile(phone, backup.fileName, backup.bytes, at(31));
    expect(again.added).toEqual([]);
    expect(again.skipped).toHaveLength(8);
    expect(again.assets).toEqual({ added: 0, skipped: 1 });
    expect(await snapshot(phone)).toEqual(await snapshot(pc));
  });

  it('exports selected charts only', async () => {
    const db = freshDb();
    await fill(db);
    const backup = await exportBackup(db, { now, appVersion: '0.1.0', selection: { chartIds: [uid(31)], includeProjects: true } });
    const files = unzipFiles(backup.bytes);
    expect(Object.keys(files).filter((p) => p.startsWith('charts/'))).toEqual([`charts/${uid(31)}.json`]);
    expect(JSON.parse(files['manifest.json'] as string).scope).toBe('selected');
  });

  it('imports a single chart JSON file', async () => {
    const db = freshDb();
    const report = await importBackupFile(db, 'chart.json', new TextEncoder().encode(JSON.stringify(exampleJson)), at(30));
    expect(report.added).toEqual([{ kind: 'chart', id: exampleJson.id, name: 'Example motif' }]);
  });

  it('refuses damaged zips and other files, changing nothing', async () => {
    const db = freshDb();
    const zip = zipFiles({ 'manifest.json': '{}' });
    await expect(importBackupFile(db, 'x.zip', zip.slice(0, 20), at(30))).rejects.toMatchObject({ code: 'damagedFile' });
    await expect(importBackupFile(db, 'x.zip', zip, at(30))).rejects.toBeInstanceOf(BackupError);
    await expect(importBackupFile(db, 'photo.png', Uint8Array.from([1, 2, 3]), at(30))).rejects.toMatchObject({ code: 'notABackup' });
    expect(await db.yarns.count()).toBe(0);
  });

  it('adds parse problems to the report', async () => {
    const db = freshDb();
    await fill(db);
    const files = unzipFiles((await exportBackup(db, { now, appVersion: '0.1.0' })).bytes);
    files[`charts/${uid(30)}.json`] = 'garbage';
    const report = await importBackupFile(freshDb(), 'b.zip', zipFiles(files), at(30));
    expect(report.unreadable.map((u) => u.file)).toEqual([`charts/${uid(30)}.json`]);
    expect(report.added.filter((i) => i.kind === 'chart')).toHaveLength(1);
  });

  it('exports and imports 50 charts of 170 x 800 in under 10 seconds (plan §8)', async () => {
    const db = freshDb();
    const base = sampleLibrary().charts[1]!;
    const cells = new Uint8Array(170 * 800).map((_, i) => (i % 13 === 0 ? 1 : 0));
    const charts = Array.from({ length: 50 }, (_, i) => ({
      ...base, id: uid(1000 + i), name: `Big ${i}`, folderId: null, width: 170, height: 800, cells,
    }));
    await putEntities(db, 'chart', charts);
    const t = performance.now();
    const backup = await exportBackup(db, { now, appVersion: '0.1.0' });
    const report = await importBackupFile(freshDb(), backup.fileName, backup.bytes, at(30));
    expect(report.added).toHaveLength(50);
    expect(performance.now() - t).toBeLessThan(10_000);
    // The test's own limit is 10 s (plan §8); Vitest's default 5 s cut it short when
    // all test files run in parallel.
  }, 20_000);
});
