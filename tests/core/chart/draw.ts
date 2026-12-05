// Test helpers: draw cells as text so shapes are easy to read in tests.
import type { Point, Size } from '../../../src/core/chart/geometry';

/** Rows of '#' (in the set) and '.' (not). */
export function picture(size: Size, points: Point[]): string[] {
  const rows = Array.from({ length: size.height }, () => Array<string>(size.width).fill('.'));
  for (const p of points) if (p.x >= 0 && p.y >= 0 && p.x < size.width && p.y < size.height) rows[p.y]![p.x] = '#';
  return rows.map((r) => r.join(''));
}

/** Cells drawn as digits per row (values 0-9). */
export function rowsOf(size: Size, cells: Uint8Array): string[] {
  const out: string[] = [];
  for (let y = 0; y < size.height; y++) out.push(Array.from(cells.subarray(y * size.width, (y + 1) * size.width)).join(''));
  return out;
}

export function cellsFrom(rows: string[]): Uint8Array {
  return Uint8Array.from(rows.join('').split('').map(Number));
}
