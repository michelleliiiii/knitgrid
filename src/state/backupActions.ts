// Backup, import and restore actions (BKP-01 to BKP-03). Each one updates the
// library in memory afterwards, and records backups and changes for the
// reminder (BKP-04).

import type { ExportSelection } from '../core/importexport/backupFormat';
import type { ImportReport } from '../core/importexport/mergeImport';
import type { EntityKind, UUID } from '../core/model/types';
import { exportBackup, importBackupFile, type ExportedBackup } from '../storage/backup';
import { mergeDuplicateInDb } from '../storage/importer';
import { hasPreviousVersion, restorePreviousVersion } from '../storage/previousVersions';
import { getDb } from './db';
import { nowIso } from './ids';
import { useLibrary } from './libraryStore';
import { useSettings } from './settingsStore';

export function makeBackup(selection?: ExportSelection): Promise<ExportedBackup> {
  return exportBackup(getDb(), {
    now: new Date(),
    appVersion: __APP_VERSION__,
    ...(selection ? { selection } : {}),
  });
}

/**
 * Call after the backup file was shared, downloaded or saved into the backup
 * folder. Only full backups count for the reminder. `at`: when the backup was
 * read (default now).
 */
export async function markBackedUp(at: string = nowIso()): Promise<void> {
  await useSettings.getState().update({ lastBackupAt: at });
}

export async function importFile(fileName: string, bytes: Uint8Array): Promise<ImportReport> {
  const report = await importBackupFile(getDb(), fileName, bytes, nowIso());
  await useLibrary.getState().load();
  const changedSomething = report.added.length + report.updated.length + report.assets.added > 0;
  if (changedSomething) await useSettings.getState().markChanged();
  return report;
}

export async function mergeDuplicate(kind: 'yarn' | 'project', keepId: UUID, dropId: UUID): Promise<void> {
  await mergeDuplicateInDb(getDb(), kind, keepId, dropId, nowIso());
  await useLibrary.getState().load();
  await useSettings.getState().markChanged();
}

export function hasPrevious(kind: EntityKind, id: UUID): Promise<boolean> {
  return hasPreviousVersion(getDb(), kind, id);
}

export async function restorePrevious(kind: EntityKind, id: UUID): Promise<void> {
  await restorePreviousVersion(getDb(), kind, id, nowIso());
  await useLibrary.getState().load();
  await useSettings.getState().markChanged();
}
