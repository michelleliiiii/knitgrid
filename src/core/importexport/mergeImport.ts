// Import and duplicate handling (plan §5.6, D-25, with the agreed changes).
//
// mergeImport is pure: it receives the incoming entities (already read from the
// zip and migrated) and the current local data, and returns an ImportPlan: the
// records to write, the previous versions to keep, and a report. The storage
// layer applies the plan in ONE database transaction, so an import either
// completes or changes nothing.
//
// For each incoming entity, in dependency order (yarns, gauges, folders,
// assets, charts, projects), after rewriting its references:
//  (a) Same id exists locally: compare ALL content. Identical -> skipped.
//      Different -> the later updatedAt wins; the loser goes to the
//      previous-version slot. Equal timestamps keep the local version.
//  (b) Another id has the same narrow fingerprint -> it is the same entity:
//      remap incoming id -> local id, create nothing ("merged").
//  (c) Near-match (yarn: same name + color; project: same name + snapshot) ->
//      create it and list it as a possible duplicate.
//  (d) Otherwise create it with its own id.
// lastOpenedAt is never compared; when two copies meet, the later one is kept.

import { isFolderNameTaken, parentsFirst, uniqueFolderName } from '../model/folders';
import { isAssetId, isIsoDate } from '../model/ids';
import type {
  Asset, Base, Chart, EntityByKind, EntityKind, Folder, Gauge, IsoDate, KnitProject, PreviousVersion, UUID, Yarn,
} from '../model/types';
import {
  validateChart, validateFolder, validateGauge, validateKnitProject, validateYarn, type ValidationIssue,
} from '../model/validate';
import { contentKey, fingerprint, nearMatchKey } from './fingerprint';
import { emptyRemap, rewriteReferences, type Remap, type RefKind } from './references';
import { sha256Hex } from './sha256';

/** Order matters: references are resolved before the entities that use them. */
export const IMPORT_ORDER = ['yarn', 'gauge', 'folder', 'chart', 'project'] as const satisfies readonly EntityKind[];

export interface IncomingData {
  yarns: unknown[];
  gauges: unknown[];
  folders: unknown[];
  assets: unknown[];
  charts: unknown[];
  projects: unknown[];
}

export interface LocalData {
  yarns: Yarn[];
  gauges: Gauge[];
  folders: Folder[];
  /** Ids (content hashes) of the assets already stored. */
  assetIds: Iterable<string>;
  charts: Chart[];
  projects: KnitProject[];
}

export interface ImportOptions {
  /** Timestamp for previous-version records. */
  now: IsoDate;
}

export interface ReportItem {
  kind: EntityKind;
  id: UUID;
  name?: string;
}

/** Something in the backup that could not be read. `file` is its path in the zip, when known. */
export interface UnreadableItem {
  kind: EntityKind | 'asset' | 'file';
  id?: string;
  name?: string;
  file?: string;
  issues: ValidationIssue[];
}

export interface ImportReport {
  /** New entities created. */
  added: ReportItem[];
  /** Same id, incoming was newer: replaced; the local version was kept as previous version. */
  updated: ReportItem[];
  /** Same id, local was newer (or equal time): kept; the incoming version was kept as previous version. */
  keptLocal: ReportItem[];
  /** Same id, identical content. */
  skipped: ReportItem[];
  /** Different id, identical fingerprint: treated as the existing entity. */
  merged: (ReportItem & { localId: UUID })[];
  /** Created, but looks like an existing entity; the UI offers a one-tap Merge. */
  possibleDuplicates: (ReportItem & { existingId: UUID })[];
  /** Could not be read; nothing was written for these. */
  unreadable: UnreadableItem[];
  assets: { added: number; skipped: number };
  /** Imported folders renamed because another folder already had that exact name. */
  renamed: { kind: 'folder'; id: UUID; from: string; to: string }[];
}

export interface ImportPlan {
  /** Records to write (insert or replace), per kind. */
  put: { [K in EntityKind]: EntityByKind[K][] };
  assets: Asset[];
  /** At most one per entity id. */
  previousVersions: PreviousVersion[];
  remap: Remap;
  report: ImportReport;
}

const VALIDATORS: { [K in EntityKind]: (v: unknown) => ValidationIssue[] } = {
  yarn: validateYarn,
  gauge: validateGauge,
  folder: validateFolder,
  chart: validateChart,
  project: validateKnitProject,
};

const INCOMING_KEY: { [K in EntityKind]: keyof Omit<IncomingData, 'assets'> } = {
  yarn: 'yarns', gauge: 'gauges', folder: 'folders', chart: 'charts', project: 'projects',
};

function time(iso: IsoDate): number {
  return Date.parse(iso);
}

