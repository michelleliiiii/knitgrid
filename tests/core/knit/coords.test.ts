import { describe, expect, it } from 'vitest';
import {
  columnNumber, knittingOrderX, rowNumber, rowStartSide, xForColumn, yForRow,
} from '../../../src/core/knit/coords';
import { exampleChart } from '../../fixtures/example';

describe('storage <-> knitting numbers (plan §2.2)', () => {
  it('row 1 is the bottom row', () => {
    expect(rowNumber(3, 4)).toBe(1);
    expect(rowNumber(0, 4)).toBe(4);
    for (let y = 0; y < 4; y++) expect(yForRow(rowNumber(y, 4), 4)).toBe(y);
  });

  it('column 1 is the rightmost cell for start side right, leftmost for left', () => {
    expect(columnNumber(4, 5, 'right')).toBe(1);
    expect(columnNumber(0, 5, 'right')).toBe(5);
    expect(columnNumber(0, 5, 'left')).toBe(1);
    expect(columnNumber(4, 5, 'left')).toBe(5);
    for (const side of ['right', 'left'] as const) {
      for (let x = 0; x < 5; x++) expect(xForColumn(columnNumber(x, 5, side), 5, side)).toBe(x);
    }
  });

  it('Appendix A: row 1 is all background; row 4 read from column 1 is bg, bg, blue, bg, bg', () => {
    const c = exampleChart();
    const read = (row: number) => {
      const y = yForRow(row, c.height);
      return Array.from({ length: c.width }, (_, i) => c.cells[y * c.width + xForColumn(i + 1, c.width, c.startSide)]);
    };
    expect(read(1)).toEqual([0, 0, 0, 0, 0]);
    expect(read(4)).toEqual([0, 0, 1, 0, 0]);
    expect(read(2)).toEqual([1, 1, 0, 1, 1]);
  });
});

describe('row direction (plan §2.2, D-21)', () => {
  // [construction, startSide, row, expected start side]
  it.each([
    ['flat', 'right', 1, 'right'],
    ['flat', 'right', 2, 'left'],
    ['flat', 'right', 3, 'right'],
    ['flat', 'left', 1, 'left'],
    ['flat', 'left', 2, 'right'],
    ['loop', 'right', 1, 'right'],
    ['loop', 'right', 2, 'right'],
    ['loop', 'left', 2, 'left'],
  ] as const)('%s, start %s, row %i starts at the %s', (construction, side, row, expected) => {
    expect(rowStartSide(row, construction, side)).toBe(expected);
  });

  it('knitting order of x positions', () => {
    expect(knittingOrderX(1, 4, 'flat', 'right')).toEqual([3, 2, 1, 0]);
    expect(knittingOrderX(2, 4, 'flat', 'right')).toEqual([0, 1, 2, 3]);
    expect(knittingOrderX(2, 4, 'loop', 'right')).toEqual([3, 2, 1, 0]);
    expect(knittingOrderX(1, 4, 'flat', 'left')).toEqual([0, 1, 2, 3]);
  });
});
