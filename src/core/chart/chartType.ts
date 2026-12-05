// Switching chart type (D-06, ED-15, §5.4, NS-05, A-19).
// - To Simple: always allowed, nothing else changes.
// - To Double knitting: exactly two colors are kept. With more than two colors
//   the user chooses which two to keep (the background must be one of them) and
//   which kept color each other color becomes. Missing-stitch cells are not
//   allowed: the user may convert them to background first, or cancel.

import { DK_PALETTE_SIZE, NO_STITCH } from '../model/constants';
import type { ChartContent } from './edits';
import { cellCounts, mapChartCells } from './palette';
import { fail, ok, type OpResult } from './result';

export function toSimple(c: ChartContent): ChartContent {
  return { ...c, type: 'simple' };
}

export interface DoubleKnittingPlan {
  /** The two palette ids to keep; one must be the background. */
  keep: [number, number];
  /** For every other palette id: the kept id its cells become. Unused colors may be left out. */
  map: Record<number, number>;
  /** Turn missing-stitch cells into the background (A-19). */
  convertMissing: boolean;
}

/** True when switching to double knitting needs the mapping dialog. */
export function needsDoubleKnittingMapping(c: ChartContent): boolean {
  return c.palette.length > DK_PALETTE_SIZE;
}

/** A starting suggestion for the dialog: the background plus the most used other color. */
export function suggestDoubleKnittingPlan(c: ChartContent): DoubleKnittingPlan {
  const counts = cellCounts(c.cells);
  const others = c.palette.filter((p) => p.id !== c.backgroundColorId)
    .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
  const second = others[0]!.id;
  const map: Record<number, number> = {};
  for (const p of others.slice(1)) map[p.id] = second;
  return { keep: [c.backgroundColorId, second], map, convertMissing: false };
}

export function toDoubleKnitting(c: ChartContent, plan?: DoubleKnittingPlan): OpResult {
  let next = c;
  if (c.cells.includes(NO_STITCH)) {
    if (!plan?.convertMissing) return fail('missingInDoubleKnitting');
    next = mapChartCells(next, new Map([[NO_STITCH, c.backgroundColorId]]));
  }
  if (c.palette.length === DK_PALETTE_SIZE) return ok({ ...next, type: 'double-knitting' });
  if (!plan) return fail('invalidMapping');

  const [a, b] = plan.keep;
  const ids = new Set(c.palette.map((p) => p.id));
  if (a === b || !ids.has(a) || !ids.has(b) || (a !== c.backgroundColorId && b !== c.backgroundColorId)) {
    return fail('invalidMapping');
  }
  const map = new Map<number, number>();
  for (const p of c.palette) {
    if (p.id === a || p.id === b) continue;
    const to = plan.map[p.id];
    const used = next.cells.includes(p.id) || next.objects.some((o) => o.cells.includes(p.id));
    if (to === undefined) {
      if (used) return fail('invalidMapping');
      continue;
    }
    if (to !== a && to !== b) return fail('invalidMapping');
    map.set(p.id, to);
  }
  next = mapChartCells(next, map);
  return ok({ ...next, type: 'double-knitting', palette: next.palette.filter((p) => p.id === a || p.id === b) });
}
