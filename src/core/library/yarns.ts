// Yarn rules (LIB-01, LIB-06).

import { isHexColor } from '../model/color';
import type { Chart, Gauge, IsoDate, KnitProject, PaletteColor, UUID, Yarn, YarnColor } from '../model/types';

/** Common yarn weights offered in the picker. Stored as these codes; any other text is free text. */
export const YARN_WEIGHTS = ['lace', 'fingering', 'sport', 'dk', 'worsted', 'aran', 'bulky', 'super-bulky'] as const;
export type YarnWeightCode = (typeof YARN_WEIGHTS)[number];

export function isWeightCode(weight: string): weight is YarnWeightCode {
  return (YARN_WEIGHTS as readonly string[]).includes(weight);
}

export interface YarnUsage {
  gauges: number;
  charts: number;
  projects: number;
}

const paletteUses = (palette: PaletteColor[], yarnId: UUID) => palette.some((c) => c.yarnId === yarnId);

/** How many gauges, charts and projects link to a yarn (for the delete warning, LIB-06). */
export function yarnUsage(yarnId: UUID, data: { gauges: Gauge[]; charts: Chart[]; projects: KnitProject[] }): YarnUsage {
  return {
    gauges: data.gauges.filter((g) => g.yarnId === yarnId).length,
    charts: data.charts.filter((c) => paletteUses(c.palette, yarnId)).length,
    projects: data.projects.filter(
      (p) => p.yarnIds.includes(yarnId) || (p.chart !== null && paletteUses(p.chart.palette, yarnId)),
    ).length,
  };
}

export function isYarnUsed(u: YarnUsage): boolean {
  return u.gauges + u.charts + u.projects > 0;
}

function unlinkPalette(palette: PaletteColor[], yarnId: UUID): PaletteColor[] {
  return palette.map((c) => {
    if (c.yarnId !== yarnId) return c;
    const { yarnId: _drop, yarnColorId: _dropColor, ...rest } = c;
    return rest; // keeps its stored hex value (LIB-06)
  });
}

/**
 * Before deleting a yarn: every gauge, chart color and project that links to it
 * keeps its own values and only loses the link (LIB-06). Returns only the
 * entities that changed, with updatedAt = now.
 */
export function unlinkYarn(
  yarnId: UUID,
  data: { gauges: Gauge[]; charts: Chart[]; projects: KnitProject[] },
  now: IsoDate,
  /** The yarn's color ids, removed from the projects' chosen colors. */
  colorIds: readonly UUID[] = [],
): { gauges: Gauge[]; charts: Chart[]; projects: KnitProject[] } {
  const gauges = data.gauges.filter((g) => g.yarnId === yarnId).map((g) => ({ ...g, yarnId: null, updatedAt: now }));
  const charts = data.charts
    .filter((c) => paletteUses(c.palette, yarnId))
    .map((c) => ({ ...c, palette: unlinkPalette(c.palette, yarnId), updatedAt: now }));
  const projects = data.projects
    .filter((p) => p.yarnIds.includes(yarnId) || (p.chart !== null && paletteUses(p.chart.palette, yarnId)))
    .map((p) => {
      const out: KnitProject = {
        ...p,
        yarnIds: p.yarnIds.filter((id) => id !== yarnId),
        chart: p.chart === null ? null : { ...p.chart, palette: unlinkPalette(p.chart.palette, yarnId) },
        updatedAt: now,
      };
      if (p.yarnColorIds) out.yarnColorIds = p.yarnColorIds.filter((id) => !colorIds.includes(id));
      return out;
    });
  return { gauges, charts, projects };
}

// ------------------------------------------------------------ yarn colors (owner 2026-12-06)

/** Most colors one yarn can have (UI limit, same as a chart palette). */
export const MAX_YARN_COLORS = 64;

export type YarnColorsProblem = 'empty' | 'hex' | 'duplicate' | 'tooMany';

/** A yarn needs 1 … 64 colors, each a valid hex, no hex twice. */
export function checkYarnColors(colors: readonly Pick<YarnColor, 'hex'>[]): YarnColorsProblem | null {
  if (colors.length === 0) return 'empty';
  if (colors.length > MAX_YARN_COLORS) return 'tooMany';
  if (colors.some((c) => !isHexColor(c.hex))) return 'hex';
  const hexes = colors.map((c) => c.hex.toUpperCase());
  return new Set(hexes).size === hexes.length ? null : 'duplicate';
}

