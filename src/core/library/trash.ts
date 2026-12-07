// Recently deleted bin (owner 2026-12-06): deleted charts, projects, yarns and
// gauges are kept for TRASH_DAYS days, then removed for good. Restoring a yarn
// or gauge links it again to what used it, where that still fits.

import type {
  Chart, Folder, Gauge, GaugeSnapshot, IsoDate, KnitProject, PaletteColor, TrashColorLink, TrashEntry, TrashLinks, UUID, Yarn,
} from '../model/types';

export const TRASH_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** When the entry is removed for good. */
export function trashExpiresAt(e: Pick<TrashEntry, 'deletedAt'>, days = TRASH_DAYS): number {
  return Date.parse(e.deletedAt) + days * DAY_MS;
}

export function isTrashExpired(e: Pick<TrashEntry, 'deletedAt'>, now: IsoDate, days = TRASH_DAYS): boolean {
  return Date.parse(now) >= trashExpiresAt(e, days);
}

/** Whole days left (at least 1 while it is still in the bin). */
export function trashDaysLeft(e: Pick<TrashEntry, 'deletedAt'>, now: IsoDate, days = TRASH_DAYS): number {
  return Math.max(1, Math.ceil((trashExpiresAt(e, days) - Date.parse(now)) / DAY_MS));
}

/** The name shown in the bin. */
export function trashName(e: TrashEntry): string {
  if (e.kind === 'gauge') {
    const g = e.data as Gauge;
    return `${g.stitchesPer10cm} × ${g.rowsPer10cm}${g.needleSize ? ` · ${g.needleSize}` : ''}`;
  }
  return (e.data as Chart | KnitProject | Yarn).name;
}

/** Newest first. */
export function sortTrash<E extends Pick<TrashEntry, 'deletedAt' | 'entityId'>>(entries: readonly E[]): E[] {
  return [...entries].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt) || (a.entityId < b.entityId ? -1 : 1));
}

// ------------------------------------------------------------------ yarn links

const colorLinks = (palette: readonly PaletteColor[], yarnId: UUID): TrashColorLink[] =>
  palette.filter((c) => c.yarnId === yarnId).map((c) => ({ paletteId: c.id, hex: c.hex, ...(c.yarnColorId ? { yarnColorId: c.yarnColorId } : {}) }));

/** What links to a yarn, recorded before it is unlinked and deleted. */
export function yarnLinks(yarn: Yarn, data: { gauges: readonly Gauge[]; charts: readonly Chart[]; projects: readonly KnitProject[] }): TrashLinks {
  const colorIds = new Set(yarn.colors.map((c) => c.id));
  const links: TrashLinks = {};
  const charts = data.charts.map((c) => ({ id: c.id, colors: colorLinks(c.palette, yarn.id) })).filter((c) => c.colors.length);
  if (charts.length) links.charts = charts;
  const gauges = data.gauges.filter((g) => g.yarnId === yarn.id).map((g) => g.id);
  if (gauges.length) links.gauges = gauges;
  const projects = data.projects.flatMap((p) => {
    const yarnListed = p.yarnIds.includes(yarn.id);
    const colors = p.chart ? colorLinks(p.chart.palette, yarn.id) : [];
    const chosen = (p.yarnColorIds ?? []).filter((id) => colorIds.has(id));
    if (!yarnListed && !colors.length && !chosen.length) return [];
    return [{ id: p.id, ...(yarnListed ? { yarn: true } : {}), ...(colors.length ? { colors } : {}), ...(chosen.length ? { yarnColorIds: chosen } : {}) }];
  });
  if (projects.length) links.projects = projects;
  return links;
}

/** Links a palette again where the color is still there, unchanged and unlinked. */
function relinkPalette(palette: PaletteColor[], yarn: Yarn, colors: readonly TrashColorLink[]): PaletteColor[] | null {
  let changed = false;
  const out = palette.map((c) => {
    const l = colors.find((x) => x.paletteId === c.id);
    if (!l || c.yarnId || c.hex.toUpperCase() !== l.hex.toUpperCase()) return c;
    changed = true;
    const colorStill = l.yarnColorId && yarn.colors.some((y) => y.id === l.yarnColorId);
    return { ...c, yarnId: yarn.id, ...(colorStill ? { yarnColorId: l.yarnColorId! } : {}) };
  });
  return changed ? out : null;
}

/** Restoring a yarn: what to save so the things that used it link to it again. */
export function relinkYarn(
  yarn: Yarn, links: TrashLinks | undefined,
  data: { gauges: readonly Gauge[]; charts: readonly Chart[]; projects: readonly KnitProject[] }, now: IsoDate,
): { gauges: Gauge[]; charts: Chart[]; projects: KnitProject[] } {
  const out = { gauges: [] as Gauge[], charts: [] as Chart[], projects: [] as KnitProject[] };
  if (!links) return out;
  for (const id of links.gauges ?? []) {
    const g = data.gauges.find((x) => x.id === id);
    if (g && g.yarnId === null) out.gauges.push({ ...g, yarnId: yarn.id, updatedAt: now });
  }
  for (const l of links.charts ?? []) {
    const c = data.charts.find((x) => x.id === l.id);
    const palette = c ? relinkPalette(c.palette, yarn, l.colors) : null;
    if (c && palette) out.charts.push({ ...c, palette, updatedAt: now });
  }
  for (const l of links.projects ?? []) {
    const p = data.projects.find((x) => x.id === l.id);
    if (!p) continue;
    let q = p;
    if (l.yarn && !q.yarnIds.includes(yarn.id)) q = { ...q, yarnIds: [...q.yarnIds, yarn.id] };
    const palette = q.chart && l.colors ? relinkPalette(q.chart.palette, yarn, l.colors) : null;
    if (q.chart && palette) q = { ...q, chart: { ...q.chart, palette } };
    const chosen = (l.yarnColorIds ?? []).filter((id) => yarn.colors.some((c) => c.id === id) && !(q.yarnColorIds ?? []).includes(id));
    if (chosen.length) q = { ...q, yarnColorIds: [...(q.yarnColorIds ?? []), ...chosen] };
    if (q !== p) out.projects.push({ ...q, updatedAt: now });
  }
  return out;
}

