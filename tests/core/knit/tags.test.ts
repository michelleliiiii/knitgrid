import { describe, expect, it } from 'vitest';
import { addTag, checkTag, closeTag, deleteTag, startTag, tagEnd, tagsAtRow, updateTag } from '../../../src/core/knit/tags';
import { createProject, goToRow } from '../../../src/core/knit/tracker';
import type { KnitProject } from '../../../src/core/model/types';
import { validateKnitProject } from '../../../src/core/model/validate';
import { NOW, uid } from '../../fixtures/example';

const counter = (totalRows?: number): KnitProject => createProject({ id: uid(1), now: NOW }, {
  name: 'Socks', chart: null, construction: 'loop', startSide: 'right', ...(totalRows !== undefined ? { totalRows } : {}),
});

describe('row tags (D-23, KNT-17)', () => {
  it('adds tags sorted by first row and checks the draft', () => {
    let p = counter(20);
    p = addTag(p, uid(3), { label: ' Heel ', fromRow: 10, toRow: 14, colorHex: '#AA3300' });
    p = addTag(p, uid(2), { label: 'Cuff', fromRow: 1, toRow: 8 });
    expect(p.tags.map((t) => t.label)).toEqual(['Cuff', 'Heel']);
    expect(p.tags[1]).toEqual({ id: uid(3), label: 'Heel', fromRow: 10, toRow: 14, colorHex: '#AA3300' });
    expect(validateKnitProject(p)).toEqual([]);
    expect(checkTag(p, { label: '', fromRow: 1, toRow: 2 })).toBe('label');
    expect(checkTag(p, { label: 'x'.repeat(41), fromRow: 1, toRow: 2 })).toBe('label');
    expect(checkTag(p, { label: 'A', fromRow: 3, toRow: 2 })).toBe('range');
    expect(checkTag(p, { label: 'A', fromRow: 0, toRow: 2 })).toBe('range');
    expect(checkTag(p, { label: 'A', fromRow: 1, toRow: 21 })).toBe('range');
    expect(checkTag(counter(), { label: 'A', fromRow: 1, toRow: 999 })).toBeNull();
    expect(checkTag(p, { label: 'A', fromRow: 1, toRow: 2, colorHex: 'red' })).toBe('color');
    expect(addTag(p, uid(4), { label: '', fromRow: 1, toRow: 1 })).toBe(p);
  });

  it('updates and deletes', () => {
    let p = addTag(counter(20), uid(2), { label: 'Cuff', fromRow: 1, toRow: 8 });
    p = updateTag(p, uid(2), { label: 'Rib', fromRow: 2, toRow: 9 });
    expect(p.tags).toEqual([{ id: uid(2), label: 'Rib', fromRow: 2, toRow: 9 }]);
    expect(updateTag(p, uid(2), { label: 'Rib', fromRow: 9, toRow: 2 })).toBe(p);
    expect(updateTag(p, uid(9), { label: 'X', fromRow: 1, toRow: 1 })).toBe(p);
    expect(deleteTag(p, uid(2)).tags).toEqual([]);
    expect(deleteTag(p, uid(9))).toBe(p);
  });

  it('a started tag grows with the knitting until it is closed', () => {
    let p = goToRow(counter(), 5);
    p = startTag(p, uid(2), 'Pattern A');
    expect(p.tags[0]).toEqual({ id: uid(2), label: 'Pattern A', fromRow: 5, toRow: 5, open: true });
    expect(validateKnitProject(p)).toEqual([]);
    p = goToRow(p, 9);
    expect(tagEnd(p.tags[0]!, p.currentRow)).toBe(9);
    expect(tagsAtRow(p, 7).map((t) => t.id)).toEqual([uid(2)]);
    expect(tagsAtRow(p, 10)).toEqual([]);
    p = closeTag(p, uid(2));
    expect(p.tags[0]).toEqual({ id: uid(2), label: 'Pattern A', fromRow: 5, toRow: 9 });
    expect(closeTag(p, uid(2))).toBe(p);
  });

  it('closing after going back keeps at least the first row; finished projects cannot start one', () => {
    let p = startTag(goToRow(counter(10), 6), uid(2), 'B');
    p = closeTag(goToRow(p, 3), uid(2));
    expect(p.tags[0]).toMatchObject({ fromRow: 6, toRow: 6 });
    const done = goToRow(counter(10), 11);
    expect(startTag(done, uid(3), 'C')).toBe(done);
  });

  it('an open tag keeps its start when edited', () => {
    let p = startTag(goToRow(counter(), 4), uid(2), 'B');
    p = updateTag(p, uid(2), { label: 'Body', fromRow: 3, toRow: 99 });
    expect(p.tags[0]).toEqual({ id: uid(2), label: 'Body', fromRow: 3, toRow: 3, open: true });
  });

  it('rejects a non-boolean open flag', () => {
    const p = { ...counter(), tags: [{ id: uid(2), label: 'X', fromRow: 1, toRow: 1, open: 'yes' }] };
    expect(validateKnitProject(p).map((i) => i.code)).toContain('type');
  });
});

describe('counter-only total (KNT-16)', () => {
  it('sets, clears and clamps', async () => {
    const { setTotalRows } = await import('../../../src/core/knit/tracker');
    const p = goToRow(counter(), 30);
    expect(setTotalRows(p, 40).totalRows).toBe(40);
    expect(setTotalRows(p, 10)).toMatchObject({ totalRows: 10, currentRow: 11 });
    expect('totalRows' in setTotalRows(counter(5), null)).toBe(false);
    expect(setTotalRows(p, 0)).toBe(p);
    expect(setTotalRows(p, null)).toBe(p);
  });
});
