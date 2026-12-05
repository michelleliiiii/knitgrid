import { describe, expect, it } from 'vitest';
import { fillIndices, floodRegion } from '../../../src/core/chart/fill';
import { boxFrom, pointsToIndices, shapeCells, squareFrom } from '../../../src/core/chart/shapes';
import { mirrorPoints } from '../../../src/core/chart/mirror';
import { cellsFrom, picture } from './draw';

describe('flood fill (ED-04)', () => {
  const size = { width: 5, height: 4 };
  const cells = cellsFrom(['00100', '01110', '11011', '00000']);

  it('fills the 4-connected region only', () => {
    const idx = floodRegion(size, cells, { x: 0, y: 0 });
    expect(idx.sort((a, b) => a - b)).toEqual([0, 1, 5]);
    // The 0 at (2,2) connects down to the bottom row, but not diagonally to (0,1).
    expect(floodRegion(size, cells, { x: 2, y: 2 }).sort((a, b) => a - b)).toEqual([12, 15, 16, 17, 18, 19]);
  });

  it('is a no-op when the region already has the value, and outside the chart', () => {
    expect(fillIndices(size, cells, { x: 2, y: 0 }, 1)).toEqual([]);
    expect(fillIndices(size, cells, { x: 9, y: 9 }, 1)).toEqual([]);
  });

  it('with mirror, fills the mirrored regions too', () => {
    const idx = fillIndices(size, cells, { x: 0, y: 0 }, 2, (p) => mirrorPoints({ x2: 5, y2: null }, p));
    expect(idx).toEqual([0, 1, 3, 4, 5, 9]);
  });

  it('fills a 500 x 2000 chart quickly', () => {
    const big = { width: 500, height: 2000 };
    const t = performance.now();
    expect(floodRegion(big, new Uint8Array(1_000_000), { x: 250, y: 1000 })).toHaveLength(1_000_000);
    expect(performance.now() - t).toBeLessThan(2000);
  });
});

describe('shapes (ED-05)', () => {
  const size = { width: 7, height: 7 };
  const draw = (kind: 'rectangle' | 'ellipse' | 'triangle', filled: boolean, w = 7, h = 7) =>
    picture(size, shapeCells(kind, filled, { x: 0, y: 0 }, { x: w - 1, y: h - 1 }));

  it('rectangle outline and filled', () => {
    expect(draw('rectangle', false, 4, 3).slice(0, 3)).toEqual(['####...', '#..#...', '####...']);
    expect(draw('rectangle', true, 3, 2).slice(0, 2)).toEqual(['###....', '###....']);
  });

  it('circle (ellipse in a square box) is symmetric', () => {
    const c = draw('ellipse', true);
    expect(c).toEqual(['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..']);
    const o = draw('ellipse', false);
    expect(o).toEqual(['..###..', '.#...#.', '#.....#', '#.....#', '#.....#', '.#...#.', '..###..']);
    for (const pic of [c, o]) {
      expect(pic).toEqual([...pic].reverse()); // top/bottom symmetric
      expect(pic.map((r) => r.split('').reverse().join(''))).toEqual(pic); // left/right symmetric
    }
  });

  it('triangle: apex at the top centre, full base, left/right symmetric', () => {
    const t = draw('triangle', true);
    expect(t[0]).toBe('...#...');
    expect(t[6]).toBe('#######');
    expect(t.map((r) => r.split('').reverse().join(''))).toEqual(t);
    const o = draw('triangle', false);
    expect(o[6]).toBe('#######');
    expect(o[3]).toMatch(/^\.+#\.+#\.+$/);
  });

  it('even-width narrow triangle keeps a two-cell tip', () => {
    const p = picture({ width: 4, height: 6 }, shapeCells('triangle', true, { x: 0, y: 0 }, { x: 3, y: 5 }));
    expect(p[0]).toBe('.##.');
    expect(p[5]).toBe('####');
  });

  it('works for 1 x 1 and any drag direction', () => {
    expect(shapeCells('ellipse', false, { x: 2, y: 2 }, { x: 2, y: 2 })).toEqual([{ x: 2, y: 2 }]);
    expect(boxFrom({ x: 5, y: 1 }, { x: 2, y: 4 })).toEqual({ x: 2, y: 1, width: 4, height: 4 });
  });

  it('square constraint keeps the shorter side', () => {
    expect(squareFrom({ x: 1, y: 1 }, { x: 6, y: 3 })).toEqual({ x: 3, y: 3 });
    expect(squareFrom({ x: 5, y: 5 }, { x: 0, y: 2 })).toEqual({ x: 2, y: 2 });
  });

  it('clips to the chart and applies mirror expansion', () => {
    const idx = pointsToIndices({ width: 3, height: 3 }, [{ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }],
      (p) => mirrorPoints({ x2: 3, y2: null }, p));
    expect(idx).toEqual([0, 2]);
  });
});
