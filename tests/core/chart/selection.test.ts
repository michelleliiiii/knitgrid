import { describe, expect, it } from 'vitest';
import {
  clipRect, cutSelection, fillRectDiff, liftSelection, moveSelectionDiff, pasteDiff, transformSelectionDiff,
} from '../../../src/core/chart/selection';
import { applyDiff } from '../../../src/core/chart/edits';
import { NO_STITCH } from '../../../src/core/model/constants';
import { cellsFrom, rowsOf } from './draw';

const size = { width: 5, height: 3 };
const cells = cellsFrom(['12000', '30000', '00000']);
const after = (d: { indices: Uint32Array; before: Uint8Array; after: Uint8Array }) => rowsOf(size, applyDiff(cells, d, 'redo'));
const sel = { x: 0, y: 0, width: 2, height: 2 };
const bg = { background: 0 };

describe('selection (ED-07)', () => {
  it('clips to the chart', () => {
    expect(clipRect(size, { x: 3, y: -1, width: 5, height: 5 })).toEqual({ x: 3, y: 0, width: 2, height: 3 });
    expect(clipRect(size, { x: 9, y: 9, width: 2, height: 2 })).toBeNull();
  });

  it('copy and paste; background is transparent by default', () => {
    const g = liftSelection(size, cells, sel);
    expect(Array.from(g.cells)).toEqual([1, 2, 3, 0]);
    const target = cellsFrom(['00000', '00099', '00099']);
    const d = pasteDiff(size, target, g, 3, 1, bg);
    expect(rowsOf(size, applyDiff(target, d, 'redo'))).toEqual(['00000', '00012', '00039']);
    const opaque = pasteDiff(size, target, g, 3, 1, { background: 0, transparentBackground: false });
    expect(rowsOf(size, applyDiff(target, opaque, 'redo'))[2]).toBe('00030');
  });

  it('cut clears to background; fill and erase', () => {
    expect(after(cutSelection(size, cells, sel, 0).diff)).toEqual(['00000', '00000', '00000']);
    expect(after(fillRectDiff(size, cells, { x: 2, y: 1, width: 2, height: 2 }, 3))).toEqual(['12000', '30330', '00330']);
  });

  it('move is one diff: old place becomes background', () => {
    expect(after(moveSelectionDiff(size, cells, sel, 3, 1, bg))).toEqual(['00000', '00012', '00030']);
    // Overlapping move.
    expect(after(moveSelectionDiff(size, cells, sel, 1, 0, bg))).toEqual(['01200', '03000', '00000']);
  });

  it('carries missing stitches along (A-17)', () => {
    const m = cells.slice();
    m[0] = NO_STITCH;
    const d = moveSelectionDiff(size, m, sel, 3, 0, bg);
    expect(applyDiff(m, d, 'redo')[3]).toBe(NO_STITCH);
  });

  it('rotates in place around the centre', () => {
    const wide = { x: 0, y: 0, width: 3, height: 1 };
    const src = cellsFrom(['12300', '00000', '00000']);
    const { diff, rect } = transformSelectionDiff(size, src, wide, 'rotateCW', bg);
    expect(rect).toEqual({ x: 1, y: -1, width: 1, height: 3 });
    expect(rowsOf(size, applyDiff(src, diff, 'redo'))).toEqual(['02000', '03000', '00000']);
  });
});
