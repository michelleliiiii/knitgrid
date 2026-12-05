// Rotate and flip (ED-10 whole chart, ED-07 selections, CMP-06 objects; D-12:
// 90° steps and horizontal/vertical flips only). Missing stitches move with
// their cells (NS-04). Pure: always returns new arrays.

import type { PlacedChart } from '../model/types';
import { cellAspect } from '../gauge/aspect';
import type { ChartContent } from './edits';
import { transformImageWithChart } from './referenceImage';

export type Transform = 'rotateCW' | 'rotateCCW' | 'rotate180' | 'flipH' | 'flipV';

export interface Grid {
  width: number;
  height: number;
  cells: Uint8Array;
}

/** Whether a transform swaps width and height. */
export const swapsSize = (t: Transform) => t === 'rotateCW' || t === 'rotateCCW';

/** Where cell (x, y) of a w × h grid ends up. */
export function mapPoint(t: Transform, w: number, h: number, x: number, y: number): { x: number; y: number } {
  switch (t) {
    case 'rotateCW': return { x: h - 1 - y, y: x };
    case 'rotateCCW': return { x: y, y: w - 1 - x };
    case 'rotate180': return { x: w - 1 - x, y: h - 1 - y };
    case 'flipH': return { x: w - 1 - x, y };
    case 'flipV': return { x, y: h - 1 - y };
  }
}

export function transformGrid(g: Grid, t: Transform): Grid {
  const width = swapsSize(t) ? g.height : g.width;
  const height = swapsSize(t) ? g.width : g.height;
  const cells = new Uint8Array(width * height);
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      const p = mapPoint(t, g.width, g.height, x, y);
      cells[p.y * width + p.x] = g.cells[y * g.width + x]!;
    }
  }
  return { width, height, cells };
}

/**
 * An object placed on a chart, when the whole chart is transformed: its cells
 * transform with it and its position moves to where its rectangle lands.
 */
function transformObjectOnHost(o: PlacedChart, t: Transform, hostW: number, hostH: number): PlacedChart {
  const g = transformGrid(o, t);
  // The two opposite corners of the object's rectangle, transformed.
  const a = mapPoint(t, hostW, hostH, o.x, o.y);
  const b = mapPoint(t, hostW, hostH, o.x + o.width - 1, o.y + o.height - 1);
  return { ...o, ...g, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) };
}

/**
 * Transforms a whole chart (ED-10): its cells, its placed objects, and its
 * reference image, which turns with the chart (owner decision).
 */
export function transformChart(c: ChartContent, t: Transform): ChartContent {
  const g = transformGrid(c, t);
  return {
    ...c,
    ...g,
    objects: c.objects.map((o) => transformObjectOnHost(o, t, c.width, c.height)),
    referenceImage: c.referenceImage && transformImageWithChart(c.referenceImage, t, c.width, c.height, cellAspect(c.gauge)),
  };
}

/**
 * Transforms one object in place (CMP-06): it rotates around its centre, so its
 * centre stays (as nearly as whole cells allow) where it was.
 */
export function transformObject(o: PlacedChart, t: Transform): PlacedChart {
  const g = transformGrid(o, t);
  const cx2 = 2 * o.x + o.width; // twice the centre, in cells
  const cy2 = 2 * o.y + o.height;
  return { ...o, ...g, x: Math.round((cx2 - g.width) / 2), y: Math.round((cy2 - g.height) / 2) };
}
