// Backup zip export and import (BKP-01, BKP-02) using fflate.
// The format itself (file layout, base64 cells, migration) is in
// core/importexport/backupFormat.ts; this file only zips, unzips and talks to
// the database.

import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import {
  BackupError, backupFileName, buildBackupFiles, parseBackupFiles, parseSingleChart, selectForExport,
  type BackupData, type BackupFiles, type ExportSelection, type ParsedBackup,
} from '../core/importexport/backupFormat';
import type { ImportReport } from '../core/importexport/mergeImport';
import type { IsoDate } from '../core/model/types';
import type { KnitGridDb } from './db';
import { importIntoDb } from './importer';

export interface ExportOptions {
  /** Omit for "Everything" (the default). */
  selection?: ExportSelection;
  now: Date;
  appVersion: string;
}

export interface ExportedBackup {
  fileName: string;
  bytes: Uint8Array;
  mimeType: 'application/zip';
}

async function readAll(db: KnitGridDb): Promise<BackupData> {
  return db.transaction('r', [db.yarns, db.gauges, db.folders, db.charts, db.projects, db.assets], async () => ({
    yarns: await db.yarns.toArray(),
    gauges: await db.gauges.toArray(),
    folders: await db.folders.toArray(),
    charts: await db.charts.toArray(),
    projects: await db.projects.toArray(),
    assets: await db.assets.toArray(),
  }));
}

/** Zips text files with compression; images are stored as-is (already compressed). */
export function zipFiles(files: BackupFiles): Uint8Array {
  const input: Zippable = {};
  for (const [path, content] of Object.entries(files)) {
    input[path] = typeof content === 'string' ? [strToU8(content), { level: 6 }] : [content, { level: 0 }];
  }
  return zipSync(input);
}

/** Unzips a backup; .json files become text, everything else stays bytes. */
export function unzipFiles(bytes: Uint8Array): BackupFiles {
  let raw: Record<string, Uint8Array>;
  try {
    raw = unzipSync(bytes);
  } catch {
    throw new BackupError('damagedFile');
  }
  const files: BackupFiles = {};
  for (const [path, content] of Object.entries(raw)) {
    if (path.endsWith('/')) continue; // folder entries
    files[path] = path.endsWith('.json') ? strFromU8(content) : content;
  }
  return files;
}

/** Builds the backup zip: everything, or the selected charts and what they use. */
export async function exportBackup(db: KnitGridDb, opts: ExportOptions): Promise<ExportedBackup> {
  const all = await readAll(db);
  const data = opts.selection ? selectForExport(all, opts.selection) : all;
  const files = buildBackupFiles(data, {
    exportedAt: opts.now.toISOString(),
    appVersion: opts.appVersion,
    scope: opts.selection ? 'selected' : 'everything',
  });
  return { fileName: backupFileName(opts.now), bytes: zipFiles(files), mimeType: 'application/zip' };
}

function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** Reads a picked file: a backup zip, or a single chart JSON file. Throws BackupError if neither. */
export function readBackupFile(fileName: string, bytes: Uint8Array): ParsedBackup {
  if (isZip(bytes)) return parseBackupFiles(unzipFiles(bytes));
  if (fileName.toLowerCase().endsWith('.json')) return parseSingleChart(strFromU8(bytes), fileName);
  throw new BackupError('notABackup');
}

/**
 * Imports a picked file into the database (plan §5.6): atomic, no duplicates.
 * Parse problems are added to the report's unreadable list.
 */
export async function importBackupFile(
  db: KnitGridDb, fileName: string, bytes: Uint8Array, now: IsoDate,
): Promise<ImportReport> {
  const parsed = readBackupFile(fileName, bytes);
  const report = await importIntoDb(db, parsed.incoming, now);
  report.unreadable.unshift(...parsed.unreadable);
  return report;
}
