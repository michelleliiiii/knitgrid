import { describe, expect, it } from 'vitest';
import {
  allUnitsDone, chartSnapshot, colorRuns, rowRuns, setConstruction, setUnitSize, setUnitsOff, createProject, defaultUnitSize, duplicateProject, firstOpenUnit, goToRow,
  isFinished, markAllDone, nextRow, previousRow, progress, replaceSnapshot, resetRow, restartProgress,
  restoreRowState, rowStitchChange, rowStitchCount, rowState, rowUnits, setStitchCounter, snapshotSizeChanged,
  stepStitchCounter, stitchCounterMax, toggleUnit, totalRows,
} from '../../../src/core/knit/tracker';
import { NO_STITCH, TRANSPARENT } from '../../../src/core/model/constants';
import type { Chart, KnitProject } from '../../../src/core/model/types';
import { validateKnitProject } from '../../../src/core/model/validate';
import { NOW, uid } from '../../fixtures/example';
import { asChart, simple } from '../chart/content';

const M = NO_STITCH;
/** Digit rows, '.' = missing stitch. Top row first (storage order). */
function chart(rows: string[], over: Partial<Chart> = {}): Chart {
  const c = asChart(simple(rows.map((r) => r.replaceAll('.', '0'))));
  rows.join('').split('').forEach((ch, i) => { if (ch === '.') c.cells[i] = M; });
  return { ...c, objects: [], ...over };
}

const stamp = { id: uid(1), now: NOW };
function project(rows: string[], over: Partial<KnitProject> = {}, chartOver: Partial<Chart> = {}): KnitProject {
  const p = createProject(stamp, { name: 'Scarf', chart: chart(rows, chartOver), construction: 'flat', startSide: 'right', unitSize: 2 });
  return { ...p, ...over };
}

describe('create project (KNT-01, D-24)', () => {
  it('takes a flattened snapshot and starts at row 1', () => {
    const c = chart(['0000', '0000'], { guideInterval: 4 });
    c.objects = [{ id: uid(5), name: 'O', x: 1, y: 0, width: 2, height: 1, cells: Uint8Array.from([1, TRANSPARENT]), visible: true, locked: false }];
    const p = createProject(stamp, { name: 'Scarf', chart: c, construction: 'flat', startSide: 'right' });
    expect(p.chart?.cells).toEqual(Uint8Array.from([0, 1, 0, 0, 0, 0, 0, 0]));
    expect(p.chart?.originChartId).toBe(c.id);
    expect(p).toMatchObject({ currentRow: 1, completedUnits: [], stitchInRow: null, viewMode: 'whole', unitSize: 4 });
    expect(p.gauge).toEqual(c.gauge);
    expect(validateKnitProject(p)).toEqual([]);
    // Later edits to the chart do not reach the snapshot.
    c.cells[0] = 2;
    expect(p.chart?.cells[0]).toBe(0);
  });

  it('defaults the unit size to the guide interval, else 5', () => {
    expect(defaultUnitSize({ guideInterval: 8 })).toBe(8);
    expect(defaultUnitSize({ guideInterval: 1 })).toBe(5);
    expect(defaultUnitSize(null)).toBe(5);
  });

  it('makes counter-only projects with an optional total', () => {
    const p = createProject(stamp, { name: 'Socks', chart: null, construction: 'loop', startSide: 'right', totalRows: 3 });
    expect(p.chart).toBeNull();
    expect(p.stitchInRow).toBe(0); // the stitch counter starts on for row counters
    expect(totalRows(p)).toBe(3);
    expect(rowUnits(p)).toEqual([]);
    expect(stitchCounterMax(p)).toBeNull();
    expect(validateKnitProject(p)).toEqual([]);
  });

  it('accepts the optional squareCells view choice', () => {
    expect(validateKnitProject({ ...project(['00']), squareCells: true })).toEqual([]);
    expect(validateKnitProject({ ...project(['00']), squareCells: 'yes' }).map((i) => i.code)).toContain('type');
  });
});

