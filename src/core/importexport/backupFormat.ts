// Backup file format (plan §5.5). Pure: works on a map of file paths to file
// contents; zipping and unzipping happen in the storage layer.
//
// knitgrid-backup-YYYYMMDD-HHMM.zip
//   manifest.json          { app, schemaVersion, exportedAt, appVersion, scope, counts }
//   yarns.json             [Yarn, ...]
//   gauges.json            [Gauge, ...]
//   folders.json           [Folder, ...]
//   charts/<id>.json       Chart, cells as base64 in "cellsBase64" (objects likewise)
//   assets/<hash>.png|jpg  reference images (file name = SHA-256 of the bytes)
//   projects/<id>.json     KnitProject, snapshot cells as "cellsBase64" (also in sides.front/back)
//
// A single chart file (charts/<id>.json) can also be imported on its own.

import { base64ToBytes, bytesToBase64 } from '../model/base64';
import { folderPath } from '../model/folders';
import { SCHEMA_VERSION } from '../model/constants';
import { checkSchemaVersion, migrateEntity, type RawEntity } from '../model/migrations';
import type { Asset, Chart, ChartSnapshot, EntityKind, Folder, Gauge, IsoDate, KnitProject, UUID, Yarn } from '../model/types';
import type { IncomingData, UnreadableItem } from './mergeImport';

export const BACKUP_APP_ID = 'knitgrid';

export interface BackupManifest {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: IsoDate;
  appVersion: string;
  scope: 'everything' | 'selected';
  counts: { yarns: number; gauges: number; folders: number; charts: number; projects: number; assets: number };
}

/** Everything a backup can contain. */
export interface BackupData {
  yarns: Yarn[];
  gauges: Gauge[];
  folders: Folder[];
  charts: Chart[];
  projects: KnitProject[];
  assets: Asset[];
}

/** path -> text (JSON files) or bytes (images). */
export type BackupFiles = Record<string, string | Uint8Array>;

export type BackupErrorCode = 'notABackup' | 'newerVersion' | 'invalidVersion' | 'damagedFile';

/** The file as a whole cannot be imported. The UI shows a translated message for `code`. */
export class BackupError extends Error {
  constructor(readonly code: BackupErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'BackupError';
  }
}

const EXT: Record<Asset['mimeType'], string> = { 'image/png': 'png', 'image/jpeg': 'jpg' };
const MIME: Record<string, Asset['mimeType']> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

/** "knitgrid-backup-20261205-0907.zip", in the device's local time. */
export function backupFileName(date: Date): string {
  return `knitgrid-backup-${stamp(date)}.zip`;
}

/**
 * Automatic backups into a folder (owner 2026-12-11) get their own name, so only
 * they are ever deleted: "knitgrid-auto-20261205-0907.zip".
 */
export function autoBackupFileName(date: Date): string {
  return `knitgrid-auto-${stamp(date)}.zip`;
}

