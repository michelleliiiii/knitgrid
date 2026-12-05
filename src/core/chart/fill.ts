// Bucket fill (ED-04): the 4-connected region of identical value under the
// starting cell gets the paint value. No-op when the region already has it.

import { cellIndex, inBounds, type Point, type Size } from './geometry';

/** Indices of the region to fill (empty when nothing would change). */
export function floodRegion(size: Size, cells: Uint8Array, start: Point): number[] {
  if (!inBounds(size, start.x, start.y)) return [];
  const target = cells[cellIndex(size, start.x, start.y)]!;
  const seen = new Uint8Array(cells.length);
  const out: number[] = [];
  const stack = [cellIndex(size, start.x, start.y)];
  seen[stack[0]!] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    out.push(i);
    const x = i % size.width;
    const y = (i - x) / size.width;
    const next = [
      x > 0 ? i - 1 : -1,
      x < size.width - 1 ? i + 1 : -1,
      y > 0 ? i - size.width : -1,
      y < size.height - 1 ? i + size.width : -1,
    ];
    for (const n of next) {
      if (n >= 0 && !seen[n] && cells[n] === target) { seen[n] = 1; stack.push(n); }
    }
  }
  return out;
}

/**
 * Fill at `start` and, with mirror drawing, at each mirrored start position too
 * (ED-08). Regions are found on the cells as they were before the fill.
 */
export function fillIndices(
  size: Size, cells: Uint8Array, start: Point, value: number,
  expand: (p: Point) => Point[] = (p) => [p],
): number[] {
  const all = new Set<number>();
  for (const p of expand(start)) {
    if (!inBounds(size, p.x, p.y) || cells[cellIndex(size, p.x, p.y)] === value) continue;
    for (const i of floodRegion(size, cells, p)) all.add(i);
  }
  return [...all].sort((a, b) => a - b);
}
