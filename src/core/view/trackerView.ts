// Where the tracker's chart sits on screen (plan §6.9, KNT-04, KNT-05). Pure numbers.
// - Working view: cells big enough to read (at least 100 %, larger when the chart
//   fits), the current row in the middle, the current unit kept in view.
// - Whole view: the entire chart width fits the screen; pan and pinch are free.

import { clampZoom, type Viewport, ZOOM_100 } from './viewport';

/** The part of the screen where the chart is drawn (inside the number bands), in CSS px. */
export interface Area { left: number; top: number; right: number; bottom: number }

const MARGIN = 8;
/** Largest cell height the working view picks by itself. */
export const WORKING_MAX_ZOOM = 48;

const areaW = (a: Area) => Math.max(1, a.right - a.left - 2 * MARGIN);

/** Zoom at which the whole chart width fits the area. */
export function fitWidthZoom(chartW: number, aspect: number, area: Area): number {
  return clampZoom(areaW(area) / (chartW * aspect));
}

/** KNT-04 working view: fill the width when cells are at least 100 %, otherwise 100 % and scroll. */
export function workingZoom(chartW: number, aspect: number, area: Area): number {
  return Math.min(WORKING_MAX_ZOOM, Math.max(ZOOM_100, fitWidthZoom(chartW, aspect, area)));
}

/**
 * Puts storage row `y` in the middle of the area, except that a chart taller
 * than the area never shows empty space above or below it (row 1 then sits near
 * the bottom). Horizontally: a chart narrower
 * than the area is centred; a wider one keeps the cells x0…x1 (the current unit)
 * in view, moving only when they are not fully visible (KNT-05 auto-scroll),
 * and never leaves empty space beside the chart.
 */
export function followRow(
  v: Viewport, aspect: number, chart: { width: number; height: number }, area: Area, y: number,
  unit: { x0: number; x1: number } | null,
): Viewport {
  const chartW = chart.width;
  const w = v.zoom * aspect, h = v.zoom;
  let offsetY = (area.top + area.bottom) / 2 - (y + 0.5) * h;
  const chartH = chart.height * h;
  const top = area.top + MARGIN, bottom = area.bottom - MARGIN;
  offsetY = chartH <= bottom - top ? (area.top + area.bottom - chartH) / 2 : Math.min(top, Math.max(bottom - chartH, offsetY));
  const chartPx = chartW * w;
  const inner = { left: area.left + MARGIN, right: area.right - MARGIN };
  let offsetX = v.offsetX;
  if (chartPx <= inner.right - inner.left) {
    offsetX = (area.left + area.right - chartPx) / 2;
  } else {
    if (unit) {
      const a = offsetX + unit.x0 * w, b = offsetX + (unit.x1 + 1) * w;
      if (a < inner.left || b > inner.right) offsetX = (inner.left + inner.right) / 2 - ((unit.x0 + unit.x1 + 1) / 2) * w;
    }
    offsetX = Math.min(inner.left, Math.max(inner.right - chartPx, offsetX));
  }
  return { zoom: v.zoom, offsetX, offsetY };
}