describe('units (D-18, D-34, NS-09, KNT-08)', () => {
  // 5 wide, 2 rows. Row 1 = bottom row "12301", row 2 = top row "1.2.3".
  const rows = ['1.2.3', '12301'];

  it('splits row 1 from the start side (right), last unit shorter', () => {
    const units = rowUnits(project(rows));
    expect(units.map((u) => u.xs)).toEqual([[4, 3], [2, 1], [0]]);
    expect(units.map((u) => u.colors)).toEqual([[1, 0], [3, 2], [1]]);
  });

  it('flat: row 2 starts at the other side and skips missing cells', () => {
    const units = rowUnits(project(rows, { currentRow: 2 }));
    expect(units.map((u) => u.xs)).toEqual([[0, 2], [4]]);
    expect(rowStitchCount(project(rows, { currentRow: 2 }))).toBe(3);
    expect(rowStitchChange(project(rows, { currentRow: 2 }))).toBe(-2);
    expect(rowStitchChange(project(rows))).toBeNull();
  });

  it('loop: every row starts at the start side', () => {
    const p = project(rows, { currentRow: 2, construction: 'loop', startSide: 'left' });
    expect(rowUnits(p).map((u) => u.xs)).toEqual([[0, 2], [4]]);
    expect(rowUnits({ ...p, startSide: 'right' }).map((u) => u.xs)).toEqual([[4, 2], [0]]);
  });

  it('toggles, marks all, resets; knows when all are done', () => {
    let p = project(rows);
    p = toggleUnit(p, 1);
    p = toggleUnit(p, 0);
    expect(p.completedUnits).toEqual([0, 1]);
    expect(firstOpenUnit(p)).toBe(2);
    expect(allUnitsDone(p)).toBe(false);
    expect(toggleUnit(p, 3)).toBe(p);
    p = toggleUnit(p, 0);
    expect(p.completedUnits).toEqual([1]);
    p = markAllDone(p);
    expect(p.completedUnits).toEqual([0, 1, 2]);
    expect(allUnitsDone(p)).toBe(true);
    expect(firstOpenUnit(p)).toBeNull();
    expect(resetRow(p).completedUnits).toEqual([]);
  });
});

describe('color runs, unit size, units off (owner 2026-12-06)', () => {
  const rows = ['1.2.3', '11201'];

  it('counts runs of equal colors in order', () => {
    expect(colorRuns([0, 0, 1, 1, 1, 0])).toEqual([{ color: 0, count: 2 }, { color: 1, count: 3 }, { color: 0, count: 1 }]);
    expect(colorRuns([])).toEqual([]);
  });

  it('the whole row in knitting order, missing cells skipped', () => {
    // Row 1 from the right: 1 0 2 1 1.
    expect(rowRuns(project(rows))).toEqual([{ color: 1, count: 1 }, { color: 0, count: 1 }, { color: 2, count: 1 }, { color: 1, count: 2 }]);
    // Row 2 from the left, skipping missing: 1 2 3.
    expect(rowRuns(project(rows, { currentRow: 2 })).map((r) => r.color)).toEqual([1, 2, 3]);
  });

  it('a new unit size clears the ticks; out of range is ignored', () => {
    const p = toggleUnit(project(rows), 0);
    expect(setUnitSize(p, 3)).toMatchObject({ unitSize: 3, completedUnits: [] });
    expect(setUnitSize(p, 1)).toBe(p);
    expect(setUnitSize(p, 51)).toBe(p);
    expect(setUnitSize(p, 2)).toBe(p);
  });

  it('flat ↔ loop changes row 2 and clears the ticks', () => {
    const p = toggleUnit(project(rows, { currentRow: 2 }), 0);
    const loop = setConstruction(p, 'loop');
    expect(loop).toMatchObject({ construction: 'loop', completedUnits: [] });
    expect(rowRuns(loop).map((r) => r.color)).toEqual([3, 2, 1]);
    expect(setConstruction(loop, 'loop')).toBe(loop);
  });

  it('units off: nothing to tick, never all done', () => {
    const off = setUnitsOff(toggleUnit(project(rows), 0), true);
    expect(off).toMatchObject({ unitsOff: true, completedUnits: [] });
    expect(toggleUnit(off, 0)).toBe(off);
    expect(markAllDone(off)).toBe(off);
    expect(allUnitsDone(off)).toBe(false);
    expect('unitsOff' in setUnitsOff(off, false)).toBe(false);
    expect(validateKnitProject(off)).toEqual([]);
  });
});

