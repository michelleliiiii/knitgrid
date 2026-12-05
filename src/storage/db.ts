// IndexedDB through Dexie (plan §4.2, §5.1): one table per entity type.
// Cells and image bytes are stored natively as Uint8Array.

import { Dexie, type EntityTable, type Table } from 'dexie';
import type {
  AppSettings, Asset, Chart, EntityByKind, EntityKind, Folder, Gauge, KnitProject, PreviousVersion, Yarn,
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

  constructor(name: string = DB_NAME) {
    super(name);
    // Dexie's version numbers are independent of SCHEMA_VERSION (the data shape).
    // Only indexed fields are listed; all other fields are stored as well.
    this.version(1).stores({
      yarns: 'id, name',
      gauges: 'id, yarnId',
      folders: 'id, name',
      charts: 'id, folderId, updatedAt',
      assets: 'id',
      projects: 'id, updatedAt',
      settings: 'id',
      previousVersions: '[kind+entityId], kind',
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
  return [db.yarns, db.gauges, db.folders, db.charts, db.assets, db.projects, db.settings, db.previousVersions];
}
