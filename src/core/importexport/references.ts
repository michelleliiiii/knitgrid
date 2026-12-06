// Rewriting the ids an entity refers to (plan §5.6 step 2). All functions
// return new objects and never mutate their input.

import type {
  Chart, ChartSnapshot, EntityByKind, EntityKind, Folder, Gauge, GaugeSnapshot, KnitProject, PaletteColor, UUID,
} from '../model/types';

/** Kinds that other entities refer to. */
export type RefKind = 'yarn' | 'gauge' | 'folder' | 'chart';

/**
 * incoming id -> final local id, per kind. Ids not in a map stay unchanged.
 * yarnColor: incoming yarn color id -> the local yarn's color with the same hex,
 * for yarns merged into a local yarn (schema 2).
 */
export type Remap = Record<RefKind | 'yarnColor', Map<UUID, UUID>>;

export function emptyRemap(): Remap {
  return { yarn: new Map(), gauge: new Map(), folder: new Map(), chart: new Map(), yarnColor: new Map() };
}

function map(remap: Remap, kind: RefKind | 'yarnColor', id: UUID): UUID {
  return remap[kind].get(id) ?? id;
}

function palette(remap: Remap, colors: PaletteColor[]): PaletteColor[] {
  return colors.map((c) => {
    if (c.yarnId === undefined) return c;
    const out: PaletteColor = { ...c, yarnId: map(remap, 'yarn', c.yarnId) };
    if (c.yarnColorId !== undefined) out.yarnColorId = map(remap, 'yarnColor', c.yarnColorId);
    return out;
  });
}

function gaugeSnapshot(remap: Remap, g: GaugeSnapshot): GaugeSnapshot {
  return g.sourceGaugeId === undefined ? g : { ...g, sourceGaugeId: map(remap, 'gauge', g.sourceGaugeId) };
}

function snapshot(remap: Remap, s: ChartSnapshot): ChartSnapshot {
  const out: ChartSnapshot = { ...s, palette: palette(remap, s.palette), gauge: gaugeSnapshot(remap, s.gauge) };
  if (s.originChartId !== undefined) out.originChartId = map(remap, 'chart', s.originChartId);
  return out;
}

export function rewriteGauge(g: Gauge, remap: Remap): Gauge {
  return g.yarnId === null ? g : { ...g, yarnId: map(remap, 'yarn', g.yarnId) };
}

export function rewriteChart(c: Chart, remap: Remap): Chart {
  const out: Chart = {
    ...c,
    folderId: c.folderId === null ? null : map(remap, 'folder', c.folderId),
    palette: palette(remap, c.palette),
    gauge: gaugeSnapshot(remap, c.gauge),
    objects: c.objects.map((o) =>
      o.sourceChartId === undefined ? o : { ...o, sourceChartId: map(remap, 'chart', o.sourceChartId) },
    ),
  };
  if (c.derivedFromId !== undefined) out.derivedFromId = map(remap, 'chart', c.derivedFromId);
  return out;
}

export function rewriteProject(p: KnitProject, remap: Remap): KnitProject {
  const yarnIds: UUID[] = [];
  for (const id of p.yarnIds) {
    const m = map(remap, 'yarn', id);
    if (!yarnIds.includes(m)) yarnIds.push(m); // two yarns merged into one -> list it once
  }
  const out: KnitProject = {
    ...p,
    chart: p.chart === null ? null : snapshot(remap, p.chart),
    yarnIds,
    gaugeId: p.gaugeId === null ? null : map(remap, 'gauge', p.gaugeId),
  };
  if (p.gauge !== undefined) out.gauge = gaugeSnapshot(remap, p.gauge);
  if (p.folderId !== undefined) out.folderId = map(remap, 'folder', p.folderId);
  if (p.yarnColorIds !== undefined) out.yarnColorIds = [...new Set(p.yarnColorIds.map((id) => map(remap, 'yarnColor', id)))];
  return out;
}

export function rewriteReferences<K extends EntityKind>(kind: K, e: EntityByKind[K], remap: Remap): EntityByKind[K] {
  switch (kind) {
    case 'gauge': return rewriteGauge(e as Gauge, remap) as EntityByKind[K];
    case 'chart': return rewriteChart(e as Chart, remap) as EntityByKind[K];
    case 'project': return rewriteProject(e as KnitProject, remap) as EntityByKind[K];
    case 'folder': {
      const f = e as Folder;
      return (f.parentId === undefined ? f : { ...f, parentId: map(remap, 'folder', f.parentId) }) as EntityByKind[K];
    }
    default: return e; // yarns refer to nothing
  }
}
