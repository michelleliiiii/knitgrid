// Row tags (plan D-23, KNT-14, KNT-17): labelled row ranges in chart and
// counter-only projects. Pure functions; callers pass ids.

import type { KnitProject, RowTag, UUID } from '../model/types';
import { totalRows } from './tracker';

/** Longest tag label (UI limit). */
export const MAX_TAG_LABEL = 40;

export type TagProblem = 'label' | 'range' | 'color';

export interface TagDraft {
  label: string;
  colorHex?: string;
  fromRow: number;
  toRow: number;
}

const HEX = /^#[0-9A-F]{6}$/;

/** Checks a draft against the project (rows 1 … total when the project has a total). */
export function checkTag(p: KnitProject, d: TagDraft): TagProblem | null {
  const label = d.label.trim();
  if (label === '' || label.length > MAX_TAG_LABEL) return 'label';
  if (d.colorHex !== undefined && !HEX.test(d.colorHex)) return 'color';
  const max = totalRows(p) ?? Number.MAX_SAFE_INTEGER;
  if (!Number.isInteger(d.fromRow) || !Number.isInteger(d.toRow) || d.fromRow < 1 || d.fromRow > d.toRow || d.toRow > max) return 'range';
  return null;
}

function toTag(id: UUID, d: TagDraft, open: boolean): RowTag {
  const t: RowTag = { id, label: d.label.trim(), fromRow: d.fromRow, toRow: d.toRow };
  if (d.colorHex !== undefined) t.colorHex = d.colorHex;
  if (open) t.open = true;
  return t;
}

/** Adds a tag; an invalid draft leaves the project unchanged. Tags stay sorted by first row. */
export function addTag(p: KnitProject, id: UUID, d: TagDraft): KnitProject {
  if (checkTag(p, d)) return p;
  return { ...p, tags: sortTags([...p.tags, toTag(id, d, false)]) };
}

/** Replaces a tag's label, color and range (an open tag stays open; its start can change). */
export function updateTag(p: KnitProject, id: UUID, d: TagDraft): KnitProject {
  const old = p.tags.find((t) => t.id === id);
  if (!old) return p;
  const draft = old.open ? { ...d, toRow: d.fromRow } : d;
  if (checkTag(p, draft)) return p;
  return { ...p, tags: sortTags(p.tags.map((t) => (t.id === id ? toTag(id, draft, !!old.open) : t))) };
}

export function deleteTag(p: KnitProject, id: UUID): KnitProject {
  return p.tags.some((t) => t.id === id) ? { ...p, tags: p.tags.filter((t) => t.id !== id) } : p;
}

/**
 * KNT-17 quick action: a tag that starts at the current row and stays open
 * (it grows with the knitting) until it is closed. Stored with toRow = fromRow
 * and `open: true`. Not possible on a finished project.
 */
export function startTag(p: KnitProject, id: UUID, label: string, colorHex?: string): KnitProject {
  const total = totalRows(p);
  if (total !== null && p.currentRow > total) return p;
  const d: TagDraft = { label, fromRow: p.currentRow, toRow: p.currentRow, ...(colorHex !== undefined ? { colorHex } : {}) };
  if (checkTag(p, d)) return p;
  return { ...p, tags: sortTags([...p.tags, toTag(id, d, true)]) };
}

/** Closes an open tag at the current row (inclusive), or at its first row if the knitter went back. */
export function closeTag(p: KnitProject, id: UUID): KnitProject {
  const tag = p.tags.find((t) => t.id === id);
  if (!tag?.open) return p;
  const total = totalRows(p);
  const last = Math.max(tag.fromRow, total === null ? p.currentRow : Math.min(p.currentRow, total));
  const closed: RowTag = { ...tag, toRow: last };
  delete closed.open;
  return { ...p, tags: p.tags.map((t) => (t.id === id ? closed : t)) };
}

/** The last row a tag covers now: an open tag reaches the current row. */
export function tagEnd(tag: RowTag, currentRow: number): number {
  return tag.open ? Math.max(tag.fromRow, currentRow) : tag.toRow;
}

/** Tags that contain `row` (KNT-14 chip, KNT-17 highlight), in list order. */
export function tagsAtRow(p: KnitProject, row: number): RowTag[] {
  return p.tags.filter((t) => t.fromRow <= row && row <= tagEnd(t, p.currentRow));
}

function sortTags(tags: RowTag[]): RowTag[] {
  return [...tags].sort((a, b) => a.fromRow - b.fromRow || a.toRow - b.toRow);
}