/** The later of two optional timestamps. */
export function laterOf(a: IsoDate | undefined, b: IsoDate | undefined): IsoDate | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return time(b) > time(a) ? b : a;
}

function nameOf(e: object): string | undefined {
  const n = (e as { name?: unknown }).name;
  return typeof n === 'string' ? n : undefined;
}

function item(kind: EntityKind, e: Base): ReportItem {
  const name = nameOf(e);
  return name === undefined ? { kind, id: e.id } : { kind, id: e.id, name };
}

/** Working view of one kind: local entities plus everything written so far in this import. */
class KindState<K extends EntityKind> {
  readonly byId = new Map<UUID, EntityByKind[K]>();
  private readonly fpToId = new Map<string, UUID>();
  private readonly idToFp = new Map<UUID, string>();
  private readonly near = new Map<string, UUID>();

  constructor(private readonly kind: K, entities: EntityByKind[K][]) {
    for (const e of entities) this.add(e);
  }

  add(e: EntityByKind[K]) {
    this.byId.set(e.id, e);
    const fp = fingerprint(this.kind, e);
    this.idToFp.set(e.id, fp);
    if (!this.fpToId.has(fp)) this.fpToId.set(fp, e.id);
    const nk = nearMatchKey(this.kind, e);
    if (nk !== null && !this.near.has(nk)) this.near.set(nk, e.id);
  }

  replace(e: EntityByKind[K]) {
    const oldFp = this.idToFp.get(e.id);
    if (oldFp !== undefined && this.fpToId.get(oldFp) === e.id) this.fpToId.delete(oldFp);
    for (const [k, id] of this.near) if (id === e.id) this.near.delete(k);
    this.add(e);
  }

  matchFingerprint(e: EntityByKind[K]): UUID | undefined {
    return this.fpToId.get(fingerprint(this.kind, e));
  }

  matchNear(e: EntityByKind[K]): UUID | undefined {
    const nk = nearMatchKey(this.kind, e);
    return nk === null ? undefined : this.near.get(nk);
  }
}

/** Copy of `e` with lastOpenedAt set to `at` (only projects have it). */
function withLastOpened<T extends object>(e: T, at: IsoDate | undefined): T {
  if (at === undefined || (e as { lastOpenedAt?: IsoDate }).lastOpenedAt === at) return e;
  return { ...e, lastOpenedAt: at };
}

function lastOpened(e: object): IsoDate | undefined {
  return (e as { lastOpenedAt?: IsoDate }).lastOpenedAt;
}

