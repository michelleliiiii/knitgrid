import { describe, expect, it } from 'vitest';
import {
  cellAspect, cellsForLength, cmToUnit, per10cmToPer4in, per4inToPer10cm, physicalSizeCm, unitToCm,
} from '../../../src/core/gauge/aspect';

describe('gauge math (plan §2.2, §5.3)', () => {
  it('cell aspect = rows / stitches', () => {
    expect(cellAspect({ stitchesPer10cm: 22, rowsPer10cm: 30 })).toBeCloseTo(30 / 22);
    expect(cellAspect({ stitchesPer10cm: 20, rowsPer10cm: 20 })).toBe(1);
  });

  it('physical size of a chart', () => {
    const s = physicalSizeCm(170, 800, { stitchesPer10cm: 22, rowsPer10cm: 30 });
    expect(s.width).toBeCloseTo(77.27, 2);
    expect(s.height).toBeCloseTo(266.67, 2);
  });

  it('double knitting: width counts pairs, so pairs per 10 cm drive the width', () => {
    // 15 pairs at 20 pairs/10 cm = 7.5 cm wide.
    expect(physicalSizeCm(15, 15, { stitchesPer10cm: 20, rowsPer10cm: 26 }).width).toBe(7.5);
  });

  it('cells from a physical length, and back again', () => {
    expect(cellsForLength(10, 22)).toBe(22);
    expect(cellsForLength(77.27, 22)).toBe(170);
    expect(cellsForLength(0.01, 22)).toBe(1);
    const g = { stitchesPer10cm: 22, rowsPer10cm: 30 };
    for (const w of [1, 15, 45, 170, 500]) {
      expect(cellsForLength(physicalSizeCm(w, 1, g).width, g.stitchesPer10cm)).toBe(w);
    }
  });

  it('per 4 inches <-> per 10 cm (LIB-02)', () => {
    expect(per4inToPer10cm(22)).toBeCloseTo(21.65, 2);
    expect(per10cmToPer4in(per4inToPer10cm(28))).toBeCloseTo(28);
  });

  it('cm <-> inches (SET-03)', () => {
    expect(cmToUnit(2.54, 'in')).toBeCloseTo(1);
    expect(cmToUnit(7, 'cm')).toBe(7);
    expect(unitToCm(1, 'in')).toBe(2.54);
  });
});