// ----------------------------------------------------------------- gauge links

const sameNumbers = (s: GaugeSnapshot, g: Gauge) => s.stitchesPer10cm === g.stitchesPer10cm && s.rowsPer10cm === g.rowsPer10cm;

/** What links to a gauge, recorded before it is unlinked and deleted. */
export function gaugeLinks(gaugeId: UUID, data: { charts: readonly Chart[]; projects: readonly KnitProject[] }): TrashLinks {
  const links: TrashLinks = {};
  const charts = data.charts.filter((c) => c.gauge.sourceGaugeId === gaugeId).map((c) => c.id);
  if (charts.length) links.gaugeCharts = charts;
  const projects = data.projects.flatMap((p) => {
    const gaugeId_ = p.gaugeId === gaugeId;
    const snapshot = p.gauge?.sourceGaugeId === gaugeId;
    return gaugeId_ || snapshot ? [{ id: p.id, ...(gaugeId_ ? { gaugeId: true } : {}), ...(snapshot ? { snapshot: true } : {}) }] : [];
  });
  if (projects.length) links.projects = projects;
  return links;
}

/** Restoring a gauge: links it again where nothing else took its place and the numbers still match. */
export function relinkGauge(
  gauge: Gauge, links: TrashLinks | undefined, data: { charts: readonly Chart[]; projects: readonly KnitProject[] }, now: IsoDate,
): { charts: Chart[]; projects: KnitProject[] } {
  const out = { charts: [] as Chart[], projects: [] as KnitProject[] };
  if (!links) return out;
  for (const id of links.gaugeCharts ?? []) {
    const c = data.charts.find((x) => x.id === id);
    if (c && !c.gauge.sourceGaugeId && sameNumbers(c.gauge, gauge)) out.charts.push({ ...c, gauge: { ...c.gauge, sourceGaugeId: gauge.id }, updatedAt: now });
  }
  for (const l of links.projects ?? []) {
    const p = data.projects.find((x) => x.id === l.id);
    if (!p) continue;
    let q = p;
    if (l.gaugeId && q.gaugeId === null) q = { ...q, gaugeId: gauge.id };
    if (l.snapshot && q.gauge && !q.gauge.sourceGaugeId && sameNumbers(q.gauge, gauge)) q = { ...q, gauge: { ...q.gauge, sourceGaugeId: gauge.id } };
    if (q !== p) out.projects.push({ ...q, updatedAt: now });
  }
  return out;
}

// --------------------------------------------------------- references on restore

/**
 * An entity coming back from the bin may point to things deleted since:
 * a missing folder means no folder, a missing yarn or gauge loses only the link
 * (its numbers and colors stay, as when it is deleted — LIB-06).
 */
export function dropMissingRefs<E extends Chart | KnitProject | Gauge | Yarn>(
  kind: TrashEntry['kind'], e: E, have: { folders: readonly Folder[]; yarns: readonly Yarn[]; gauges: readonly Gauge[] },
): E {
  const folder = (id: UUID | null | undefined) => !!id && have.folders.some((f) => f.id === id);
  const yarn = (id: UUID | undefined) => !!id && have.yarns.some((y) => y.id === id);
  const gauge = (id: UUID | null | undefined) => !!id && have.gauges.some((g) => g.id === id);
  const palette = (p: PaletteColor[]) => p.map((c) => {
    if (!c.yarnId || yarn(c.yarnId)) return c;
    const { yarnId: _y, yarnColorId: _c, ...rest } = c;
    return rest;
  });
  const snap = <S extends GaugeSnapshot>(s: S): S => {
    if (!s.sourceGaugeId || gauge(s.sourceGaugeId)) return s;
    const { sourceGaugeId: _g, ...rest } = s;
    return rest as S;
  };
  switch (kind) {
    case 'chart': {
      const c = e as Chart;
      return { ...c, folderId: folder(c.folderId) ? c.folderId : null, palette: palette(c.palette), gauge: snap(c.gauge) } as E;
    }
    case 'project': {
      const p = e as KnitProject;
      const out: KnitProject = {
        ...p,
        yarnIds: p.yarnIds.filter(yarn),
        gaugeId: gauge(p.gaugeId) ? p.gaugeId : null,
        chart: p.chart ? { ...p.chart, palette: palette(p.chart.palette), gauge: snap(p.chart.gauge) } : null,
      };
      if (p.gauge) out.gauge = snap(p.gauge);
      if (p.yarnColorIds) out.yarnColorIds = p.yarnColorIds.filter((id) => have.yarns.some((y) => y.colors.some((c) => c.id === id)));
      if (p.folderId !== undefined && !folder(p.folderId)) delete out.folderId;
      return out as E;
    }
    case 'gauge': {
      const g = e as Gauge;
      return (g.yarnId && !yarn(g.yarnId) ? { ...g, yarnId: null } : g) as E;
    }
    default: return e;
  }
}
