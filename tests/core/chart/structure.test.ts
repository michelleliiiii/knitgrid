import { describe, expect, it } from 'vitest';
import {
  anchoredWindow, clearChart, deleteColumns, deleteRows, insertColumns, insertRows, resizeWindow,
} from '../../../src/core/chart/structure';
import type { ChartContent } from '../../../src/core/chart/edits';
import type { OpResult } from '../../../src/core/chart/result';
import { NO_STITCH } from '../../../src/core/model/constants';
import { rowsOf } from './draw';
import { simple, valid } from './content';

const ok = (r: OpResult): ChartContent => {
  if (!r.ok) throw new Error(r.error);
  return r.content;
};
const rows = (c: ChartContent) => rowsOf(c, c.cells);
const c = simple(['123', '312', '231']);

describe('insert and delete rows/columns (ED-11)', () => {
  it('inserts background rows at the top, middle and bottom', () => {
    expect(rows(ok(insertRows(c, 0, 1)))).toEqual(['000', '123', '312', '231']);
    expect(rows(ok(insertRows(c, 1, 2)))).toEqual(['123', '000', '000', '312', '231']);
    expect(rows(ok(insertRows(c, 3, 1)))).toEqual(['123', '312', '231', '000']);
  });
  it('inserts columns, optionally as missing stitches in Simple charts (A-20)', () => {
    expect(rows(ok(insertColumns(c, 1, 1)))).toEqual(['1023', '3012', '2031']);
    const m = ok(insertColumns(c, 0, 1, { fillMissing: true }));
    expect(m.cells[0]).toBe(NO_STITCH);
    expect(insertColumns({ ...c, type: 'double-knitting' }, 0, 1, { fillMissing: true })).toEqual({ ok: false, error: 'missingInDoubleKnitting' });
  });
  it('deletes rows and columns (first, middle, last)', () => {
    expect(rows(ok(deleteRows(c, 0, 1)))).toEqual(['312', '231']);
    expect(rows(ok(deleteRows(c, 2, 1)))).toEqual(['123', '312']);
    expect(rows(ok(deleteColumns(c, 1, 1)))).toEqual(['13', '32', '21']);
    expect(rows(ok(deleteColumns(c, 2, 1)))).toEqual(['12', '31', '23']);
  });
  it('refuses removing everything or going past the limits (D-09)', () => {
    expect(deleteRows(c, 0, 3)).toEqual({ ok: false, error: 'tooSmall' });
    expect(deleteRows(c, 2, 2)).toEqual({ ok: false, error: 'outOfRange' });
    const wide = simple(['0'.repeat(500)]);
    expect(insertColumns(wide, 0, 1)).toEqual({ ok: false, error: 'tooLarge' });
  });
  it('keeps missing stitches in place (NS-04)', () => {
    const s = { ...c, cells: c.cells.slice() };
    s.cells[4] = NO_STITCH;
    expect(ok(insertRows(s, 0, 1)).cells[7]).toBe(NO_STITCH);
  });
  it('results are valid charts', () => {
    expect(valid(ok(insertRows(c, 1, 2)))).toEqual([]);
    expect(valid(ok(deleteColumns(c, 0, 2)))).toEqual([]);
  });
});

describe('resize and crop (ED-12)', () => {
  it('enlarges with background, keeping the chosen anchor', () => {
    const w = anchoredWindow(c, 5, 4, 'center', 'end');
    expect(w).toEqual({ left: -1, top: -1, width: 5, height: 4 });
    expect(rows(ok(resizeWindow(c, w.left, w.top, w.width, w.height)))).toEqual(['00000', '01230', '03120', '02310']);
  });
  it('crops to a window', () => {
    expect(rows(ok(resizeWindow(c, 1, 1, 2, 2)))).toEqual(['12', '31']);
  });
  it('anchors: start keeps top-left, end keeps bottom-right', () => {
    expect(anchoredWindow(c, 2, 2, 'start', 'start')).toEqual({ left: 0, top: 0, width: 2, height: 2 });
    expect(anchoredWindow(c, 2, 2, 'end', 'end')).toEqual({ left: 1, top: 1, width: 2, height: 2 });
  });
  it('can fill new area with missing stitches, and respects the limits', () => {
    expect(ok(resizeWindow(c, 0, 0, 4, 3, { fillMissing: true })).cells[3]).toBe(NO_STITCH);
    expect(resizeWindow(c, 0, 0, 501, 3)).toEqual({ ok: false, error: 'tooLarge' });
    expect(resizeWindow(c, 0, 0, 0, 3)).toEqual({ ok: false, error: 'tooSmall' });
  });
});

describe('clear (ED-13)', () => {
  it('fills every cell with the background', () => {
    expect(rows(clearChart(c))).toEqual(['000', '000', '000']);
  });
});
