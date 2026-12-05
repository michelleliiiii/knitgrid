// Rectangle selection (ED-07): copy, cut, paste, move, rotate, flip, fill and
// erase. While moving or pasting, background cells of the selection are
// transparent by default so they do not overwrite what is underneath; an option
// turns this off. Missing-stitch cells travel with the selection (A-17).
// Every operation returns one diff = one undo step.

import { diffFromWrites, type CellDiff } from './edits';
import { cellIndex, inBounds, type Size } from './geometry';
import { transformGrid, type Grid, type Transform } from './transform';

export interface Rect { x: number; y: number; width: number; height: number }

export interface PasteOptions {
  /** Background value of the chart. */
  background: number;
  /** Background cells of the pasted grid do not overwrite (default true). */
  transparentBackground?: boolean;
}

/** The part of a rectangle inside the chart, or null if none (build rects from two corners with boxFrom). */
export function clipRect(size: Size, r: Rect): Rect | null {
  const x0 = Math.max(0, r.x);
  const y0 = Math.max(0, r.y);
  const x1 = Math.min(size.width - 1, r.x + r.width - 1);
  const y1 = Math.min(size.height - 1, r.y + r.height - 1);
  if (x1 < x0 || y1 < y0) return null;
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** Copy: the cells under the rectangle as a floating grid. */
export function liftSelection(size: Size, cells: Uint8Array, r: Rect): Grid {
  const out = new Uint8Array(r.width * r.height);
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) out[y * r.width + x] = cells[cellIndex(size, r.x + x, r.y + y)]!;
  }
  return { width: r.width, height: r.height, cells: out };
}

/** Writes that fill a rectangle with one value. */
function rectWrites(size: Size, r: Rect, value: number, idx: number[], vals: number[]) {
  for (let y = r.y; y < r.y + r.height; y++) {
    for (let x = r.x; x < r.x + r.width; x++) {
      if (inBounds(size, x, y)) { idx.push(cellIndex(size, x, y)); vals.push(value); }
    }
  }
}

/** Writes that place a grid with its top-left at (x, y), clipped to the chart. */
function pasteWrites(size: Size, g: Grid, x0: number, y0: number, opts: PasteOptions, idx: number[], vals: number[]) {
  const transparent = opts.transparentBackground ?? true;
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      const v = g.cells[y * g.width + x]!;
      if (transparent && v === opts.background) continue;
      if (inBounds(size, x0 + x, y0 + y)) { idx.push(cellIndex(size, x0 + x, y0 + y)); vals.push(v); }
    }
  }
}

/** Fill selection with the paint value, or Erase selection with the background. */
export function fillRectDiff(size: Size, cells: Uint8Array, r: Rect, value: number): CellDiff {
  const idx: number[] = [], vals: number[] = [];
  rectWrites(size, r, value, idx, vals);
  return diffFromWrites(cells, idx, vals);
}

/** Paste a copied grid at (x, y). */
export function pasteDiff(size: Size, cells: Uint8Array, g: Grid, x: number, y: number, opts: PasteOptions): CellDiff {
  const idx: number[] = [], vals: number[] = [];
  pasteWrites(size, g, x, y, opts, idx, vals);
  return diffFromWrites(cells, idx, vals);
}

/** Cut: copy the cells and clear the rectangle to the background. */
export function cutSelection(size: Size, cells: Uint8Array, r: Rect, background: number): { grid: Grid; diff: CellDiff } {
  return { grid: liftSelection(size, cells, r), diff: fillRectDiff(size, cells, r, background) };
}

/** Move the selected cells by (dx, dy): the old place becomes background. */
export function moveSelectionDiff(size: Size, cells: Uint8Array, r: Rect, dx: number, dy: number, opts: PasteOptions): CellDiff {
  const g = liftSelection(size, cells, r);
  const idx: number[] = [], vals: number[] = [];
  rectWrites(size, r, opts.background, idx, vals);
  pasteWrites(size, g, r.x + dx, r.y + dy, opts, idx, vals);
  return diffFromWrites(cells, idx, vals);
}

/**
 * Rotate or flip the selected cells in place (around the selection's centre).
 * Returns the diff and the new selection rectangle (rotations swap its sides).
 */
export function transformSelectionDiff(
  size: Size, cells: Uint8Array, r: Rect, t: Transform, opts: PasteOptions,
): { diff: CellDiff; rect: Rect } {
  const g = transformGrid(liftSelection(size, cells, r), t);
  const rect = {
    x: Math.round((2 * r.x + r.width - g.width) / 2),
    y: Math.round((2 * r.y + r.height - g.height) / 2),
    width: g.width,
    height: g.height,
  };
  const idx: number[] = [], vals: number[] = [];
  rectWrites(size, r, opts.background, idx, vals);
  pasteWrites(size, g, rect.x, rect.y, opts, idx, vals);
  return { diff: diffFromWrites(cells, idx, vals), rect };
}
