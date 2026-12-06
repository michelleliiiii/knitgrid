// Tool rules (ED-01 to ED-05, D-05, NS-03).
// - Pen paints the selected pen value: a palette color that is not the
//   background, or Missing (NO_STITCH) in Simple charts.
// - Eraser paints the background.
// - Eyedropper: a background cell selects the eraser; a missing cell selects the
//   Missing swatch; any other color becomes the pen color.

import { NO_STITCH } from '../model/constants';
import type { Chart } from '../model/types';

export type Tool = 'pen' | 'eraser' | 'fill' | 'eyedropper' | 'shape' | 'select';
export const TOOLS: readonly Tool[] = ['pen', 'eraser', 'fill', 'eyedropper', 'shape', 'select'];

/** What the pen paints: a palette id, or NO_STITCH for the Missing swatch. */
export type PenValue = number;

type ChartLike = Pick<Chart, 'type' | 'palette' | 'backgroundColorId'>;

/** Whether `v` may be chosen as the pen value on this chart. */
export function isValidPen(c: ChartLike, v: PenValue): boolean {
  if (v === NO_STITCH) return c.type === 'simple';
  return v !== c.backgroundColorId && c.palette.some((p) => p.id === v);
}

/** The first usable pen color (the first non-background palette color). */
export function defaultPen(c: ChartLike): PenValue {
  return c.palette.find((p) => p.id !== c.backgroundColorId)?.id ?? c.backgroundColorId;
}

/** A pen that is still valid after the chart changed (colors removed, type switched). */
export function keepValidPen(c: ChartLike, v: PenValue): PenValue {
  return isValidPen(c, v) ? v : defaultPen(c);
}

/** The value painted by pen, eraser, fill and shapes. Fill and shapes use the pen value. */
export function paintValue(c: ChartLike, tool: Tool, pen: PenValue): number {
  return tool === 'eraser' ? c.backgroundColorId : keepValidPen(c, pen);
}

/** What the eyedropper does with the value of the picked cell. */
export function eyedropperPick(c: ChartLike, cellValue: number): { tool: Tool; pen?: PenValue } {
  if (cellValue === c.backgroundColorId) return { tool: 'eraser' };
  if (cellValue === NO_STITCH && c.type === 'simple') return { tool: 'pen', pen: NO_STITCH };
  if (c.palette.some((p) => p.id === cellValue)) return { tool: 'pen', pen: cellValue };
  return { tool: 'pen' };
}
