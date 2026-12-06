import { describe, expect, it } from 'vitest';
import { outlineColor, rowOrder, scaleBar, sourceCell, stitchLegs, V_DIP } from '../../../src/core/view/stitchPreview';

describe('stockinette preview (PRV-01 to PRV-04, A-09)', () => {
  it('draws a V pointing down whose point dips into the row below', () => {
    const [l, r] = stitchLegs(0, 0, 10, 20, false);
    expect(l[0]).toEqual({ x: 0, y: 0 });
    expect(l[1]).toEqual({ x: 5, y: 20 * V_DIP });
    expect(l[2]).toEqual({ x: 5, y: 20 + 20 * V_DIP });
    expect(r[0]).toEqual({ x: 10, y: 0 });
    expect(r[3]).toEqual({ x: 10, y: 20 });
  });

  it('flipped vertically the V points up (mirror of the down V)', () => {
    const down = stitchLegs(0, 0, 10, 20, false)[0];
    const up = stitchLegs(0, 0, 10, 20, true)[0];
    expect(up.map((p) => ({ x: p.x, y: 20 - p.y }))).toEqual(down);
  });

  it('maps display cells to chart cells with the flips', () => {
    const f = (h: boolean, v: boolean) => sourceCell(0, 1, 4, 3, { horizontal: h, vertical: v });
    expect(f(false, false)).toEqual({ x: 0, y: 1 });
    expect(f(true, false)).toEqual({ x: 3, y: 1 });
    // Vertical flip turns the Vs only; the cells stay in place (owner 2026-12-06).
    expect(f(false, true)).toEqual({ x: 0, y: 1 });
    expect(sourceCell(0, 0, 4, 3, { horizontal: true, vertical: true })).toEqual({ x: 3, y: 0 });
  });

  it('draws rows so the points overlap the next stitch', () => {
    expect(rowOrder(2, 4, false)).toEqual([2, 3, 4]);
    expect(rowOrder(2, 4, true)).toEqual([4, 3, 2]);
  });

  it('darkens the outline', () => {
    expect(outlineColor('#FFFFFF')).toBe('#9E9E9E');
    expect(outlineColor('#000000')).toBe('#000000');
  });

  it('picks a round scale length near the target width', () => {
    // 22 stitches per 10 cm, 10 px cells: 22 px per cm → 5 cm = 110 px.
    expect(scaleBar(10, 22)).toEqual({ length: 5, px: 110 });
    expect(scaleBar(1, 22).length).toBe(50);
    // Inches: 22 px per cm × 2.54 = 55.88 px per inch → 2 in.
    expect(scaleBar(10, 22, 'in').length).toBe(2);
  });
});
