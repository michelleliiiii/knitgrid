import { describe, expect, it } from 'vitest';
import { suggestGauge } from '../../../src/core/gauge/choice';
import { createGauge } from '../../../src/core/model/factories';
import type { Gauge } from '../../../src/core/model/types';
import { NOW, uid } from '../../fixtures/example';

const g = (n: number, yarn: number | null, over: Partial<Gauge> = {}): Gauge => ({
  ...createGauge({ id: uid(n), now: NOW }, {
    stitchType: 'stockinette', needleSize: '3.5 mm', stitchesPer10cm: 22, rowsPer10cm: 30, ...(yarn === null ? {} : { yarnId: uid(yarn) }),
  }),
  ...over,
});

describe('suggestGauge (owner 2026-12-06: default gauge from the chosen yarns)', () => {
  it('one yarn with one gauge: that gauge', () => {
    expect(suggestGauge([uid(1)], [g(10, 1), g(11, 2, { stitchesPer10cm: 18 })], 'simple')?.id).toBe(uid(10));
  });

  it('several yarns with the same numbers and needle: the first yarn\'s gauge', () => {
    expect(suggestGauge([uid(1), uid(2), uid(1)], [g(10, 1), g(11, 2)], 'simple')?.id).toBe(uid(10));
  });

  it('nothing when the yarns differ, one has no gauge, none is chosen, or it is ambiguous', () => {
    expect(suggestGauge([uid(1), uid(2)], [g(10, 1), g(11, 2, { rowsPer10cm: 28 })], 'simple')).toBeNull();
    expect(suggestGauge([uid(1), uid(2)], [g(10, 1)], 'simple')).toBeNull();
    expect(suggestGauge([], [g(10, 1)], 'simple')).toBeNull();
    expect(suggestGauge([uid(1)], [g(10, 1), g(11, 1, { needleSize: '4 mm' })], 'simple')).toBeNull();
  });

  it('prefers gauges of the chart\'s kind', () => {
    const gauges = [g(10, 1), g(11, 1, { stitchType: 'double-knitting', stitchesPer10cm: 20 })];
    expect(suggestGauge([uid(1)], gauges, 'double-knitting')?.id).toBe(uid(11));
    expect(suggestGauge([uid(1)], gauges, 'simple')?.id).toBe(uid(10));
  });
});
