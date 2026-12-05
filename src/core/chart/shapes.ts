// Shapes (ED-05): rectangle, ellipse and triangle, outline or filled, inside the
// bounding box dragged from corner a to corner b (both cells included).
// Shapes are symmetric: a cell belongs to a shape when its centre lies inside.

import { cellIndex, inBounds, type Point, type Size } from './geometry';

export type ShapeKind = 'rectangle' | 'ellipse' | 'triangle';

export interface Box { x: number; y: number; width: number; height: number }

export function boxFrom(a: Point, b: Point): Box {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.abs(a.x - b.x) + 1, height: Math.abs(a.y - b.y) + 1 };
}

/** "Constrain to square/circle": a square box from a toward b, as large as the shorter side. */
export function squareFrom(a: Point, b: Point): Point {
  const side = Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  return { x: a.x + Math.sign(b.x - a.x || 1) * side, y: a.y + Math.sign(b.y - a.y || 1) * side };
}

function inside(kind: ShapeKind, box: Box, x: number, y: number): boolean {
  // Local cell centre, measured from the box's top-left corner.
  const px = x - box.x + 0.5;
  const py = y - box.y + 0.5;
  if (px < 0 || py < 0 || px > box.width || py > box.height) return false;
  if (kind === 'rectangle') return true;
  if (kind === 'ellipse') {
    const rx = box.width / 2;
    const ry = box.height / 2;
    const dx = (px - rx) / rx;
    const dy = (py - ry) / ry;
    return dx * dx + dy * dy <= 1 + 1e-9;
  }
  // Triangle: apex at the top centre, base along the bottom row.
  const half = (box.width / 2) * ((y - box.y + 1) / box.height);
  return Math.abs(px - box.width / 2) <= half + 1e-9;
}

/** Cells of a shape (may extend past the chart; callers clip). */
export function shapeCells(kind: ShapeKind, filled: boolean, a: Point, b: Point): Point[] {
  const box = boxFrom(a, b);
  const isIn = (x: number, y: number) => inside(kind, box, x, y);
  const out: Point[] = [];
  for (let y = box.y; y < box.y + box.height; y++) {
    let any = false;
    for (let x = box.x; x < box.x + box.width; x++) {
      if (!isIn(x, y)) continue;
      any = true;
      // Outline: cells of the filled shape that touch the outside (4-neighbours).
      if (filled || !isIn(x - 1, y) || !isIn(x + 1, y) || !isIn(x, y - 1) || !isIn(x, y + 1)) out.push({ x, y });
    }
    if (!any && kind === 'triangle') {
      // A very narrow row of a triangle still gets its centre cell(s), keeping the tip.
      const c = box.x + (box.width - 1) / 2;
      for (const x of new Set([Math.floor(c), Math.ceil(c)])) out.push({ x, y });
    }
  }
  return out;
}

/** Indices for painting points (with mirror expansion), clipped to the chart. */
export function pointsToIndices(size: Size, points: Point[], expand: (p: Point) => Point[] = (p) => [p]): number[] {
  const set = new Set<number>();
  for (const p of points) for (const m of expand(p)) if (inBounds(size, m.x, m.y)) set.add(cellIndex(size, m.x, m.y));
  return [...set].sort((a, b) => a - b);
}
