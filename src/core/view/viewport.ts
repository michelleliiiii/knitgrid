// Viewport math for the chart canvas (plan §4.5, ED-16). Pure numbers, no DOM.
// - zoom = height of one cell in CSS pixels; a cell is zoom × aspect wide
//   (aspect = cell width / height from the gauge, D-08).
// - offsetX/offsetY = screen position (CSS px) of the chart's top-left corner.

export interface Viewport {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

/** "100 %": a cell 24 CSS pixels tall — comfortable for a fingertip. */
export const ZOOM_100 = 24;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 120;

export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

export function cellSize(v: Viewport, aspect: number): { w: number; h: number } {
  return { w: v.zoom * aspect, h: v.zoom };
}

/** Hit test (plan §4.5): the cell under a screen point, possibly outside the chart. */
export function screenToCell(v: Viewport, aspect: number, sx: number, sy: number): { x: number; y: number } {
  const { w, h } = cellSize(v, aspect);
  return { x: Math.floor((sx - v.offsetX) / w), y: Math.floor((sy - v.offsetY) / h) };
}

/** Screen position of a cell's top-left corner. */
export function cellToScreen(v: Viewport, aspect: number, x: number, y: number): { x: number; y: number } {
  const { w, h } = cellSize(v, aspect);
  return { x: v.offsetX + x * w, y: v.offsetY + y * h };
}

export function pan(v: Viewport, dx: number, dy: number): Viewport {
  return { ...v, offsetX: v.offsetX + dx, offsetY: v.offsetY + dy };
}

/** Zoom by `factor` keeping the screen point (sx, sy) over the same chart point. */
export function zoomAt(v: Viewport, factor: number, sx: number, sy: number): Viewport {
  const zoom = clampZoom(v.zoom * factor);
  const k = zoom / v.zoom;
  return { zoom, offsetX: sx - (sx - v.offsetX) * k, offsetY: sy - (sy - v.offsetY) * k };
}

/** A whole chart centred in the view with a margin (ED-16 "fit to screen"). */
export function fitViewport(
  chartW: number, chartH: number, aspect: number, viewW: number, viewH: number, margin = 16,
): Viewport {
  const availW = Math.max(1, viewW - 2 * margin);
  const availH = Math.max(1, viewH - 2 * margin);
  const zoom = clampZoom(Math.min(availH / chartH, availW / (chartW * aspect)));
  return {
    zoom,
    offsetX: (viewW - chartW * zoom * aspect) / 2,
    offsetY: (viewH - chartH * zoom) / 2,
  };
}

/** 100 % around the view centre (ED-16). */
export function actualSize(v: Viewport, viewW: number, viewH: number): Viewport {
  return zoomAt(v, ZOOM_100 / v.zoom, viewW / 2, viewH / 2);
}

/** The cells that are at least partly visible (for culling), clipped to the chart. */
export function visibleCells(
  v: Viewport, aspect: number, viewW: number, viewH: number, chartW: number, chartH: number,
): { x0: number; y0: number; x1: number; y1: number } | null {
  const a = screenToCell(v, aspect, 0, 0);
  const b = screenToCell(v, aspect, viewW - 1e-6, viewH - 1e-6);
  const x0 = Math.max(0, a.x), y0 = Math.max(0, a.y);
  const x1 = Math.min(chartW - 1, b.x), y1 = Math.min(chartH - 1, b.y);
  return x1 < x0 || y1 < y0 ? null : { x0, y0, x1, y1 };
}

/**
 * Keeps at least `keep` pixels of the chart on screen so it can never be panned
 * away and lost.
 */
export function keepOnScreen(
  v: Viewport, aspect: number, chartW: number, chartH: number, viewW: number, viewH: number, keep = 48,
): Viewport {
  const w = chartW * v.zoom * aspect;
  const h = chartH * v.zoom;
  const offsetX = Math.min(viewW - Math.min(keep, w), Math.max(Math.min(keep, w) - w, v.offsetX));
  const offsetY = Math.min(viewH - Math.min(keep, h), Math.max(Math.min(keep, h) - h, v.offsetY));
  return { ...v, offsetX, offsetY };
}

/** Zoom as a percentage of 100 % for the information bar (ED-20). */
export function zoomPercent(v: Viewport): number {
  return Math.round((v.zoom / ZOOM_100) * 100);
}

/** Multipliers tried when guide lines would be too close together. */
const GUIDE_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500];

/**
 * The guide interval to draw at this zoom: the chart's interval, or a multiple
 * of it when lines would be closer than `minGap` pixels (so a zoomed-out chart
 * is not covered by lines). Multiples keep the lines on the knitter's counts.
 */
export function visibleGuideInterval(interval: number, cellPx: number, minGap = 14): number {
  for (const m of GUIDE_STEPS) if (interval * m * cellPx >= minGap) return interval * m;
  return interval * GUIDE_STEPS[GUIDE_STEPS.length - 1]!;
}
