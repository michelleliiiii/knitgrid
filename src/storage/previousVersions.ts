// Previous-version slots (plan §5.6, BKP-03): one per entity id, written by
// imports. Restoring swaps the slot and the current version, so a restore can
// itself be undone by restoring again.

import type { EntityByKind, EntityKind, IsoDate, PreviousVersion, UUID } from '../core/model/types';
import { tableFor, type KnitGridDb } from './db';
import { assertValid } from './repositories';

export async function getPreviousVersion<K extends EntityKind>(
  db: KnitGridDb, kind: K, id: UUID,
): Promise<PreviousVersion<K> | undefined> {
  return (await db.previousVersions.get([kind, id])) as PreviousVersion<K> | undefined;
}

export async function hasPreviousVersion(db: KnitGridDb, kind: EntityKind, id: UUID): Promise<boolean> {
  return (await db.previousVersions.get([kind, id])) !== undefined;
}

/**
 * Makes the previous version current again (with updatedAt = now) and keeps the
 * replaced current version in the slot. Works for deleted entities too.
 */
export async function restorePreviousVersion<K extends EntityKind>(
  db: KnitGridDb, kind: K, id: UUID, now: IsoDate,
): Promise<EntityByKind[K]> {
  const table = tableFor(db, kind);
  return db.transaction('rw', [table, db.previousVersions], async () => {
    const slot = await getPreviousVersion(db, kind, id);
    if (!slot) throw new Error(`No previous version for ${kind} ${id}`);
    const restored = { ...slot.data, updatedAt: now } as EntityByKind[K];
    assertValid(kind, restored);
    const current = await table.get(id);
    await table.put(restored);
    if (current) {
      await db.previousVersions.put({ kind, entityId: id, savedAt: now, data: current } as PreviousVersion);
    } else {
      await db.previousVersions.delete([kind, id]);
    }
    return restored;
  });
}
