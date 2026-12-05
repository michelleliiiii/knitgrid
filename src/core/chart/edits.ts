// Chart edits as commands (plan §4.4, §4.7). Every change to a chart is an Edit
// that can be applied forwards (redo) or backwards (undo); undo/redo, autosave and
// tests share this one path.
// - 'cells': painting (strokes, fills, shapes) records only the changed cells.
// - 'state': structural changes (resize, rotate, palette, type...) keep the
//   chart's editable state before and after.

import type { Chart } from '../model/types';

/** Changed cells: positions in the cell array with their old and new values. */
export interface CellDiff {
  indices: Uint32Array;
  before: Uint8Array;
  after: Uint8Array;
}

/** The parts of a chart that edits may change (not id, name, timestamps or folder). */
export type ChartContent = Pick<
  Chart,
  'type' | 'width' | 'height' | 'gauge' | 'palette' | 'backgroundColorId' | 'cells' |
  'startSide' | 'guideInterval' | 'referenceImage' | 'objects'
>;

export type Edit =
  | { kind: 'cells'; diff: CellDiff }
  | { kind: 'state'; before: ChartContent; after: ChartContent };

export function contentOf(c: Chart): ChartContent {
  return {
    type: c.type, width: c.width, height: c.height, gauge: c.gauge, palette: c.palette,
    backgroundColorId: c.backgroundColorId, cells: c.cells, startSide: c.startSide,
    guideInterval: c.guideInterval, referenceImage: c.referenceImage, objects: c.objects,
  };
}

/** A diff is empty when no cell actually changed. */
export function isEmptyDiff(d: CellDiff): boolean {
  return d.indices.length === 0;
}

/**
 * Builds a diff from a list of (index, new value) writes against `cells`.
 * Later writes to the same index win; unchanged cells are left out.
 */
export function diffFromWrites(cells: Uint8Array, indices: ArrayLike<number>, value: number | ArrayLike<number>): CellDiff {
  const final = new Map<number, number>();
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i]!;
    final.set(idx, typeof value === 'number' ? value : value[i]!);
  }
  const idx: number[] = [];
  const before: number[] = [];
  const after: number[] = [];
  for (const [i, v] of [...final].sort((a, b) => a[0] - b[0])) {
    if (cells[i] !== v) { idx.push(i); before.push(cells[i]!); after.push(v); }
  }
  return { indices: Uint32Array.from(idx), before: Uint8Array.from(before), after: Uint8Array.from(after) };
}

/** Writes one side of a diff into a copy of `cells`. */
export function applyDiff(cells: Uint8Array, diff: CellDiff, direction: 'redo' | 'undo'): Uint8Array {
  const out = cells.slice();
  const values = direction === 'redo' ? diff.after : diff.before;
  for (let i = 0; i < diff.indices.length; i++) out[diff.indices[i]!] = values[i]!;
  return out;
}

/** Applies an edit (redo) or reverses it (undo), returning a new chart object. */
export function applyEdit(chart: Chart, edit: Edit, direction: 'redo' | 'undo' = 'redo'): Chart {
  if (edit.kind === 'cells') return { ...chart, cells: applyDiff(chart.cells, edit.diff, direction) };
  return { ...chart, ...(direction === 'redo' ? edit.after : edit.before) };
}

/** A structural edit from the chart before and the content after. */
export function stateEdit(before: Chart, after: ChartContent): Edit {
  return { kind: 'state', before: contentOf(before), after };
}
