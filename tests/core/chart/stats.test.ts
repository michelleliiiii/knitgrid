import { describe, expect, it } from 'vitest';
import { chartStats, roundedPercents } from '../../../src/core/chart/stats';
import { NO_STITCH, TRANSPARENT } from '../../../src/core/model/constants';

describe('statistics (ED-21, NS-06)', () => {
  it('counts real stitches per color, most used first', () => {
    const s = chartStats(Uint8Array.from([0, 1, 1, NO_STITCH, 2, 1, 0, NO_STITCH, TRANSPARENT]));
    expect(s.stitches).toBe(6);
    expect(s.missing).toBe(2);
    expect(s.colors.map((c) => [c.colorId, c.count])).toEqual([[1, 3], [0, 2], [2, 1]]);
    expect(s.colors[0]!.percent).toBeCloseTo(50);
  });

  it('handles an all-missing chart', () => {
    expect(chartStats(Uint8Array.from([NO_STITCH]))).toEqual({ stitches: 0, missing: 1, colors: [] });
  });

  it('rounded percentages add up to 100', () => {
    const s = chartStats(Uint8Array.from([0, 1, 2]));
    const r = roundedPercents(s.colors);
    expect(r).toEqual([33.4, 33.3, 33.3]);
    expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
    expect(roundedPercents(chartStats(Uint8Array.from([0, 0, 0, 1, 1, 2, 2])).colors, 0)).toEqual([43, 29, 28]);
    expect(roundedPercents([])).toEqual([]);
  });
});
