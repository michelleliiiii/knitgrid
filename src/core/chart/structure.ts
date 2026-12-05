// Structural operations: insert/delete rows and columns (ED-11), resize and crop
// (ED-12), clear (ED-13). Storage coordinates (y = 0 is the TOP row); the UI
// converts knitting row numbers with core/knit/coords before calling these.
// New cells get the background color (or NO_STITCH on request, A-20).
// Placed objects keep their place relative to the cells around them.

import { MAX_CHART_HEIGHT, MAX_CHART_WIDTH, MIN_CHART_SIZE, NO_STITCH } from '../model/constants';
import type { ChartContent } from './edits';
import { fail, ok, type OpResult } from './result';

export interface FillOption {
  /** Fill new cells with NO_STITCH instead of the background (Simple charts only, A-20). */
  fillMissing?: boolean;
}

function newFill(c: ChartContent, opts: FillOption): number | null {
  if (!opts.fillMissing) return c.backgroundColorId;
  return c.type === 'simple' ? NO_STITCH : null;
}

/**
 * Moves the chart's cells into a new width × height grid: new (x, y) takes old
 * (x + offsetX, y + offsetY). Used by resize, crop and row/column insert/delete.
 */
function regrid(c: ChartContent, width: number, height: number, map: (x: number, y: number) => { x: number; y: number } | null, fill: number): Uint8Array {
  const cells = new Uint8Array(width * height).fill(fill);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = map(x, y);
      if (src && src.x >= 0 && src.y >= 0 && src.x < c.width && src.y < c.height) {
        cells[y * width + x] = c.cells[src.y * c.width + src.x]!;
      }
    }
  }
  return cells;
}

function checkSize(width: number, height: number): OpResult | null {
  if (width > MAX_CHART_WIDTH || height > MAX_CHART_HEIGHT) return fail('tooLarge');
  if (width < MIN_CHART_SIZE || height < MIN_CHART_SIZE) return fail('tooSmall');
  return null;
}

/** Inserts `count` rows before storage row `at` (0..height). */
export function insertRows(c: ChartContent, at: number, count: number, opts: FillOption = {}): OpResult {
  if (at < 0 || at > c.height || count < 1) return fail('outOfRange');
  const fill = newFill(c, opts);
  if (fill === null) return fail('missingInDoubleKnitting');
  const height = c.height + count;
  const bad = checkSize(c.width, height);
  if (bad) return bad;
  const cells = regrid(c, c.width, height, (x, y) => (y < at ? { x, y } : y < at + count ? null : { x, y: y - count }), fill);
  const objects = c.objects.map((o) => (o.y >= at ? { ...o, y: o.y + count } : o));
  return ok({ ...c, height, cells, objects });
}

/** Deletes `count` rows starting at storage row `at`. At least one row stays. */
export function deleteRows(c: ChartContent, at: number, count: number): OpResult {
  if (at < 0 || count < 1 || at + count > c.height) return fail('outOfRange');
  const height = c.height - count;
  const bad = checkSize(c.width, height);
  if (bad) return bad;
  const cells = regrid(c, c.width, height, (x, y) => ({ x, y: y < at ? y : y + count }), c.backgroundColorId);
  const objects = c.objects.map((o) => (o.y >= at + count ? { ...o, y: o.y - count } : o));
  return ok({ ...c, height, cells, objects });
}

/** Inserts `count` columns before storage column `at` (0..width). */
export function insertColumns(c: ChartContent, at: number, count: number, opts: FillOption = {}): OpResult {
  if (at < 0 || at > c.width || count < 1) return fail('outOfRange');
  const fill = newFill(c, opts);
  if (fill === null) return fail('missingInDoubleKnitting');
  const width = c.width + count;
  const bad = checkSize(width, c.height);
  if (bad) return bad;
  const cells = regrid(c, width, c.height, (x, y) => (x < at ? { x, y } : x < at + count ? null : { x: x - count, y }), fill);
  const objects = c.objects.map((o) => (o.x >= at ? { ...o, x: o.x + count } : o));
  return ok({ ...c, width, cells, objects });
}

export function deleteColumns(c: ChartContent, at: number, count: number): OpResult {
  if (at < 0 || count < 1 || at + count > c.width) return fail('outOfRange');
  const width = c.width - count;
  const bad = checkSize(width, c.height);
  if (bad) return bad;
  const cells = regrid(c, width, c.height, (x, y) => ({ x: x < at ? x : x + count, y }), c.backgroundColorId);
  const objects = c.objects.map((o) => (o.x >= at + count ? { ...o, x: o.x - count } : o));
  return ok({ ...c, width, cells, objects });
}

/**
 * Resize or crop (ED-12): the new chart is a width × height window whose top-left
 * corner sits at (left, top) in the old chart's cells. Negative values or a
 * larger size add new cells (background, or missing on request).
 */
export function resizeWindow(c: ChartContent, left: number, top: number, width: number, height: number, opts: FillOption = {}): OpResult {
  const bad = checkSize(width, height);
  if (bad) return bad;
  const fill = newFill(c, opts);
  if (fill === null) return fail('missingInDoubleKnitting');
  const cells = regrid(c, width, height, (x, y) => ({ x: x + left, y: y + top }), fill);
  const objects = c.objects.map((o) => ({ ...o, x: o.x - left, y: o.y - top }));
  return ok({ ...c, width, height, cells, objects });
}

export type Anchor = 'start' | 'center' | 'end';

/**
 * The window for a resize that keeps one side or the centre in place:
 * anchorX 'start' keeps the left edge, 'end' the right edge (likewise top/bottom).
 */
export function anchoredWindow(c: { width: number; height: number }, width: number, height: number, anchorX: Anchor, anchorY: Anchor) {
  const offset = (oldSize: number, newSize: number, a: Anchor) =>
    a === 'start' ? 0 : a === 'end' ? oldSize - newSize : Math.floor((oldSize - newSize) / 2);
  return { left: offset(c.width, width, anchorX), top: offset(c.height, height, anchorY), width, height };
}

/** Clear (ED-13): every cell becomes the background color. */
export function clearChart(c: ChartContent): ChartContent {
  return { ...c, cells: new Uint8Array(c.width * c.height).fill(c.backgroundColorId) };
}
