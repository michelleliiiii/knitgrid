// Cell positions in storage coordinates (x = 0 left, y = 0 top; plan §2.2).

import { MAX_BRUSH_SIZE, MIN_BRUSH_SIZE } from '../model/constants';

export interface Point { x: number; y: number }
export interface Size { width: number; height: number }

export const cellIndex = (s: Size, x: number, y: number) => y * s.width + x;
export const inBounds = (s: Size, x: number, y: number) => x >= 0 && y >= 0 && x < s.width && y < s.height;

/**
 * Cells on a straight line from a to b, both included (Bresenham), so a fast
 * finger drag paints without gaps (ED-01).
 */
export function lineCells(a: Point, b: Point): Point[] {
  const out: Point[] = [];
  let x = a.x;
  let y = a.y;
  const dx = Math.abs(b.x - a.x);
  const dy = -Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push({ x, y });
    if (x === b.x && y === b.y) return out;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

export function clampBrush(size: number): number {
  return Math.min(MAX_BRUSH_SIZE, Math.max(MIN_BRUSH_SIZE, Math.round(size)));
}

/**
 * Cells covered by a square brush of `size` at p (ED-01). Odd sizes are centred
 * on p; even sizes extend one more cell to the right and down.
 */
export function brushCells(p: Point, size: number): Point[] {
  const s = clampBrush(size);
  const start = -Math.floor((s - 1) / 2);
  const out: Point[] = [];
  for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) out.push({ x: p.x + start + dx, y: p.y + start + dy });
  return out;
}
