// Tool rules (ED-01 to ED-05, D-05, NS-03; owner's toolbar change 2026-12-05).
// - Pen paints the selected pen value: any palette color, the background
//   included (the background pen is the eraser), or Missing (NO_STITCH) in
//   Simple charts. Fill, shapes and "fill selection" use the same value.
// - Eyedropper: the picked cell's value becomes the pen value.
// - Mirror: drag the mirror axes; Transform: whole-chart rotate/flip/clear;
//   Insert: shapes now, reference image and small charts later.

import { NO_STITCH } from '../model/constants';
import type { Chart } from '../model/types';

export type Tool = 'pen' | 'fill' | 'eyedropper' | 'insert' | 'select' | 'mirror' | 'transform';
export const TOOLS: readonly Tool[] = ['pen', 'fill', 'eyedropper', 'insert', 'select', 'mirror', 'transform'];

/** Tool bar buttons: Fill and Pick share one button (switched in the options row). */
export type ToolButton = Exclude<Tool, 'eyedropper'>;
export const TOOL_BUTTONS: readonly ToolButton[] = ['pen', 'fill', 'insert', 'select', 'mirror', 'transform'];

/** The tool bar button that shows `tool` as active. */
export const buttonFor = (tool: Tool): ToolButton => (tool === 'eyedropper' ? 'fill' : tool);

/** Tools whose touches paint with the pen value (a palette tap switches other tools to the pen). */
export const paintsWithPen = (tool: Tool): boolean => tool === 'pen' || tool === 'fill' || tool === 'insert' || tool === 'select';

/** What the pen paints: a palette id, or NO_STITCH for the Missing swatch. */
export type PenValue = number;

type ChartLike = Pick<Chart, 'type' | 'palette' | 'backgroundColorId'>;

/** Whether `v` may be chosen as the pen value on this chart. */
export function isValidPen(c: ChartLike, v: PenValue): boolean {
  if (v === NO_STITCH) return c.type === 'simple';
  return c.palette.some((p) => p.id === v);
}

/** The first usable pen color (the first non-background palette color). */
export function defaultPen(c: ChartLike): PenValue {
  return c.palette.find((p) => p.id !== c.backgroundColorId)?.id ?? c.backgroundColorId;
}

/** A pen that is still valid after the chart changed (colors removed, type switched). */
export function keepValidPen(c: ChartLike, v: PenValue): PenValue {
  return isValidPen(c, v) ? v : defaultPen(c);
}

/** The value painted by pen, fill, shapes and "fill selection". */
export function paintValue(c: ChartLike, pen: PenValue): number {
  return keepValidPen(c, pen);
}

/** The pen value the eyedropper picks from a cell, or null when nothing usable is there. */
export function eyedropperPick(c: ChartLike, cellValue: number): PenValue | null {
  return isValidPen(c, cellValue) ? cellValue : null;
}
