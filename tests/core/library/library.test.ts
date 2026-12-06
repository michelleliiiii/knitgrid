import { describe, expect, it } from 'vitest';
import { duplicateChart, filterAndSortCharts, renameChart } from '../../../src/core/library/charts';
import { isWeightCode, isYarnUsed, unlinkGauge, unlinkYarn, yarnUsage } from '../../../src/core/library/yarns';
import { validateChart, validateGauge, validateKnitProject } from '../../../src/core/model/validate';
import { at, uid } from '../../fixtures/example';
import { sampleLibrary } from '../../fixtures/library';

describe('yarn usage and unlinking (LIB-06)', () => {
  it('counts gauges, charts and projects that use a yarn', () => {
    const lib = sampleLibrary();
    expect(yarnUsage(uid(2), lib)).toEqual({ gauges: 1, charts: 1, projects: 1 });
    expect(yarnUsage(uid(3), lib)).toEqual({ gauges: 0, charts: 0, projects: 0 });
    expect(isYarnUsed(yarnUsage(uid(3), lib))).toBe(false);
  });

  it('removes only the link; colors keep their hex values', () => {
    const lib = sampleLibrary();
    const out = unlinkYarn(uid(2), lib, at(9));
    expect(out.gauges).toEqual([{ ...lib.gauges[0], yarnId: null, updatedAt: at(9) }]);
    expect(out.charts).toHaveLength(1);
    expect(out.charts[0]!.palette).toEqual([{ id: 0, hex: '#FFFFFF', yarnId: uid(1), yarnColorId: uid(1) }, { id: 1, hex: '#2F8FD8' }]);
    expect(out.projects[0]!.yarnIds).toEqual([uid(1)]);
    for (const g of out.gauges) expect(validateGauge(g)).toEqual([]);
    for (const c of out.charts) expect(validateChart(c)).toEqual([]);
    for (const p of out.projects) expect(validateKnitProject(p)).toEqual([]);
  });

  it('changes nothing for an unused yarn', () => {
    expect(unlinkYarn(uid(3), sampleLibrary(), at(9))).toEqual({ gauges: [], charts: [], projects: [] });
  });

  it('weight codes', () => {
    expect(isWeightCode('dk')).toBe(true);
    expect(isWeightCode('DK')).toBe(false);
    expect(isWeightCode('4 ply')).toBe(false);
  });
});

describe('unlinkGauge', () => {
  it('keeps gauge numbers on charts and projects, drops the link', () => {
    const out = unlinkGauge(uid(10), sampleLibrary(), at(9));
    expect(out.charts[0]!.gauge).toEqual({ stitchesPer10cm: 22, rowsPer10cm: 30 });
    expect(out.projects[0]!.gaugeId).toBeNull();
  });
});

describe('chart list (LIB-03)', () => {
  const list = [
    { id: uid(1), name: 'Zebra', updatedAt: at(1) },
    { id: uid(2), name: 'apple border', updatedAt: at(5) },
    { id: uid(3), name: 'Border', updatedAt: at(3) },
  ];
  it('sorts by last edited, newest first', () => {
    expect(filterAndSortCharts(list, '', 'date').map((c) => c.name)).toEqual(['apple border', 'Border', 'Zebra']);
  });
  it('sorts by name with the given collator', () => {
    const collator = new Intl.Collator('en', { sensitivity: 'base' });
    expect(filterAndSortCharts(list, '', 'name', collator.compare).map((c) => c.name)).toEqual(['apple border', 'Border', 'Zebra']);
  });
  it('searches by name, case-insensitively', () => {
    expect(filterAndSortCharts(list, ' BORDER ', 'date').map((c) => c.id)).toEqual([uid(2), uid(3)]);
    expect(filterAndSortCharts(list, 'xyz', 'date')).toEqual([]);
  });
});

describe('chart actions (LIB-04)', () => {
  it('duplicate is an independent copy with a new id and derivedFromId', () => {
    const c = sampleLibrary().charts[0]!;
    let n = 100;
    const copy = duplicateChart(c, { id: uid(99), now: at(9) }, 'Example motif copy', () => uid(++n));
    expect(copy).toMatchObject({ id: uid(99), name: 'Example motif copy', derivedFromId: c.id, createdAt: at(9), updatedAt: at(9) });
    expect(copy.objects[0]!.id).toBe(uid(101));
    copy.cells[0] = 1;
    expect(c.cells[0]).toBe(0);
    expect(validateChart(copy)).toEqual([]);
  });
  it('rename trims and bumps updatedAt', () => {
    const c = sampleLibrary().charts[0]!;
    expect(renameChart(c, '  New  ', at(9))).toMatchObject({ name: 'New', updatedAt: at(9) });
  });
});
