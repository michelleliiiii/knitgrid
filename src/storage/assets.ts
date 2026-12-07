// Reference image assets (REF-01, REF-04). The asset id is the SHA-256 of the
// bytes, so the same picture added twice is stored once.

import { unusedAssetIds } from '../core/chart/referenceImage';
import type { Asset, Chart } from '../core/model/types';
import type { KnitGridDb } from './db';

/** Stores an asset unless one with the same id (same bytes) is already there. */
export async function putAsset(db: KnitGridDb, asset: Asset): Promise<void> {
  await db.transaction('rw', db.assets, async () => {
    if (!(await db.assets.get(asset.id))) await db.assets.put(asset);
  });
}

export function getAsset(db: KnitGridDb, id: string): Promise<Asset | undefined> {
  return db.assets.get(id);
}

/**
 * Deletes assets that no chart uses, counting saved previous versions of charts
 * and charts in the Recently deleted bin too (they could be restored). Removing an image is an undoable edit, so this
 * runs when the editor closes rather than at once (REF-04).
 * Returns the ids deleted.
 */
export async function deleteUnusedAssets(db: KnitGridDb): Promise<string[]> {
  return db.transaction('rw', [db.assets, db.charts, db.previousVersions, db.trash], async () => {
    const ids = (await db.assets.toCollection().primaryKeys()) as string[];
    if (ids.length === 0) return [];
    const charts = await db.charts.toArray();
    const previous = (await db.previousVersions.where('kind').equals('chart').toArray()).map((p) => p.data as Chart);
    const binned = (await db.trash.where('kind').equals('chart').toArray()).map((e) => e.data as Chart);
    const unused = unusedAssetIds(ids, [...charts, ...previous, ...binned]);
    await db.assets.bulkDelete(unused);
    return unused;
  });
}
