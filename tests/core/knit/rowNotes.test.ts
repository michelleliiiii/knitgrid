import { describe, expect, it } from 'vitest';
import {
  addRowNote, checkRowNote, deleteRowNote, MAX_ROW_NOTE, notesAtRow, setProjectNotes, timeline, updateRowNote,
} from '../../../src/core/knit/rowNotes';
import { addTag, startTag } from '../../../src/core/knit/tags';
import { createProject, goToRow } from '../../../src/core/knit/tracker';
import { validateKnitProject } from '../../../src/core/model/validate';
import { NOW, uid } from '../../fixtures/example';

const counter = (total?: number) => {
  const p = createProject({ id: uid(1), now: NOW }, { name: 'Socks', chart: null, construction: 'loop', startSide: 'right' });
  return total === undefined ? p : { ...p, totalRows: total };
};

describe('row notes (owner 2026-12-06)', () => {
  it('adds, edits and deletes notes, sorted by row', () => {
    let p = addRowNote(counter(), uid(10), 25, '  switch to 4 mm  ');
    p = addRowNote(p, uid(11), 3, 'cast on 64');
    expect(p.rowNotes).toEqual([{ id: uid(11), row: 3, text: 'cast on 64' }, { id: uid(10), row: 25, text: 'switch to 4 mm' }]);
    expect(validateKnitProject(p)).toEqual([]);
    p = updateRowNote(p, uid(11), 30, 'heel');
    expect(p.rowNotes!.map((n) => n.row)).toEqual([25, 30]);
    expect(notesAtRow(p, 30)[0]!.text).toBe('heel');
    p = deleteRowNote(deleteRowNote(p, uid(10)), uid(11));
    expect(p.rowNotes).toBeUndefined();
    expect(validateKnitProject(p)).toEqual([]);
  });

  it('refuses empty or too long text and rows outside the project', () => {
    const p = counter(40);
    expect(checkRowNote(p, 5, '   ')).toBe('text');
    expect(checkRowNote(p, 5, 'x'.repeat(MAX_ROW_NOTE + 1))).toBe('text');
    expect(checkRowNote(p, 0, 'a')).toBe('row');
    expect(checkRowNote(p, 41, 'a')).toBe('row');
    expect(checkRowNote(counter(), 999, 'a')).toBeNull();
    expect(addRowNote(p, uid(10), 41, 'a')).toBe(p);
    expect(updateRowNote(p, uid(99), 2, 'a')).toBe(p);
  });

  it('validates stored row notes', () => {
    const bad = { ...counter(), rowNotes: [{ id: uid(10), row: 0, text: '' }] };
    expect(validateKnitProject(bad).map((i) => i.path)).toEqual(['rowNotes.0.row', 'rowNotes.0.text']);
  });

  it('project notes: empty text removes the field', () => {
    const p = setProjectNotes(counter(), 'Gift for Ana');
    expect(p.notes).toBe('Gift for Ana');
    expect(setProjectNotes(p, '  ').notes).toBeUndefined();
  });

  it('timeline mixes tags and notes by row and marks the current row', () => {
    let p = goToRow(counter(), 20);
    p = addTag(p, uid(20), { label: 'Ribbing', fromRow: 1, toRow: 10 });
    p = startTag(p, uid(21), 'Leg');
    p = addRowNote(p, uid(22), 20, 'try on');
    p = addRowNote(p, uid(23), 5, 'check gauge');
    const items = timeline(p);
    expect(items.map((i) => [i.kind, i.row, i.here])).toEqual([
      ['tag', 1, false], ['note', 5, false], ['tag', 20, true], ['note', 20, true],
    ]);
  });
});
