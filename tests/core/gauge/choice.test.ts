import { describe, expect, it } from 'vitest';
import { cellAspect } from '../../../src/core/gauge/aspect';
import {
  estimatedSnapshot, hasPhysicalSize, isEstimate, snapshotFromCounts, snapshotFromGauge, snapshotFromRatio,
} from '../../../src/core/gauge/choice';
import { createGauge } from '../../../src/core/model/factories';
import { at, uid } from '../../fixtures/example';

describe('gauge choices for a new chart (CR-04, A-11)', () => {
  it('saved gauge: numbers copied, link kept', () => {
    const g = createGauge({ id: uid(5), now: at(0) }, { stitchType: 'double-knitting', needleSize: '3.5 mm', stitchesPer10cm: 22, rowsPer10cm: 30 });
    expect(snapshotFromGauge(g)).toEqual({ stitchesPer10cm: 22, rowsPer10cm: 30, sourceGaugeId: uid(5) });
    expect(hasPhysicalSize(snapshotFromGauge(g))).toBe(true);
  });
  it('typed counts have a real size', () => {
    expect(hasPhysicalSize(snapshotFromCounts(20, 28))).toBe(true);
  });
  it('a typed ratio gives that cell shape but no size', () => {
    const s = snapshotFromRatio(1.36);
    expect(cellAspect(s)).toBeCloseTo(1.36);
    expect(hasPhysicalSize(s)).toBe(false);
    expect(isEstimate(s)).toBe(false);
  });
  it('skipping uses 1.25, marked as an estimate', () => {
    const s = estimatedSnapshot();
    expect(cellAspect(s)).toBeCloseTo(1.25);
    expect(isEstimate(s)).toBe(true);
    expect(hasPhysicalSize(s)).toBe(false);
  });
});
