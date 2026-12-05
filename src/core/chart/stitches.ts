// Stitch counts for shaped charts (D-34, NS-06, plan §5.3).

import { NO_STITCH } from '../model/constants';
import type { Size } from './geometry';

/** Real stitches in storage row y (cells that are not NO_STITCH). */
export function stitchesInRow(size: Size, cells: Uint8Array, y: number): number {
  let n = 0;
  for (let i = y * size.width, end = i + size.width; i < end; i++) if (cells[i] !== NO_STITCH) n++;
  return n;
}

/**
 * Change from the row knitted before (the row below, y + 1): e.g. +2 after two
 * increases. null for the bottom row, which has no row before it.
 */
export function stitchChange(size: Size, cells: Uint8Array, y: number): number | null {
  if (y >= size.height - 1) return null;
  return stitchesInRow(size, cells, y) - stitchesInRow(size, cells, y + 1);
}

/** All real stitches in the chart (statistics, ED-21). */
export function totalStitches(cells: Uint8Array): number {
  let n = 0;
  for (const v of cells) if (v !== NO_STITCH) n++;
  return n;
}

export function hasMissingStitches(cells: Uint8Array): boolean {
  return cells.includes(NO_STITCH);
}
