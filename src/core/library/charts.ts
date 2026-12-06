// Chart list and chart actions (LIB-03, LIB-04).

import type { Chart, IsoDate, UUID } from '../model/types';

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

export function chartsInFolder<T extends Pick<Chart, 'folderId'>>(charts: readonly T[], filter: FolderFilter): T[] {
  if (filter === 'all') return [...charts];
  if (filter === 'unfiled') return charts.filter((c) => c.folderId === null);
  return charts.filter((c) => c.folderId === filter);
}

/** LIB-05: puts a chart in a folder (null = Unfiled). Unchanged when it is already there. */
export function moveChartToFolder(chart: Chart, folderId: UUID | null, now: IsoDate): Chart {
  return chart.folderId === folderId ? chart : { ...chart, folderId, updatedAt: now };
}

/** LIB-05: deleting a folder sends its charts back to Unfiled. Returns only the charts that changed. */
export function unfileCharts(charts: readonly Chart[], folderId: UUID, now: IsoDate): Chart[] {
  return charts.filter((c) => c.folderId === folderId).map((c) => ({ ...c, folderId: null, updatedAt: now }));
}

/** A folder renamed (outer spaces removed); check the name with checkFolderName first. */
export function renameFolder<F extends { name: string; updatedAt: IsoDate }>(folder: F, name: string, now: IsoDate): F {
  const trimmed = name.trim();
  return trimmed === folder.name ? folder : { ...folder, name: trimmed, updatedAt: now };
}
