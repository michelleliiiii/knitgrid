// Library operations that touch several tables, each in one transaction.
// Deleting goes through the Recently deleted bin (storage/trash.ts).

import { unlinkYarnColors } from '../core/library/yarns';
import type { IsoDate, Yarn } from '../core/model/types';
import type { KnitGridDb } from './db';

/**
 * Saves a yarn. Colors removed from it are unlinked in the same transaction:
 * chart colors keep their hex and yarn link, projects drop them (owner 2026-12-06).
 */
export async function saveYarnAndUnlink(db: KnitGridDb, yarn: Yarn, now: IsoDate): Promise<void> {
  await db.transaction('rw', [db.yarns, db.charts, db.projects], async () => {
    const old = await db.yarns.get(yarn.id);
    const removed = (old?.colors ?? []).filter((c) => !yarn.colors.some((n) => n.id === c.id)).map((c) => c.id);
    if (removed.length) {
      const changed = unlinkYarnColors(yarn.id, removed, { charts: await db.charts.toArray(), projects: await db.projects.toArray() }, now);
      await db.charts.bulkPut(changed.charts);
      await db.projects.bulkPut(changed.projects);
    }
    await db.yarns.put(yarn);
  });
}
