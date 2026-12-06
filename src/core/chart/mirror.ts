// Mirror (symmetry) drawing (ED-08, D-15).
// An axis position is stored in HALF-cell units so it can sit on a cell
// boundary or through a cell centre:
//   vertical axis x2 = 2·a: x2 = 6 is the boundary between columns 2 and 3;
//   x2 = 7 runs through the centre of column 3.
// The mirror of column x is x' = x2 - 1 - x (rows likewise with y2).

import type { CellDiff } from './edits';
import { cellIndex, inBounds, type Point, type Size } from './geometry';

export interface MirrorAxes {
  /** Vertical axis in half-cell units, or null when off. */
  x2: number | null;
  /** Horizontal axis in half-cell units, or null when off. */
  y2: number | null;
}

export const NO_MIRROR: MirrorAxes = { x2: null, y2: null };

/** The axes through the middle of a chart. */
export function centreAxes(s: Size): MirrorAxes {
  return { x2: s.width, y2: s.height };
}

export const mirrorX = (x2: number, x: number) => x2 - 1 - x;
export const mirrorY = (y2: number, y: number) => y2 - 1 - y;

/** p plus its mirror images: 1, 2 or 4 positions (duplicates removed). */
export function mirrorPoints(axes: MirrorAxes, p: Point): Point[] {
  const xs = axes.x2 === null ? [p.x] : [p.x, mirrorX(axes.x2, p.x)];
  const ys = axes.y2 === null ? [p.y] : [p.y, mirrorY(axes.y2, p.y)];
  const out: Point[] = [];
  const seen = new Set<string>();
  for (const y of ys) for (const x of xs) {
    const k = `${x},${y}`;
    if (!seen.has(k)) { seen.add(k); out.push({ x, y }); }
  }
  return out;
}

export function expanderFor(axes: MirrorAxes): (p: Point) => Point[] {
  return axes.x2 === null && axes.y2 === null ? (p) => [p] : (p) => mirrorPoints(axes, p);
}

export type CopyDirection = 'leftToRight' | 'rightToLeft' | 'topToBottom' | 'bottomToTop';

/**
 * "Mirror left to right" etc.: copies the source side across the axis so the
 * other side becomes its mirror image (ED-08). Cells on the axis itself (centre
 * axis) stay as they are. Mirror positions outside the chart are skipped.
 */
export function copyAcross(size: Size, cells: Uint8Array, axes: MirrorAxes, dir: CopyDirection): CellDiff {
  const vertical = dir === 'leftToRight' || dir === 'rightToLeft';
  const axis = vertical ? axes.x2 : axes.y2;
  const idx: number[] = [];
  const before: number[] = [];
  const after: number[] = [];
  if (axis === null) return { indices: new Uint32Array(), before: new Uint8Array(), after: new Uint8Array() };
  const isSource = (v: number) => {
    const m = axis - 1 - v; // mirror position
    if (dir === 'leftToRight' || dir === 'topToBottom') return v < m;
    return v > m;
  };
  const writes = new Map<number, number>();
  for (let y = 0; y < size.height; y++) {
    for (let x = 0; x < size.width; x++) {
      const v = vertical ? x : y;
      if (!isSource(v)) continue;
      const tx = vertical ? mirrorX(axis, x) : x;
      const ty = vertical ? y : mirrorY(axis, y);
      if (!inBounds(size, tx, ty)) continue;
      writes.set(cellIndex(size, tx, ty), cells[cellIndex(size, x, y)]!);
    }
  }
  for (const [i, v] of [...writes].sort((a, b) => a[0] - b[0])) {
    if (cells[i] !== v) { idx.push(i); before.push(cells[i]!); after.push(v); }
  }
  return { indices: Uint32Array.from(idx), before: Uint8Array.from(before), after: Uint8Array.from(after) };
}

/**
 * The axis a touch at `p` (fractional cell position) grabs in the Mirror tool:
 * the nearer of the axes that are on. `aspect` = cell width / height, so the
 * distance is compared on screen.
 */
export function nearestAxis(axes: MirrorAxes, p: { x: number; y: number }, aspect: number): 'x2' | 'y2' | null {
  const dx = axes.x2 === null ? Infinity : Math.abs(p.x - axes.x2 / 2) * aspect;
  const dy = axes.y2 === null ? Infinity : Math.abs(p.y - axes.y2 / 2);
  if (dx === Infinity && dy === Infinity) return null;
  return dx <= dy ? 'x2' : 'y2';
}

/**
 * An axis dragged by `delta` cells from `start` (half-cell units), snapped to
 * half cells and kept inside a chart side of `size` cells.
 */
export function draggedAxis(start: number, delta: number, size: number): number {
  return Math.min(2 * size - 1, Math.max(1, start + Math.round(2 * delta)));
}