export function mergeImport(incoming: IncomingData, local: LocalData, opts: ImportOptions): ImportPlan {
  const remap = emptyRemap();
  const report: ImportReport = {
    added: [], updated: [], keptLocal: [], skipped: [], merged: [], possibleDuplicates: [], unreadable: [],
    assets: { added: 0, skipped: 0 }, renamed: [],
  };
  const put = new Map<EntityKind, Map<UUID, Base>>(IMPORT_ORDER.map((k) => [k, new Map()]));
  const previous = new Map<string, PreviousVersion>();
  const assets: Asset[] = [];

  const localByKind: { [K in EntityKind]: EntityByKind[K][] } = {
    yarn: local.yarns, gauge: local.gauges, folder: local.folders, chart: local.charts, project: local.projects,
  };

  const processKind = <K extends EntityKind>(kind: K) => {
    const state = new KindState(kind, localByKind[kind]);
    const written = put.get(kind)!;
    const keepPrevious = (e: EntityByKind[K]) =>
      previous.set(`${kind}:${e.id}`, { kind, entityId: e.id, savedAt: opts.now, data: e } as PreviousVersion);
    const write = (e: EntityByKind[K], isNew: boolean) => {
      written.set(e.id, e);
      if (isNew) state.add(e); else state.replace(e);
    };

    // Folders inside folders: parents first, so a child's parentId is already remapped.
    const list = kind === 'folder' ? parentsFirst(incoming.folders) : incoming[INCOMING_KEY[kind]];
    for (const raw of list) {
      const issues = VALIDATORS[kind](raw);
      if (issues.length) {
        const r = raw as { id?: unknown; name?: unknown } | null;
        const entry: UnreadableItem = { kind, issues };
        if (typeof r?.id === 'string') entry.id = r.id;
        if (typeof r?.name === 'string') entry.name = r.name;
        report.unreadable.push(entry);
        continue;
      }
      const e = rewriteReferences(kind, raw as EntityByKind[K], remap);

      // (a) Same id exists.
      const existing = state.byId.get(e.id);
      if (existing) {
        const opened = laterOf(lastOpened(existing), lastOpened(e));
        if (contentKey(existing) === contentKey(e)) {
          report.skipped.push(item(kind, existing));
          const merged = withLastOpened(existing, opened);
          if (merged !== existing) write(merged, false);
        } else if (time(e.updatedAt) > time(existing.updatedAt)) {
          keepPrevious(existing);
          let winner = withLastOpened(e, opened);
          if (kind === 'folder') winner = renameIfTaken(winner as Folder, state.byId as Map<UUID, Folder>, report, opts.now) as typeof winner;
          write(winner, false);
          report.updated.push(item(kind, winner));
        } else {
          keepPrevious(e);
          report.keptLocal.push(item(kind, existing));
          const merged = withLastOpened(existing, opened);
          if (merged !== existing) write(merged, false);
        }
        continue;
      }

      // (b) Identical content under another id.
      const sameId = state.matchFingerprint(e);
      if (sameId !== undefined) {
        if (kind !== 'project') remap[kind as RefKind].set(e.id, sameId);
        const target = state.byId.get(sameId)!;
        // Same yarn: its colors match the local yarn's colors by hex (the fingerprint compares hexes).
        if (kind === 'yarn') {
          for (const c of (e as Yarn).colors) {
            const local = (target as Yarn).colors.find((x) => x.hex.toUpperCase() === c.hex.toUpperCase());
            if (local) remap.yarnColor.set(c.id, local.id);
          }
        }
        report.merged.push({ ...item(kind, e), localId: sameId });
        const merged = withLastOpened(target, laterOf(lastOpened(target), lastOpened(e)));
        if (merged !== target) write(merged, false);
        continue;
      }

      // (c) + (d) Create it. Its id is free here: every same-id case was handled in (a).
      const near = state.matchNear(e);
      write(e, true);
      report.added.push(item(kind, e));
      if (near !== undefined) report.possibleDuplicates.push({ ...item(kind, e), existingId: near });
    }
  };

  processKind('yarn');
  processKind('gauge');
  processKind('folder');

  // Assets: the id is the SHA-256 of the bytes, so identical images are one asset.
  const haveAssets = new Set(local.assetIds);
  for (const raw of incoming.assets) {
    const issues = assetIssues(raw);
    if (issues.length) {
      const id = (raw as { id?: unknown } | null)?.id;
      report.unreadable.push(typeof id === 'string' ? { kind: 'asset', id, issues } : { kind: 'asset', issues });
      continue;
    }
    const a = raw as Asset;
    if (haveAssets.has(a.id)) { report.assets.skipped++; continue; }
    haveAssets.add(a.id);
    assets.push(a);
    report.assets.added++;
  }

  processKind('chart');
  processKind('project');

  const putOut = {} as ImportPlan['put'];
  for (const k of IMPORT_ORDER) (putOut as Record<EntityKind, Base[]>)[k] = [...put.get(k)!.values()];
  return { put: putOut, assets, previousVersions: [...previous.values()], remap, report };
}

/**
 * Folder names must be unique (owner decision). Only an imported rename of an
 * existing folder can clash (an exact name match under another id is merged
 * in (b)), so the incoming folder is renamed "Name (2)" and the report says so.
 */
function renameIfTaken(f: Folder, folders: Map<UUID, Folder>, report: ImportReport, now: IsoDate): Folder {
  // Names are unique among siblings: same list (scope) and same parent folder.
  const others = [...folders.values()].filter((o) => o.id !== f.id && o.scope === f.scope && o.parentId === f.parentId);
  if (!isFolderNameTaken(f.name, others)) return f;
  const name = uniqueFolderName(f.name, others);
  report.renamed.push({ kind: 'folder', id: f.id, from: f.name, to: name });
  return { ...f, name, updatedAt: now };
}

function assetIssues(v: unknown): ValidationIssue[] {
  if (typeof v !== 'object' || v === null) return [{ path: '', code: 'notObject' }];
  const a = v as Record<string, unknown>;
  const issues: ValidationIssue[] = [];
  if (!isAssetId(a.id)) issues.push({ path: 'id', code: a.id === undefined ? 'required' : 'type' });
  if (a.mimeType !== 'image/png' && a.mimeType !== 'image/jpeg') issues.push({ path: 'mimeType', code: 'enum' });
  if (!(a.bytes instanceof Uint8Array)) issues.push({ path: 'bytes', code: a.bytes === undefined ? 'required' : 'type' });
  if (!isIsoDate(a.createdAt)) issues.push({ path: 'createdAt', code: a.createdAt === undefined ? 'required' : 'date' });
  if (!issues.length && sha256Hex(a.bytes as Uint8Array) !== a.id) issues.push({ path: 'bytes', code: 'hashMismatch' });
  return issues;
}
