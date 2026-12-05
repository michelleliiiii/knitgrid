// Yarn rules (LIB-01, LIB-06).

import type { Chart, Gauge, IsoDate, KnitProject, PaletteColor, UUID } from '../model/types';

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
    const { yarnId: _drop, ...rest } = c;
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
): { gauges: Gauge[]; charts: Chart[]; projects: KnitProject[] } {
  const gauges = data.gauges.filter((g) => g.yarnId === yarnId).map((g) => ({ ...g, yarnId: null, updatedAt: now }));
  const charts = data.charts
    .filter((c) => paletteUses(c.palette, yarnId))
    .map((c) => ({ ...c, palette: unlinkPalette(c.palette, yarnId), updatedAt: now }));
  const projects = data.projects
    .filter((p) => p.yarnIds.includes(yarnId) || (p.chart !== null && paletteUses(p.chart.palette, yarnId)))
    .map((p) => ({
      ...p,
      yarnIds: p.yarnIds.filter((id) => id !== yarnId),
      chart: p.chart === null ? null : { ...p.chart, palette: unlinkPalette(p.chart.palette, yarnId) },
      updatedAt: now,
    }));
  return { gauges, charts, projects };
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
