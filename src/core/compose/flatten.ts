// Flattening, conflicts and merging (plan §6.6, CMP-10 to CMP-13, NS-07, A-18).
// - Visible objects paint over the base in stacking order; the topmost wins (CMP-11).
// - Cells outside the chart are clipped.
// - A missing base cell stays missing even when an object covers it (A-18).
// - A conflict is a cell where two or more visible objects have different
//   non-transparent colors; the base never creates conflicts (D-11).

import { NO_STITCH, TRANSPARENT } from '../model/constants';
import type { PlacedChart, UUID } from '../model/types';
import type { ChartContent } from '../chart/edits';
import { fail, ok, type OpResult } from '../chart/result';

type Host = Pick<ChartContent, 'width' | 'height' | 'cells' | 'objects'>;

/** Calls `fn(index, value)` for every non-transparent object cell inside the chart. */
function forEachCell(host: Host, o: PlacedChart, fn: (index: number, value: number) => void): void {
  const x0 = Math.max(0, o.x), x1 = Math.min(host.width, o.x + o.width);
  const y0 = Math.max(0, o.y), y1 = Math.min(host.height, o.y + o.height);
  for (let y = y0; y < y1; y++) {
    const row = (y - o.y) * o.width - o.x;
    for (let x = x0; x < x1; x++) {
      const v = o.cells[row + x]!;
      if (v !== TRANSPARENT) fn(y * host.width + x, v);
    }
  }
}

/** Paints `objects` (bottom → top) into a copy of `cells`. */
function bake(host: Host, cells: Uint8Array, objects: readonly PlacedChart[]): Uint8Array {
  const out = cells.slice();
  for (const o of objects) {
    forEachCell(host, o, (i, v) => { if (cells[i] !== NO_STITCH) out[i] = v; });
  }
  return out;
}

/** CMP-11, CMP-13: what is knitted — base plus visible objects, without merging. */
export function flatten(host: Host): Uint8Array {
  return host.objects.length === 0 ? host.cells : bake(host, host.cells, host.objects.filter((o) => o.visible));
}

/** CMP-10: cell indices (ascending) where visible objects disagree. Missing base cells are skipped. */
export function conflictCells(host: Host): Uint32Array {
  const visible = host.objects.filter((o) => o.visible);
  if (visible.length < 2) return new Uint32Array(0);
  const first = new Uint8Array(host.width * host.height).fill(TRANSPARENT);
  const clash = new Uint8Array(first.length);
  for (const o of visible) {
    forEachCell(host, o, (i, v) => {
      if (first[i] === TRANSPARENT) first[i] = v;
      else if (first[i] !== v) clash[i] = 1;
    });
  }
  const out: number[] = [];
  for (let i = 0; i < clash.length; i++) if (clash[i] && host.cells[i] !== NO_STITCH) out.push(i);
  return Uint32Array.from(out);
}

/** CMP-10 "Next conflict": the first conflict after `current` (wrapping), or null when none. */
export function nextConflict(conflicts: Uint32Array, current: number | null): number | null {
  if (conflicts.length === 0) return null;
  if (current === null) return conflicts[0]!;
  for (const i of conflicts) if (i > current) return i;
  return conflicts[0]!;
}

/** CMP-12: bakes all visible objects into the base and removes them; hidden ones stay. */
export function mergeDown(host: ChartContent): OpResult {
  const visible = host.objects.filter((o) => o.visible);
  if (visible.length === 0) return fail('notAllowed');
  return ok({ ...host, cells: bake(host, host.cells, visible), objects: host.objects.filter((o) => !o.visible) });
}

/** CMP-12 (D-13): bakes only this object into the base and removes it. */
export function mergeObject(host: ChartContent, id: UUID): OpResult {
  const o = host.objects.find((p) => p.id === id);
  if (!o) return fail('unknownObject');
  return ok({ ...host, cells: bake(host, host.cells, [o]), objects: host.objects.filter((p) => p.id !== id) });
}