function stamp(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}`;
}

// ---------------------------------------------------------------- selection

export interface ExportSelection {
  chartIds: UUID[];
  /** Also export knit projects whose snapshot came from a selected chart. */
  includeProjects: boolean;
}

/**
 * "Selected charts" export (BKP-01): the charts plus the yarns, gauges, folders
 * and images they reference, and optionally related projects (with their
 * yarns and gauges).
 */
export function selectForExport(all: BackupData, sel: ExportSelection): BackupData {
  const chartIds = new Set(sel.chartIds);
  const charts = all.charts.filter((c) => chartIds.has(c.id));
  const projects = sel.includeProjects
    ? all.projects.filter((p) => p.chart?.originChartId !== undefined && chartIds.has(p.chart.originChartId))
    : [];

  const yarnIds = new Set<UUID>();
  const gaugeIds = new Set<UUID>();
  const folderIds = new Set<UUID>();
  const assetIds = new Set<string>();
  for (const c of charts) {
    for (const color of c.palette) if (color.yarnId) yarnIds.add(color.yarnId);
    if (c.gauge.sourceGaugeId) gaugeIds.add(c.gauge.sourceGaugeId);
    if (c.folderId) folderIds.add(c.folderId);
    if (c.referenceImage) assetIds.add(c.referenceImage.assetId);
  }
  for (const p of projects) {
    for (const id of p.yarnIds) yarnIds.add(id);
    if (p.gaugeId) gaugeIds.add(p.gaugeId);
    if (p.gauge?.sourceGaugeId) gaugeIds.add(p.gauge.sourceGaugeId);
    if (p.chart) for (const color of p.chart.palette) if (color.yarnId) yarnIds.add(color.yarnId);
  }
  const gauges = all.gauges.filter((g) => gaugeIds.has(g.id));
  for (const g of gauges) if (g.yarnId) yarnIds.add(g.yarnId);

  return {
    yarns: all.yarns.filter((y) => yarnIds.has(y.id)),
    gauges,
    // Folders inside folders: the folders above a chart's folder come too, so the place is kept.
    folders: all.folders.filter((f) => [...folderIds].some((id) => folderPath(all.folders, id).some((p) => p.id === f.id))),
    charts,
    projects,
    assets: all.assets.filter((a) => assetIds.has(a.id)),
  };
}

// ---------------------------------------------------------------- writing

function json(value: unknown): string {
  return JSON.stringify(value, null, 1);
}

/** Chart as stored in the zip: Uint8Array cells become "cellsBase64". */
export function chartToJson(c: Chart): RawEntity {
  const { cells, objects, ...rest } = c;
  return {
    ...rest,
    cellsBase64: bytesToBase64(cells),
    objects: objects.map(({ cells: oc, ...o }) => ({ ...o, cellsBase64: bytesToBase64(oc) })),
  };
}

export function projectToJson(p: KnitProject): RawEntity {
  const snapshot = ({ cells, ...snap }: ChartSnapshot) => ({ ...snap, cellsBase64: bytesToBase64(cells) });
  const out: RawEntity = { ...p, chart: p.chart === null ? null : snapshot(p.chart) };
  // Double-sided projects (owner 2026-12-11) keep their front and back charts too.
  if (p.sides) out.sides = { ...p.sides, front: snapshot(p.sides.front), back: snapshot(p.sides.back) };
  return out;
}

export function buildBackupFiles(
  data: BackupData,
  info: { exportedAt: IsoDate; appVersion: string; scope: BackupManifest['scope'] },
): BackupFiles {
  const manifest: BackupManifest = {
    app: BACKUP_APP_ID,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: info.exportedAt,
    appVersion: info.appVersion,
    scope: info.scope,
    counts: {
      yarns: data.yarns.length, gauges: data.gauges.length, folders: data.folders.length,
      charts: data.charts.length, projects: data.projects.length, assets: data.assets.length,
    },
  };
  const files: BackupFiles = {
    'manifest.json': json(manifest),
    'yarns.json': json(data.yarns),
    'gauges.json': json(data.gauges),
    'folders.json': json(data.folders),
  };
  for (const c of data.charts) files[`charts/${c.id}.json`] = json(chartToJson(c));
  for (const p of data.projects) files[`projects/${p.id}.json`] = json(projectToJson(p));
  for (const a of data.assets) files[`assets/${a.id}.${EXT[a.mimeType]}`] = a.bytes;
  return files;
}

// ---------------------------------------------------------------- reading

/** Turns "cellsBase64" back into a Uint8Array. Bad base64 leaves `cells` out so validation reports it. */
function decodeCells(o: RawEntity, issues: UnreadableItem['issues'], path: string): RawEntity {
  const { cellsBase64, ...rest } = o;
  if (typeof cellsBase64 !== 'string') return rest;
  try {
    return { ...rest, cells: base64ToBytes(cellsBase64) };
  } catch {
    issues.push({ path, code: 'base64' });
    return rest;
  }
}

function isRecord(v: unknown): v is RawEntity {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Chart from its zip form. Returns the raw entity (validated later by the importer). */
export function chartFromJson(raw: RawEntity, issues: UnreadableItem['issues'] = []): RawEntity {
  const chart = decodeCells(raw, issues, 'cellsBase64');
  if (Array.isArray(chart.objects)) {
    chart.objects = chart.objects.map((o: unknown, i) => (isRecord(o) ? decodeCells(o, issues, `objects.${i}.cellsBase64`) : o));
  }
  return chart;
}

export function projectFromJson(raw: RawEntity, issues: UnreadableItem['issues'] = []): RawEntity {
  const out: RawEntity = isRecord(raw.chart) ? { ...raw, chart: decodeCells(raw.chart, issues, 'chart.cellsBase64') } : { ...raw };
  const sides = raw.sides;
  if (isRecord(sides)) {
    out.sides = {
      ...sides,
      front: isRecord(sides.front) ? decodeCells(sides.front, issues, 'sides.front.cellsBase64') : sides.front,
      back: isRecord(sides.back) ? decodeCells(sides.back, issues, 'sides.back.cellsBase64') : sides.back,
    };
  }
  return out;
}

export interface ParsedBackup {
  manifest: BackupManifest | null;
  incoming: IncomingData;
  /** Files or entities that could not be read at all (added to the import report). */
  unreadable: UnreadableItem[];
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

function asText(content: string | Uint8Array | undefined): string | undefined {
  return typeof content === 'string' ? content : undefined;
}

/** Migrates one raw entity; an entity that cannot be migrated is reported. */
function migrate(
  kind: EntityKind, raw: unknown, version: number, file: string, unreadable: UnreadableItem[],
  extraIssues: UnreadableItem['issues'] = [],
): unknown | null {
  if (extraIssues.length) {
    const item: UnreadableItem = { kind, file, issues: extraIssues };
    if (isRecord(raw) && typeof raw.id === 'string') item.id = raw.id;
    if (isRecord(raw) && typeof raw.name === 'string') item.name = raw.name;
    unreadable.push(item);
    return null;
  }
  if (!isRecord(raw)) return raw; // the importer's validation reports it
  const result = migrateEntity(kind, raw, version);
  return result.ok ? result.data : raw;
}

/**
 * Reads the files of a backup zip into importable data. Throws BackupError when
 * the file is not a KnitGrid backup or comes from a newer app version
 * (plan §5.5: refuse newer, migrate older).
 */
export function parseBackupFiles(files: BackupFiles): ParsedBackup {
  const manifestText = asText(files['manifest.json']);
  const manifestJson = manifestText === undefined ? undefined : parseJson(manifestText);
  if (!manifestJson?.ok || !isRecord(manifestJson.value) || manifestJson.value.app !== BACKUP_APP_ID) {
    throw new BackupError('notABackup');
  }
  const manifest = manifestJson.value as unknown as BackupManifest;
  const version = checkSchemaVersion(manifest.schemaVersion);
  if (version === 'invalid') throw new BackupError('invalidVersion');
  if (version === 'newer') throw new BackupError('newerVersion');

  const unreadable: UnreadableItem[] = [];
  const incoming: IncomingData = { yarns: [], gauges: [], folders: [], assets: [], charts: [], projects: [] };

  const readList = (file: string, kind: EntityKind, into: unknown[]) => {
    const text = asText(files[file]);
    if (text === undefined) return; // a missing list is simply empty
    const parsed = parseJson(text);
    if (!parsed.ok || !Array.isArray(parsed.value)) {
      unreadable.push({ kind: 'file', file, issues: [{ path: '', code: 'invalidJson' }] });
      return;
    }
    for (const raw of parsed.value) {
      const m = migrate(kind, raw, manifest.schemaVersion, file, unreadable);
      if (m !== null) into.push(m);
    }
  };
  readList('yarns.json', 'yarn', incoming.yarns);
  readList('gauges.json', 'gauge', incoming.gauges);
  readList('folders.json', 'folder', incoming.folders);

  for (const [path, content] of Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const chart = /^charts\/[^/]+\.json$/.test(path);
    const project = /^projects\/[^/]+\.json$/.test(path);
    const asset = /^assets\/([0-9a-f]{64})\.(png|jpe?g)$/i.exec(path);
    if (chart || project) {
      const kind = chart ? 'chart' : 'project';
      const parsed = typeof content === 'string' ? parseJson(content) : { ok: false as const };
      if (!parsed.ok || !isRecord(parsed.value)) {
        unreadable.push({ kind, file: path, issues: [{ path: '', code: 'invalidJson' }] });
        continue;
      }
      const issues: UnreadableItem['issues'] = [];
      const decoded = chart ? chartFromJson(parsed.value, issues) : projectFromJson(parsed.value, issues);
      const m = migrate(kind, decoded, manifest.schemaVersion, path, unreadable, issues);
      if (m !== null) (chart ? incoming.charts : incoming.projects).push(m);
    } else if (asset && content instanceof Uint8Array) {
      incoming.assets.push({
        id: asset[1]!.toLowerCase(),
        mimeType: MIME[asset[2]!.toLowerCase()]!,
        bytes: content,
        createdAt: manifest.exportedAt,
      } satisfies Asset);
    }
  }
  return { manifest, incoming, unreadable };
}

/**
 * Reads a single chart file (charts/<id>.json) exported from a backup, for
 * recovering one chart (plan §5.5). The chart's own schemaVersion is used.
 */
export function parseSingleChart(text: string, fileName = 'chart.json'): ParsedBackup {
  const parsed = parseJson(text);
  if (!parsed.ok || !isRecord(parsed.value) || typeof parsed.value.cellsBase64 !== 'string') {
    throw new BackupError('notABackup');
  }
  const version = checkSchemaVersion(parsed.value.schemaVersion);
  if (version === 'invalid') throw new BackupError('invalidVersion');
  if (version === 'newer') throw new BackupError('newerVersion');
  const unreadable: UnreadableItem[] = [];
  const issues: UnreadableItem['issues'] = [];
  const decoded = chartFromJson(parsed.value, issues);
  const m = migrate('chart', decoded, parsed.value.schemaVersion as number, fileName, unreadable, issues);
  return {
    manifest: null,
    incoming: { yarns: [], gauges: [], folders: [], assets: [], charts: m === null ? [] : [m], projects: [] },
    unreadable,
  };
}
