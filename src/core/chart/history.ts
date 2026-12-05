// Undo/redo history for one open chart (plan §4.7, ED-17): in memory only,
// at most 200 steps, cleared when the chart is closed.

import { MAX_UNDO_STEPS } from '../model/constants';
import type { Chart } from '../model/types';
import { applyEdit, type Edit } from './edits';

export interface History {
  past: Edit[];
  future: Edit[];
}

export const emptyHistory = (): History => ({ past: [], future: [] });

export const canUndo = (h: History) => h.past.length > 0;
export const canRedo = (h: History) => h.future.length > 0;

/** Applies a new edit and records it; a new edit clears the redo list. */
export function perform(chart: Chart, history: History, edit: Edit, limit = MAX_UNDO_STEPS): { chart: Chart; history: History } {
  const past = [...history.past, edit];
  if (past.length > limit) past.splice(0, past.length - limit);
  return { chart: applyEdit(chart, edit, 'redo'), history: { past, future: [] } };
}

/** Records an edit whose result is already in `chart` (e.g. a stroke painted live). */
export function record(history: History, edit: Edit, limit = MAX_UNDO_STEPS): History {
  const past = [...history.past, edit];
  if (past.length > limit) past.splice(0, past.length - limit);
  return { past, future: [] };
}

export function undo(chart: Chart, history: History): { chart: Chart; history: History } {
  const edit = history.past.at(-1);
  if (!edit) return { chart, history };
  return {
    chart: applyEdit(chart, edit, 'undo'),
    history: { past: history.past.slice(0, -1), future: [edit, ...history.future] },
  };
}

export function redo(chart: Chart, history: History): { chart: Chart; history: History } {
  const edit = history.future[0];
  if (!edit) return { chart, history };
  return {
    chart: applyEdit(chart, edit, 'redo'),
    history: { past: [...history.past, edit], future: history.future.slice(1) },
  };
}
