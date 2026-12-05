import { describe, expect, it } from 'vitest';
import { createCounterProject, createGauge } from '../../../src/core/model/factories';
import { mergeDuplicate } from '../../../src/core/importexport/mergeDuplicate';
import { at, exampleChart, uid } from '../../fixtures/example';

describe('mergeDuplicate (plan §5.6 (c) one-tap Merge)', () => {
  const g1 = createGauge({ id: uid(5), now: at(0) }, { yarnId: uid(2), stitchType: 'stockinette', needleSize: '4 mm', stitchesPer10cm: 20, rowsPer10cm: 28 });
  const g2 = createGauge({ id: uid(6), now: at(0) }, { yarnId: uid(3), stitchType: 'stockinette', needleSize: '4 mm', stitchesPer10cm: 20, rowsPer10cm: 28 });
  const c = { ...exampleChart(), palette: [{ id: 0, hex: '#FFFFFF', yarnId: uid(2) }, { id: 1, hex: '#2F8FD8' }] };
  const p = { ...createCounterProject({ id: uid(7), now: at(0) }, { name: 'Hat' }), yarnIds: [uid(1), uid(2)] };

  it('moves every reference from the dropped yarn to the kept one', () => {
    const r = mergeDuplicate('yarn', uid(1), uid(2), { gauges: [g1, g2], charts: [c], projects: [p] }, at(9));
    expect(r.deleteId).toBe(uid(2));
    expect(r.put.gauge).toEqual([{ ...g1, yarnId: uid(1), updatedAt: at(9) }]);
    expect(r.put.chart[0]!.palette[0]!.yarnId).toBe(uid(1));
    expect(r.put.chart[0]!.updatedAt).toBe(at(9));
    expect(r.put.project[0]!.yarnIds).toEqual([uid(1)]);
  });

  it('projects: just deletes the other one', () => {
    expect(mergeDuplicate('project', uid(7), uid(8), { gauges: [g1], charts: [c], projects: [p] }, at(9)))
      .toEqual({ put: { gauge: [], chart: [], project: [] }, deleteId: uid(8) });
  });

  it('refuses to merge an entity with itself', () => {
    expect(() => mergeDuplicate('yarn', uid(1), uid(1), { gauges: [], charts: [], projects: [] }, at(9))).toThrow();
  });
});
