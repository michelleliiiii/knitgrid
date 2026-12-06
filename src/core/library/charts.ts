// Chart list and chart actions (LIB-03, LIB-04).

import { childFolders, folderSubtree } from '../model/folders';
import type { Chart, Folder, IsoDate, KnitProject, UUID } from '../model/types';

export type ChartSort = 'date' | 'name';

/**
 * Filters by name (case-insensitive substring) and sorts: 'date' = last edited
 * first; 'name' = alphabetical using the given collator (locale-aware in the UI).
 */
export function filterAndSortCharts<T extends Pick<Chart, 'name' | 'updatedAt' | 'id'>>(
  charts: readonly T[],
  query: string,
  sort: ChartSort,
  compareNames: (a: string, b: string) => number = (a, b) => (a < b ? -1 : a > b ? 1 : 0),
): T[] {
  const q = query.trim().toLowerCase();
  const list = q ? charts.filter((c) => c.name.toLowerCase().includes(q)) : [...charts];
  return list.sort((a, b) => {
    if (sort === 'name') return compareNames(a.name, b.name) || (a.id < b.id ? -1 : 1);
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || (a.id < b.id ? -1 : 1);
  });
}

/**
 * Duplicate (LIB-04): a full independent copy with a new id, the given name
 * (the UI adds a translated "copy" suffix), derivedFromId set, fresh timestamps.
 * Placed objects get new ids too.
 */
export function duplicateChart(chart: Chart, stamp: { id: UUID; now: IsoDate }, name: string, newObjectId: () => UUID): Chart {
  return {
    ...chart,
    id: stamp.id,
    createdAt: stamp.now,
    updatedAt: stamp.now,
    name,
    derivedFromId: chart.id,
    cells: chart.cells.slice(),
    palette: chart.palette.map((c) => ({ ...c })),
    gauge: { ...chart.gauge },
    referenceImage: chart.referenceImage ? { ...chart.referenceImage } : null,
    objects: chart.objects.map((o) => ({ ...o, id: newObjectId(), cells: o.cells.slice() })),
  };
}

export function renameChart(chart: Chart, name: string, now: IsoDate): Chart {
  return { ...chart, name: name.trim(), updatedAt: now };
}

/** LIB-05 list filter: every chart, the unfiled ones, or one folder's. */
export type FolderFilter = 'all' | 'unfiled' | UUID;

/** Works for charts (folderId null = none) and projects (folderId absent = none). */
export function chartsInFolder<T extends { folderId?: UUID | null | undefined }>(charts: readonly T[], filter: FolderFilter): T[] {
  if (filter === 'all') return [...charts];
  if (filter === 'unfiled') return charts.filter((c) => (c.folderId ?? null) === null);
  return charts.filter((c) => c.folderId === filter);
}

/** LIB-05: puts a chart in a folder (null = Unfiled). Unchanged when it is already there. */
export function moveChartToFolder(chart: Chart, folderId: UUID | null, now: IsoDate): Chart {
  return chart.folderId === folderId ? chart : { ...chart, folderId, updatedAt: now };
}

/** Puts a project in a project folder (null = none; owner 2026-12-06). Unchanged when it is already there. */
export function moveProjectToFolder(p: KnitProject, folderId: UUID | null, now: IsoDate): KnitProject {
  if ((p.folderId ?? null) === folderId) return p;
  const q: KnitProject = { ...p, updatedAt: now };
  if (folderId === null) delete q.folderId;
  else q.folderId = folderId;
  return q;
}

/** Deleting a project folder moves its projects up to `to` (its parent; null = main list). Returns only the changed projects. */
export function unfileProjects(projects: readonly KnitProject[], folderId: UUID, now: IsoDate, to: UUID | null = null): KnitProject[] {
  return projects.filter((p) => p.folderId === folderId).map((p) => moveProjectToFolder(p, to, now));
}

/** LIB-05: deleting a folder moves its charts up to `to` (its parent; null = main list). Returns only the charts that changed. */
export function unfileCharts(charts: readonly Chart[], folderId: UUID, now: IsoDate, to: UUID | null = null): Chart[] {
  return charts.filter((c) => c.folderId === folderId).map((c) => ({ ...c, folderId: to, updatedAt: now }));
}

/** A folder renamed (outer spaces removed); check the name with checkFolderName first. */
export function renameFolder<F extends { name: string; updatedAt: IsoDate }>(folder: F, name: string, now: IsoDate): F {
  const trimmed = name.trim();
  return trimmed === folder.name ? folder : { ...folder, name: trimmed, updatedAt: now };
}

export interface FolderEntry<F> {
  folder: F;
  /** Charts (or projects) directly in the folder. */
  count: number;
  /** Folders directly inside it. */
  folders: number;
  /** Last edited: the newest of the folder, the folders inside it and their charts, at any level. */
  updatedAt: IsoDate;
}

/**
 * LIB-05 folder rows of the chart list (owner 2026-12-06: folders work like a
 * file system): each folder with its chart count and last-edited date, sorted
 * like the charts ('date' = last edited first, 'name' = alphabetical).
 */
export function folderEntries<F extends Pick<Folder, 'id' | 'name' | 'updatedAt' | 'scope' | 'parentId'>>(
  folders: readonly F[],
  charts: readonly { folderId?: UUID | null | undefined; updatedAt: IsoDate }[],
  sort: ChartSort,
  compareNames: (a: string, b: string) => number = (a, b) => (a < b ? -1 : a > b ? 1 : 0),
  /** Every folder of the list (folders inside folders); defaults to `folders`. */
  all: readonly F[] = folders,
): FolderEntry<F>[] {
  const byId = new Map(all.map((f) => [f.id, f]));
  const entries = folders.map((folder) => {
    const tree = folderSubtree(all, folder.id);
    let count = 0, latest = folder.updatedAt;
    for (const id of tree) {
      const f = byId.get(id);
      if (f && Date.parse(f.updatedAt) > Date.parse(latest)) latest = f.updatedAt;
    }
    for (const c of charts) {
      if (!c.folderId || !tree.has(c.folderId)) continue;
      if (c.folderId === folder.id) count++;
      if (Date.parse(c.updatedAt) > Date.parse(latest)) latest = c.updatedAt;
    }
    return { folder, count, folders: childFolders(all, folder.id).length, updatedAt: latest };
  });
  return entries.sort((a, b) => {
    if (sort === 'name') return compareNames(a.folder.name, b.folder.name) || (a.folder.id < b.folder.id ? -1 : 1);
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || (a.folder.id < b.folder.id ? -1 : 1);
  });
}