describe('rows (KNT-09, KNT-10, D-22)', () => {
  const rows = ['11', '22', '33'];

  it('next clears units and the counter; the Finished state comes after the last row', () => {
    let p = markAllDone(setStitchCounter(project(rows), 2));
    p = nextRow(p);
    expect(p).toMatchObject({ currentRow: 2, completedUnits: [], stitchInRow: 0 });
    p = nextRow(nextRow(p));
    expect(p.currentRow).toBe(4);
    expect(isFinished(p)).toBe(true);
    expect(progress(p)).toBe(1);
    expect(nextRow(p)).toBe(p);
    expect(rowUnits(p)).toEqual([]);
    expect(previousRow(p).currentRow).toBe(3);
  });

  it('cannot go below row 1; jumping is clamped; the same row changes nothing', () => {
    const p = project(rows);
    expect(previousRow(p)).toBe(p);
    expect(goToRow(p, 99).currentRow).toBe(4);
    expect(goToRow(p, 1)).toBe(p);
    expect(progress(goToRow(p, 2))).toBeCloseTo(1 / 3);
  });

  it('counter-only projects without a total never finish', () => {
    const p = createProject(stamp, { name: 'C', chart: null, construction: 'flat', startSide: 'right' });
    expect(goToRow(p, 500).currentRow).toBe(500);
    expect(isFinished(goToRow(p, 500))).toBe(false);
    expect(progress(p)).toBeNull();
  });

  it('undo restores the row, the units and the counter', () => {
    const before = setStitchCounter(toggleUnit(project(rows), 0), 1);
    const saved = rowState(before);
    const after = nextRow(before);
    expect(restoreRowState(after, saved)).toMatchObject({ currentRow: 1, completedUnits: [0], stitchInRow: 1 });
  });

  it('restart goes back to row 1', () => {
    const p = restartProgress(toggleUnit(goToRow(project(rows), 3), 0));
    expect(p).toMatchObject({ currentRow: 1, completedUnits: [] });
  });

  it('duplicate keeps settings and progress under a new id', () => {
    const p = { ...goToRow(project(rows), 2), lastOpenedAt: NOW };
    const d = duplicateProject(p, { id: uid(2), now: '2026-12-06T10:00:00.000Z' }, 'Scarf (copy)');
    expect(d).toMatchObject({ id: uid(2), name: 'Scarf (copy)', currentRow: 2, createdAt: '2026-12-06T10:00:00.000Z' });
    expect(d.lastOpenedAt).toBeUndefined();
    expect(d.chart?.cells).not.toBe(p.chart?.cells);
    expect(validateKnitProject(d)).toEqual([]);
  });
});

describe('stitch counter (KNT-13)', () => {
  it('stays within 0 and the real stitches of the row', () => {
    const p = project(['1.1', '111']);
    expect(stitchCounterMax(p)).toBe(3);
    expect(setStitchCounter(p, 9).stitchInRow).toBe(3);
    expect(setStitchCounter(p, -1).stitchInRow).toBe(0);
    expect(stepStitchCounter(p, 1).stitchInRow).toBe(1);
    expect(stitchCounterMax(nextRow(p))).toBe(2);
  });

  it('has no maximum in counter-only projects', () => {
    const p = createProject(stamp, { name: 'C', chart: null, construction: 'flat', startSide: 'right' });
    expect(setStitchCounter(p, 250).stitchInRow).toBe(250);
  });
});

describe('update chart (KNT-03)', () => {
  it('asks only when the size changes; clamps the row and clears the units', () => {
    const p = toggleUnit(goToRow(project(['11', '11', '11']), 3), 0);
    const same = chartSnapshot(chart(['22', '22', '22']));
    expect(snapshotSizeChanged(p, same)).toBe(false);
    const smaller = chartSnapshot(chart(['2', '2']));
    expect(snapshotSizeChanged(p, smaller)).toBe(true);
    const q = replaceSnapshot(setStitchCounter(p, 2), smaller);
    expect(q).toMatchObject({ currentRow: 2, completedUnits: [], stitchInRow: 1 });
    expect(validateKnitProject(q)).toEqual([]);
  });

  it('a finished project stays finished with a same-height chart', () => {
    const p = goToRow(project(['11', '11']), 3);
    expect(isFinished(replaceSnapshot(p, chartSnapshot(chart(['22', '22']))))).toBe(true);
    expect(isFinished(replaceSnapshot(p, chartSnapshot(chart(['2', '2', '2']))))).toBe(false);
  });
});
