import { describe, expect, it } from 'vitest';
import { centreAxes, copyAcross, draggedAxis, mirrorPoints, mirrorX, nearestAxis } from '../../../src/core/chart/mirror';
import { applyDiff } from '../../../src/core/chart/edits';
import { hasMissingStitches, stitchChange, stitchesInRow, totalStitches } from '../../../src/core/chart/stitches';
import { NO_STITCH } from '../../../src/core/model/constants';
import { cellsFrom, rowsOf } from './draw';

describe('mirror axes (ED-08)', () => {
  it('axis on a cell boundary', () => {
    // x2 = 6: boundary between columns 2 and 3.
    expect(mirrorX(6, 2)).toBe(3);
    expect(mirrorX(6, 0)).toBe(5);
  });

  it('axis through a cell centre keeps that column in place', () => {
    // x2 = 7: centre of column 3.
    expect(mirrorX(7, 3)).toBe(3);
    expect(mirrorX(7, 1)).toBe(5);
  });

  it('both axes give four positions; duplicates removed', () => {
    expect(mirrorPoints({ x2: 6, y2: 6 }, { x: 0, y: 1 })).toEqual([
      { x: 0, y: 1 }, { x: 5, y: 1 }, { x: 0, y: 4 }, { x: 5, y: 4 },
    ]);
    expect(mirrorPoints({ x2: 7, y2: null }, { x: 3, y: 0 })).toEqual([{ x: 3, y: 0 }]);
  });

  it('centre axes of a chart', () => {
    expect(centreAxes({ width: 15, height: 8 })).toEqual({ x2: 15, y2: 8 });
  });
});

describe('copy across the axis', () => {
  const size = { width: 5, height: 2 };
  const cells = cellsFrom(['12345', '67890']);

  it('left to right with a centre axis', () => {
    const d = copyAcross(size, cells, { x2: 5, y2: null }, 'leftToRight');
    expect(rowsOf(size, applyDiff(cells, d, 'redo'))).toEqual(['12321', '67876']);
  });

  it('right to left', () => {
    const d = copyAcross(size, cells, { x2: 5, y2: null }, 'rightToLeft');
    expect(rowsOf(size, applyDiff(cells, d, 'redo'))).toEqual(['54345', '09890']);
  });

  it('top to bottom with a boundary axis', () => {
    const d = copyAcross(size, cells, { x2: null, y2: 2 }, 'topToBottom');
    expect(rowsOf(size, applyDiff(cells, d, 'redo'))).toEqual(['12345', '12345']);
  });

  it('keeps missing stitches like any other cell (NS-04)', () => {
    const c = Uint8Array.from([NO_STITCH, 1, 1, 1]);
    const d = copyAcross({ width: 4, height: 1 }, c, { x2: 4, y2: null }, 'leftToRight');
    expect(Array.from(applyDiff(c, d, 'redo'))).toEqual([NO_STITCH, 1, 1, NO_STITCH]);
  });

  it('without the matching axis it changes nothing', () => {
    expect(copyAcross(size, cells, { x2: null, y2: null }, 'leftToRight').indices.length).toBe(0);
  });
});

describe('stitch counts (D-34, NS-06)', () => {
  const N = NO_STITCH;
  // 4 rows; storage y = 0 is the top (last knitted) row.
  const size = { width: 4, height: 3 };
  const cells = Uint8Array.from([N, 1, 1, N, N, 0, 0, 0, 0, 0, 0, 0]);

  it('counts real stitches per row and the change from the row below', () => {
    expect([0, 1, 2].map((y) => stitchesInRow(size, cells, y))).toEqual([2, 3, 4]);
    expect(stitchChange(size, cells, 0)).toBe(-1);
    expect(stitchChange(size, cells, 1)).toBe(-1);
    expect(stitchChange(size, cells, 2)).toBeNull();
  });

  it('totals and detection', () => {
    expect(totalStitches(cells)).toBe(9);
    expect(hasMissingStitches(cells)).toBe(true);
    expect(hasMissingStitches(new Uint8Array(4))).toBe(false);
  });
});

describe('dragging mirror axes (ED-08, Mirror tool)', () => {
  it('grabs the nearer axis that is on', () => {
    expect(nearestAxis({ x2: 10, y2: 10 }, { x: 5.2, y: 1 }, 1)).toBe('x2');
    expect(nearestAxis({ x2: 10, y2: 10 }, { x: 1, y: 4.8 }, 1)).toBe('y2');
    expect(nearestAxis({ x2: 10, y2: null }, { x: 0, y: 5 }, 1)).toBe('x2');
    expect(nearestAxis({ x2: null, y2: null }, { x: 0, y: 0 }, 1)).toBeNull();
    // Wide cells: 1 cell sideways is farther on screen than 1.5 cells down.
    expect(nearestAxis({ x2: 10, y2: 10 }, { x: 4, y: 3.5 }, 2)).toBe('y2');
  });

  it('moves in half cells and stays inside the chart', () => {
    expect(draggedAxis(10, 1.3, 10)).toBe(13);
    expect(draggedAxis(10, -0.2, 10)).toBe(10);
    expect(draggedAxis(10, 50, 10)).toBe(19);
    expect(draggedAxis(10, -50, 10)).toBe(1);
  });
});
