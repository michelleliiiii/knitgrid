// Applying an import atomically (plan §5.6 last step, BKP-02).
// Reading local data, computing the plan (pure, synchronous) and writing it all
// happen inside ONE read-write transaction: if anything fails, IndexedDB rolls
// the whole transaction back and local data is untouched.

import {
  mergeImport, type ImportPlan, type ImportReport, type IncomingData,
} from '../core/importexport/mergeImport';
import { mergeDuplicate } from '../core/importexport/mergeDuplicate';
import type { IsoDate, UUID } from '../core/model/types';
import type { KnitGridDb } from './db';

function importTables(db: KnitGridDb) {
  return [db.yarns, db.gauges, db.folders, db.charts, db.assets, db.projects, db.previousVersions];
}

/** Writes every part of a plan. Must run inside a transaction covering importTables. */
export async function applyImportPlan(db: KnitGridDb, plan: ImportPlan): Promise<void> {
  await db.yarns.bulkPut(plan.put.yarn);
  await db.gauges.bulkPut(plan.put.gauge);
  await db.folders.bulkPut(plan.put.folder);
  await db.assets.bulkPut(plan.assets);
  await db.charts.bulkPut(plan.put.chart);
  await db.projects.bulkPut(plan.put.project);
  await db.previousVersions.bulkPut(plan.previousVersions);
}

/** Imports already-parsed, migrated data. Resolves with the report, or rejects having changed nothing. */
export async function importIntoDb(db: KnitGridDb, incoming: IncomingData, now: IsoDate): Promise<ImportReport> {
  return db.transaction('rw', importTables(db), async () => {
    const local = {
      yarns: await db.yarns.toArray(),
      gauges: await db.gauges.toArray(),
      folders: await db.folders.toArray(),
      assetIds: (await db.assets.toCollection().primaryKeys()) as string[],
      charts: await db.charts.toArray(),
      projects: await db.projects.toArray(),
    };
    const plan = mergeImport(incoming, local, { now });
    await applyImportPlan(db, plan);
    return plan.report;
  });
}

/** The one-tap Merge for a possible duplicate in the import report, in one transaction. */
export async function mergeDuplicateInDb(
  db: KnitGridDb, kind: 'yarn' | 'project', keepId: UUID, dropId: UUID, now: IsoDate,
): Promise<void> {
  await db.transaction('rw', [db.yarns, db.gauges, db.charts, db.projects], async () => {
    const result = mergeDuplicate(kind, keepId, dropId, {
      gauges: await db.gauges.toArray(),
      charts: await db.charts.toArray(),
      projects: await db.projects.toArray(),
    }, now);
    await db.gauges.bulkPut(result.put.gauge);
    await db.charts.bulkPut(result.put.chart);
    await db.projects.bulkPut(result.put.project);
    if (kind === 'yarn') await db.yarns.delete(result.deleteId);
    else await db.projects.delete(result.deleteId);
  });
}
