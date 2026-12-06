// Library operations that touch several tables, each in one transaction.

import { unlinkGauge, unlinkYarn, unlinkYarnColors } from '../core/library/yarns';
import type { IsoDate, UUID, Yarn } from '../core/model/types';
import type { KnitGridDb } from './db';

/** Deletes a yarn; gauges, chart colors and projects keep their values and lose the link (LIB-06). */
export async function deleteYarnAndUnlink(db: KnitGridDb, yarnId: UUID, now: IsoDate): Promise<void> {
  await db.transaction('rw', [db.yarns, db.gauges, db.charts, db.projects], async () => {
    const yarn = await db.yarns.get(yarnId);
    const changed = unlinkYarn(yarnId, {
      gauges: await db.gauges.toArray(),
      charts: await db.charts.toArray(),
      projects: await db.projects.toArray(),
    }, now, yarn?.colors.map((c) => c.id) ?? []);
    await db.gauges.bulkPut(changed.gauges);
    await db.charts.bulkPut(changed.charts);
    await db.projects.bulkPut(changed.projects);
    await db.yarns.delete(yarnId);
  });
}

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

/** Deletes a gauge; charts and projects keep their gauge numbers and lose the link. */
export async function deleteGaugeAndUnlink(db: KnitGridDb, gaugeId: UUID, now: IsoDate): Promise<void> {
  await db.transaction('rw', [db.gauges, db.charts, db.projects], async () => {
    const changed = unlinkGauge(gaugeId, {
      charts: await db.charts.toArray(),
      projects: await db.projects.toArray(),
    }, now);
    await db.charts.bulkPut(changed.charts);
    await db.projects.bulkPut(changed.projects);
    await db.gauges.delete(gaugeId);
  });
}

/**
 * Deletes a chart. Objects placed from it and project snapshots are copies and
 * are not affected (D-10, D-24). Its reference image is removed when no other
 * chart uses it (REF-04).
 */
export async function deleteChart(db: KnitGridDb, chartId: UUID): Promise<void> {
  await db.transaction('rw', [db.charts, db.assets], async () => {
    const chart = await db.charts.get(chartId);
    if (!chart) return;
    await db.charts.delete(chartId);
    const assetId = chart.referenceImage?.assetId;
    if (assetId) {
      const stillUsed = await db.charts.filter((c) => c.referenceImage?.assetId === assetId).count();
      if (stillUsed === 0) await db.assets.delete(assetId);
    }
  });
}
