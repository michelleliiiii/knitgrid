// Statistics of a chart (ED-21, NS-06): cells per color of the flattened chart.
// Missing stitches are left out; transparent cells cannot occur in a flattened chart
// but are skipped too.

import { NO_STITCH, TRANSPARENT } from '../model/constants';

export interface ColorCount {
  colorId: number;
  count: number;
  /** Share of all real stitches, 0–100 (not rounded). */
  percent: number;
}

export interface ChartStats {
  /** Real stitches (cells that are not missing). */
  stitches: number;
  /** Missing-stitch cells (NS-06). */
  missing: number;
  /** Most used first; ties by palette id. Only colors that are used. */
  colors: ColorCount[];
}

export function chartStats(cells: Uint8Array): ChartStats {
  const counts = new Map<number, number>();
  let missing = 0;
  for (const v of cells) {
    if (v === NO_STITCH) missing++;
    else if (v !== TRANSPARENT) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let stitches = 0;
  for (const n of counts.values()) stitches += n;
  const colors = [...counts].map(([colorId, count]) => ({ colorId, count, percent: stitches ? (count / stitches) * 100 : 0 }))
    .sort((a, b) => b.count - a.count || a.colorId - b.colorId);
  return { stitches, missing, colors };
}

/**
 * Percentages rounded to `decimals` that still add up to exactly 100 (largest
 * remainder), so a color key never shows 99.9 % or 100.1 %.
 */
export function roundedPercents(colors: readonly ColorCount[], decimals = 1): number[] {
  if (colors.length === 0) return [];
  const scale = 10 ** decimals;
  const raw = colors.map((c) => c.percent * scale);
  const floors = raw.map(Math.floor);
  let left = Math.round(100 * scale) - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, rem: r - floors[i]! })).sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) { if (left <= 0) break; floors[i]!++; left--; }
  return floors.map((f) => f / scale);
}
