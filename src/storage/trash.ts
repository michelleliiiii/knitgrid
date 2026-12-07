// Recently deleted bin (owner 2026-12-06). Deleting moves the entity into the
// bin table in the same transaction; restoring puts it back. Entries older than
// TRASH_DAYS are removed for good at start-up. The bin is not part of backups.

import { unlinkGauge, unlinkYarn } from '../core/library/yarns';
import { dropMissingRefs, gaugeLinks, isTrashExpired, relinkGauge, relinkYarn, yarnLinks } from '../core/library/trash';
import type { Chart, Gauge, IsoDate, KnitProject, TrashEntry, TrashKind, UUID, Yarn } from '../core/model/types';
import type { KnitGridDb } from './db';

/** Moves charts to the bin. Their images stay until the bin entry is gone (deleteUnusedAssets). */
export async function trashCharts(db: KnitGridDb, ids: readonly UUID[], now: IsoDate): Promise<void> {
  await db.transaction('rw', [db.charts, db.trash], async () => {
    for (const id of ids) {
      const chart = await db.charts.get(id);
      if (!chart) continue;
      await db.trash.put({ kind: 'chart', entityId: id, deletedAt: now, data: chart });
      await db.charts.delete(id);
    }
  });
}

export async function trashProjects(db: KnitGridDb, ids: readonly UUID[], now: IsoDate): Promise<void> {
  await db.transaction('rw', [db.projects, db.trash], async () => {
    for (const id of ids) {
      const project = await db.projects.get(id);
      if (!project) continue;
      await db.trash.put({ kind: 'project', entityId: id, deletedAt: now, data: project });
      await db.projects.delete(id);
    }
  });
}

/** Moves a yarn to the bin; what used it keeps its values and loses the link (LIB-06), remembered for Restore. */
export async function trashYarn(db: KnitGridDb, yarnId: UUID, now: IsoDate): Promise<void> {
  await db.transaction('rw', [db.yarns, db.gauges, db.charts, db.projects, db.trash], async () => {
    const yarn = await db.yarns.get(yarnId);
    if (!yarn) return;
    const data = { gauges: await db.gauges.toArray(), charts: await db.charts.toArray(), projects: await db.projects.toArray() };
    const links = yarnLinks(yarn, data);
    const changed = unlinkYarn(yarnId, data, now, yarn.colors.map((c) => c.id));
    await db.gauges.bulkPut(changed.gauges);
    await db.charts.bulkPut(changed.charts);
    await db.projects.bulkPut(changed.projects);
    await db.trash.put({ kind: 'yarn', entityId: yarnId, deletedAt: now, data: yarn, links });
    await db.yarns.delete(yarnId);
  });
}

/** Moves a gauge to the bin; charts and projects keep their numbers and lose the link, remembered for Restore. */
export async function trashGauge(db: KnitGridDb, gaugeId: UUID, now: IsoDate): Promise<void> {
  await db.transaction('rw', [db.gauges, db.charts, db.projects, db.trash], async () => {
    const gauge = await db.gauges.get(gaugeId);
    if (!gauge) return;
    const data = { charts: await db.charts.toArray(), projects: await db.projects.toArray() };
    const links = gaugeLinks(gaugeId, data);
    const changed = unlinkGauge(gaugeId, data, now);
    await db.charts.bulkPut(changed.charts);
    await db.projects.bulkPut(changed.projects);
    await db.trash.put({ kind: 'gauge', entityId: gaugeId, deletedAt: now, data: gauge, links });
    await db.gauges.delete(gaugeId);
  });
}

export function listTrash(db: KnitGridDb): Promise<TrashEntry[]> {
  return db.trash.toArray();
}

export type RestoreResult = 'restored' | 'missing' | 'exists';

/**
 * Puts an item back. Links to folders, yarns or gauges deleted since are
 * dropped; a restored yarn or gauge is linked again where it was used.
 * 'exists' = an item with the same id came back another way (e.g. an import).
 */
export async function restoreFromTrash(db: KnitGridDb, kind: TrashKind, id: UUID, now: IsoDate): Promise<RestoreResult> {
  return db.transaction('rw', [db.yarns, db.gauges, db.folders, db.charts, db.projects, db.trash], async () => {
    const entry = await db.trash.get([kind, id]);
    if (!entry) return 'missing';
    const have = { folders: await db.folders.toArray(), yarns: await db.yarns.toArray(), gauges: await db.gauges.toArray() };
    switch (kind) {
      case 'chart': {
        if (await db.charts.get(id)) return 'exists';
        await db.charts.put(dropMissingRefs('chart', entry.data as Chart, have));
        break;
      }
      case 'project': {
        if (await db.projects.get(id)) return 'exists';
        await db.projects.put(dropMissingRefs('project', entry.data as KnitProject, have));
        break;
      }
      case 'yarn': {
        if (await db.yarns.get(id)) return 'exists';
        const yarn = entry.data as Yarn;
        await db.yarns.put(yarn);
        const changed = relinkYarn(yarn, entry.links, {
          gauges: await db.gauges.toArray(), charts: await db.charts.toArray(), projects: await db.projects.toArray(),
        }, now);
        await db.gauges.bulkPut(changed.gauges);
        await db.charts.bulkPut(changed.charts);
        await db.projects.bulkPut(changed.projects);
        break;
      }
      case 'gauge': {
        if (await db.gauges.get(id)) return 'exists';
        const gauge = dropMissingRefs('gauge', entry.data as Gauge, have);
        await db.gauges.put(gauge);
        const changed = relinkGauge(gauge, entry.links, { charts: await db.charts.toArray(), projects: await db.projects.toArray() }, now);
        await db.charts.bulkPut(changed.charts);
        await db.projects.bulkPut(changed.projects);
        break;
      }
    }
    await db.trash.delete([kind, id]);
    return 'restored';
  });
}

/** Removes one item from the bin for good. */
export async function deleteFromTrash(db: KnitGridDb, kind: TrashKind, id: UUID): Promise<void> {
  await db.trash.delete([kind, id]);
}

export async function emptyTrash(db: KnitGridDb): Promise<void> {
  await db.trash.clear();
}

/** Removes entries older than TRASH_DAYS; returns how many. */
export async function purgeExpiredTrash(db: KnitGridDb, now: IsoDate): Promise<number> {
  return db.transaction('rw', db.trash, async () => {
    const old = (await db.trash.toArray()).filter((e) => isTrashExpired(e, now));
    await db.trash.bulkDelete(old.map((e) => [e.kind, e.entityId] as [TrashKind, string]));
    return old.length;
  });
}