/** Label of one yarn color: "Merino · Red", or the yarn name when the color has no name. */
export function yarnColorLabel(yarn: Pick<Yarn, 'name'>, color: Pick<YarnColor, 'name'> | undefined): string {
  return color?.name ? `${yarn.name} · ${color.name}` : yarn.name;
}

export interface YarnColorChoice { yarn: Yarn; color: YarnColor; label: string }

/** Every color of every yarn, in the yarns' order, for color pickers. */
export function yarnColorChoices(yarns: readonly Yarn[]): YarnColorChoice[] {
  return yarns.flatMap((yarn) => yarn.colors.map((color) => ({ yarn, color, label: yarnColorLabel(yarn, color) })));
}

/** The yarn and color a palette color (or project) links to; the color may be gone. */
export function findYarnColor(yarns: readonly Yarn[], yarnId: UUID | undefined, colorId: UUID | undefined): { yarn?: Yarn; color?: YarnColor } {
  const yarn = yarnId ? yarns.find((y) => y.id === yarnId) : undefined;
  const color = yarn && colorId ? yarn.colors.find((c) => c.id === colorId) : undefined;
  return { ...(yarn ? { yarn } : {}), ...(color ? { color } : {}) };
}

const paletteUsesColor = (palette: PaletteColor[], yarnId: UUID, colorIds: readonly UUID[]) =>
  palette.some((c) => c.yarnId === yarnId && c.yarnColorId !== undefined && colorIds.includes(c.yarnColorId));

/** How many charts and projects use these colors of a yarn (warning before removing a color). */
export function yarnColorUsage(yarnId: UUID, colorIds: readonly UUID[], data: { charts: Chart[]; projects: KnitProject[] }): number {
  return data.charts.filter((c) => paletteUsesColor(c.palette, yarnId, colorIds)).length
    + data.projects.filter((p) => (p.yarnColorIds ?? []).some((id) => colorIds.includes(id))
      || (p.chart !== null && paletteUsesColor(p.chart.palette, yarnId, colorIds))).length;
}

/**
 * Before removing colors from a yarn: chart colors keep their hex and the yarn
 * link but lose the color link; projects drop them from their chosen colors.
 * Returns only the entities that changed, with updatedAt = now.
 */
export function unlinkYarnColors(
  yarnId: UUID, colorIds: readonly UUID[], data: { charts: Chart[]; projects: KnitProject[] }, now: IsoDate,
): { charts: Chart[]; projects: KnitProject[] } {
  const drop = (palette: PaletteColor[]) => palette.map((c) => {
    if (c.yarnId !== yarnId || c.yarnColorId === undefined || !colorIds.includes(c.yarnColorId)) return c;
    const { yarnColorId: _drop, ...rest } = c;
    return rest;
  });
  const charts = data.charts.filter((c) => paletteUsesColor(c.palette, yarnId, colorIds))
    .map((c) => ({ ...c, palette: drop(c.palette), updatedAt: now }));
  const projects = data.projects
    .filter((p) => (p.yarnColorIds ?? []).some((id) => colorIds.includes(id)) || (p.chart !== null && paletteUsesColor(p.chart.palette, yarnId, colorIds)))
    .map((p) => {
      const out: KnitProject = { ...p, chart: p.chart === null ? null : { ...p.chart, palette: drop(p.chart.palette) }, updatedAt: now };
      if (p.yarnColorIds) out.yarnColorIds = p.yarnColorIds.filter((id) => !colorIds.includes(id));
      return out;
    });
  return { charts, projects };
}

/** Gauges that use a deleted gauge's id keep their numbers; charts and projects only lose the link. */
export function unlinkGauge(
  gaugeId: UUID,
  data: { charts: Chart[]; projects: KnitProject[] },
  now: IsoDate,
): { charts: Chart[]; projects: KnitProject[] } {
  const charts = data.charts
    .filter((c) => c.gauge.sourceGaugeId === gaugeId)
    .map((c) => {
      const { sourceGaugeId: _drop, ...gauge } = c.gauge;
      return { ...c, gauge, updatedAt: now };
    });
  const projects = data.projects
    .filter((p) => p.gaugeId === gaugeId || p.gauge?.sourceGaugeId === gaugeId)
    .map((p) => {
      const out: KnitProject = { ...p, gaugeId: p.gaugeId === gaugeId ? null : p.gaugeId, updatedAt: now };
      if (p.gauge?.sourceGaugeId === gaugeId) {
        const { sourceGaugeId: _drop, ...gauge } = p.gauge;
        out.gauge = gauge;
      }
      return out;
    });
  return { charts, projects };
}
