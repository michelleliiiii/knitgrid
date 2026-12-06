// Row notes and the tags-and-notes timeline (owner 2026-12-06, plan D-23
// extension): a note is pinned to one row and shown while the knitter is on it.
// Pure functions; callers pass ids.

import type { KnitProject, RowNote, RowTag, UUID } from '../model/types';
import { tagEnd } from './tags';
import { totalRows } from './tracker';

/** Longest row note (UI limit). */
export const MAX_ROW_NOTE = 500;
/** Longest project note (UI limit). */
export const MAX_PROJECT_NOTES = 5000;

/** A row the note may sit on: 1 … total (any row ≥ 1 when there is no total). */
export function checkRowNote(p: KnitProject, row: number, text: string): 'text' | 'row' | null {
  const s = text.trim();
  if (s === '' || s.length > MAX_ROW_NOTE) return 'text';
  const max = totalRows(p) ?? Number.MAX_SAFE_INTEGER;
  if (!Number.isInteger(row) || row < 1 || row > max) return 'row';
  return null;
}

function withNotes(p: KnitProject, notes: RowNote[]): KnitProject {
  const q = { ...p };
  if (notes.length === 0) delete q.rowNotes;
  else q.rowNotes = [...notes].sort((a, b) => a.row - b.row);
  return q;
}

/** Adds a note at a row; an invalid note leaves the project unchanged. Notes stay sorted by row. */
export function addRowNote(p: KnitProject, id: UUID, row: number, text: string): KnitProject {
  if (checkRowNote(p, row, text)) return p;
  return withNotes(p, [...(p.rowNotes ?? []), { id, row, text: text.trim() }]);
}

export function updateRowNote(p: KnitProject, id: UUID, row: number, text: string): KnitProject {
  const notes = p.rowNotes ?? [];
  if (!notes.some((n) => n.id === id) || checkRowNote(p, row, text)) return p;
  return withNotes(p, notes.map((n) => (n.id === id ? { id, row, text: text.trim() } : n)));
}

export function deleteRowNote(p: KnitProject, id: UUID): KnitProject {
  const notes = p.rowNotes ?? [];
  return notes.some((n) => n.id === id) ? withNotes(p, notes.filter((n) => n.id !== id)) : p;
}

/** Notes pinned to `row`. */
export function notesAtRow(p: KnitProject, row: number): RowNote[] {
  return (p.rowNotes ?? []).filter((n) => n.row === row);
}

/** Sets the project-wide notes; empty text removes the field. */
export function setProjectNotes(p: KnitProject, text: string): KnitProject {
  const v = text.slice(0, MAX_PROJECT_NOTES);
  if (v.trim() === '') { const q = { ...p }; delete q.notes; return q; }
  return { ...p, notes: v };
}

export type TimelineItem =
  | { kind: 'tag'; row: number; tag: RowTag; here: boolean }
  | { kind: 'note'; row: number; note: RowNote; here: boolean };

/**
 * Tags and notes in one list sorted by row (a tag by its first row; at the same
 * row tags come before notes). `here` = it covers the current row.
 */
export function timeline(p: KnitProject): TimelineItem[] {
  const row = p.currentRow;
  const items: TimelineItem[] = [
    ...p.tags.map((tag) => ({ kind: 'tag' as const, row: tag.fromRow, tag, here: tag.fromRow <= row && row <= tagEnd(tag, row) })),
    ...(p.rowNotes ?? []).map((note) => ({ kind: 'note' as const, row: note.row, note, here: note.row === row })),
  ];
  return items.sort((a, b) => a.row - b.row || (a.kind === b.kind ? 0 : a.kind === 'tag' ? -1 : 1));
}
