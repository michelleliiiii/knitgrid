import { describe, expect, it } from 'vitest';
import { guideLines } from '../../../src/core/knit/guides';

describe('guide lines counted from column 1 and row 1 (D-20)', () => {
  it('start side right: lines after every 5th column counted from the right', () => {
    // 12 wide: columns 1-5 are storage x 11..7, so the first line is at x = 7.
    expect(guideLines(12, 3, 5, 'right').xs).toEqual([2, 7]);
  });
  it('start side left: counted from the left', () => {
    expect(guideLines(12, 3, 5, 'left').xs).toEqual([5, 10]);
  });
  it('rows are counted from the bottom (row 1)', () => {
    // 12 tall: rows 1-5 are storage y 11..7.
    expect(guideLines(3, 12, 5, 'right').ys).toEqual([2, 7]);
  });
  it('no line on the outer edge, none for small charts', () => {
    expect(guideLines(10, 10, 5, 'left')).toEqual({ xs: [5], ys: [5] });
    expect(guideLines(5, 4, 5, 'right')).toEqual({ xs: [], ys: [] });
  });
});
