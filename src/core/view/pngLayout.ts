// PNG export layout (ED-22): sizes and positions in image pixels. Pure numbers;
// the UI draws into a canvas with them.

export interface PngOptions {
  grid: boolean;
  guides: boolean;
  numbers: boolean;
  key: boolean;
}

export interface PngLayout {
  /** One cell, in image px (true stitch proportions). */
  cellW: number;
  cellH: number;
  /** Top-left corner of the chart. */
  left: number;
  top: number;
  /** Whole image. */
  width: number;
  height: number;
  /** Number bands (0 without numbers). */
  band: number;
  /** Color key below the chart: first row's top, row height, columns. */
  key: { top: number; rowH: number; columns: number; colW: number } | null;
}

/** Longest side of the exported image, in px, before the key is added. */
export const PNG_MAX_SIDE = 4000;
const MAX_CELL_H = 40, MIN_CELL_H = 4;
const PADDING = 16, BAND = 28, KEY_ROW = 28, KEY_COL = 220;

/**
 * Cell height: as large as fits PNG_MAX_SIDE (at most 40 px, at least 4 px);
 * cell width = height × aspect (aspect = cell width ÷ height, from the gauge).
 */
export function pngLayout(chartW: number, chartH: number, aspect: number, o: PngOptions, keyEntries: number): PngLayout {
  const fit = Math.floor(PNG_MAX_SIDE / Math.max(chartH, chartW * aspect));
  const cellH = Math.max(MIN_CELL_H, Math.min(MAX_CELL_H, fit));
  const cellW = cellH * aspect;
  const band = o.numbers ? BAND : 0;
  const left = PADDING + band, top = PADDING + band;
  const chartPxW = Math.round(chartW * cellW), chartPxH = chartH * cellH;
  let width = left + chartPxW + band + PADDING;
  let height = top + chartPxH + band + PADDING;
  let key: PngLayout['key'] = null;
  if (o.key && keyEntries > 0) {
    const columns = Math.max(1, Math.min(keyEntries, Math.floor((width - 2 * PADDING) / KEY_COL)));
    const rows = Math.ceil(keyEntries / columns);
    key = { top: height, rowH: KEY_ROW, columns, colW: KEY_COL };
    height += rows * KEY_ROW + PADDING;
    width = Math.max(width, 2 * PADDING + columns * KEY_COL);
  }
  return { cellW, cellH, left, top, width, height, band, key };
}

/** File name for the export: the chart name made safe, plus .png. */
export function pngFileName(name: string): string {
  const visible = [...name].filter((ch) => ch.charCodeAt(0) >= 32).join('');
  const safe = visible.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').slice(0, 80);
  return `${safe || 'chart'}.png`;
}
