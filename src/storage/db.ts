// IndexedDB through Dexie (plan §4.2, §5.1): one table per entity type.
// Cells and image bytes are stored natively as Uint8Array.

import { Dexie, type EntityTable, type Table, type Transaction } from 'dexie';
import { migrateEntity, type RawEntity } from '../core/model/migrations';
import type {
  AppSettings, Asset, Chart, EntityByKind, EntityKind, Folder, Gauge, KnitProject, PreviousVersion, TrashEntry, TrashKind, Yarn,
} from '../core/model/types';

export const DB_NAME = 'knitgrid';

/** The settings table holds a single record with this id. */
export const SETTINGS_ID = 'app';
export type SettingsRecord = AppSettings & { id: typeof SETTINGS_ID };

export class KnitGridDb extends Dexie {
  yarns!: EntityTable<Yarn, 'id'>;
  gauges!: EntityTable<Gauge, 'id'>;
  folders!: EntityTable<Folder, 'id'>;
  charts!: EntityTable<Chart, 'id'>;
  assets!: EntityTable<Asset, 'id'>;
  projects!: EntityTable<KnitProject, 'id'>;
  settings!: EntityTable<SettingsRecord, 'id'>;
  /** One slot per entity: primary key [kind+entityId] (plan §5.6, BKP-03). */
  previousVersions!: Table<PreviousVersion, [EntityKind, string]>;
  /** Recently deleted bin (owner 2026-12-06): primary key [kind+entityId]. Not in backups. */
  trash!: Table<TrashEntry, [TrashKind, string]>;
  /**
   * What belongs to this device only (owner 2026-12-11): the backup folder chosen
   * on a computer. Not in backups and kept by "Delete all data".
   */
  device!: Table<DeviceRecord, string>;

  constructor(name: string = DB_NAME) {
    super(name);
    // Dexie's version numbers are independent of SCHEMA_VERSION (the data shape).
    // Only indexed fields are listed; all other fields are stored as well.
    this.version(1).stores(STORES);
    // Data shape 1 -> 2 (yarns with several colors, owner 2026-12-06): migrate what is stored.
    this.version(2).stores(STORES_V2).upgrade((tx) => upgradeData(tx, 1));
    // The Recently deleted bin (owner 2026-12-06): a new table, no data change.
    this.version(3).stores(STORES);
    // The backup folder of this device (owner 2026-12-11): a new table, no data change.
    this.version(4).stores(STORES_V4);
  }
}

const STORES_V2 = {
  yarns: 'id, name',
  gauges: 'id, yarnId',
  folders: 'id, name',
  charts: 'id, folderId, updatedAt',
  assets: 'id',
  projects: 'id, updatedAt',
  settings: 'id',
  previousVersions: '[kind+entityId], kind',
};

const STORES = { ...STORES_V2, trash: '[kind+entityId], kind, deletedAt' };
const STORES_V4 = { ...STORES, device: 'key' };

/** One device setting; `value` may hold browser objects (a folder handle). */
export interface DeviceRecord {
  key: string;
  value: unknown;
}

/** Runs the core migrations (core/model/migrations) over every stored entity and previous version. */
async function upgradeData(tx: Transaction, from: number): Promise<void> {
  const step = (kind: EntityKind, value: RawEntity): RawEntity => {
    const r = migrateEntity(kind, value, from);
    return r.ok ? r.data : value;
  };
  const tables: [string, EntityKind][] = [['yarns', 'yarn'], ['charts', 'chart'], ['projects', 'project']];
  for (const [table, kind] of tables) {
    await tx.table(table).toCollection().modify((value: RawEntity, ref: { value: RawEntity }) => { ref.value = step(kind, value); });
  }
  // Previous versions and (from Dexie version 3) the bin hold entities too.
  for (const table of ['previousVersions', 'trash']) {
    if (!tx.storeNames.includes(table)) continue;
    await tx.table(table).toCollection().modify((v: { kind: EntityKind; data: RawEntity }) => {
      v.data = step(v.kind, v.data);
    });
  }
}

/** Table holding each entity kind. */
export function tableFor<K extends EntityKind>(db: KnitGridDb, kind: K) {
  const tables = {
    yarn: db.yarns, gauge: db.gauges, folder: db.folders, chart: db.charts, project: db.projects,
  };
  return tables[kind] as unknown as Table<EntityByKind[K], string>;
}

/** Every table, for transactions that touch all data (import, delete all). */
export function allTables(db: KnitGridDb) {
  return [db.yarns, db.gauges, db.folders, db.charts, db.assets, db.projects, db.settings, db.previousVersions, db.trash];
}
