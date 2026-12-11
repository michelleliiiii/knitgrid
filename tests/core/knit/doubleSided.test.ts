import { describe, expect, it } from 'vitest';
import {
  canReverseColors, checkSides, combineSides, pairColumns, pairRuns, reverseColors,
} from '../../../src/core/knit/doubleSided';
import {
  chartSnapshot, createProject, goToRow, isReversedRow, replaceSides, rowRuns, rowStitchCount, rowUnits, stripUnits, toggleUnit, unitStitches,
} from '../../../src/core/knit/tracker';
import { projectFromJson, projectToJson } from '../../../src/core/importexport/backupFormat';
import { fingerprint } from '../../../src/core/importexport/fingerprint';
import { NO_STITCH } from '../../../src/core/model/constants';
import type { Chart, ChartSnapshot } from '../../../src/core/model/types';
import { validateKnitProject } from '../../../src/core/model/validate';
import { NOW, uid } from '../../fixtures/example';
import { asChart, simple } from '../chart/content';

/** Digit rows, top row first; palette 0 white (background), 1 blue, 2 red, 3 black. */
function chart(rows: string[], over: Partial<Chart> = {}): Chart {
  return { ...asChart(simple(rows)), objects: [], ...over };
}
const snap = (rows: string[], over: Partial<Chart> = {}): ChartSnapshot => chartSnapshot(chart(rows, over));
const rowsOf = (s: ChartSnapshot) => Array.from({ length: s.height }, (_, y) => Array.from(s.cells.slice(y * s.width, (y + 1) * s.width)).join(''));
const dk = (rows: string[]) => chart(rows, { type: 'double-knitting', palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8' }] });

describe('double-sided charts (owner 2026-12-11)', () => {
  it('allows reversing a double-knitting chart or one with exactly two colors', () => {
    expect(canReverseColors(chartSnapshot(dk(['00', '00'])))).toBe(true);
    expect(canReverseColors(snap(['01', '10']))).toBe(true);
    expect(canReverseColors(snap(['01', '12']))).toBe(false);
    expect(canReverseColors(snap(['00', '00']))).toBe(false);
  });

  it('reverses the two colors, background included', () => {
    const r = reverseColors(snap(['01', '11']));
    expect(rowsOf(r)).toEqual(['10', '00']);
    expect(r.backgroundColorId).toBe(1);
    const three = snap(['01', '12']);
    expect(reverseColors(three)).toBe(three);
  });

  it('refuses charts of another size, with missing stitches, or with too many colors', () => {
    expect(checkSides(snap(['01']), snap(['01', '10']))).toBe('sizeDiffers');
    const missing = snap(['01']);
    missing.cells[0] = NO_STITCH;
    expect(checkSides(snap(['01']), missing)).toBe('missingStitches');
    expect(checkSides(snap(['01']), snap(['23']))).toBeNull();
    const many = (offset: number): ChartSnapshot => ({
      ...snap(['0']), palette: Array.from({ length: 40 }, (_, i) => ({ id: i, hex: `#${(offset + i).toString(16).padStart(6, '0')}` })),
    });
    expect(checkSides(many(0), many(100))).toBe('tooManyColors');
  });

  it('mirrors the back and merges the columns pair by pair, front first in knitting order', () => {
    // Front "12", back as drawn "30" (seen from the back) → mirrored "03".
    const front = snap(['12']);
    const back = snap(['30']);
    expect(pairColumns(0, 'right')).toEqual({ front: 1, back: 0 });
    // From the right: each pair is [back, front] in storage order.
    const right = combineSides(front, back, 'right', false);
    expect(right.width).toBe(4);
    expect(rowsOf(right)).toEqual(['0132']);
    // From the left: [front, back].
    expect(rowsOf(combineSides(front, back, 'left', false))).toEqual(['1023']);
    expect(right.type).toBe('simple');
    expect(right.gauge.stitchesPer10cm).toBe(front.gauge.stitchesPer10cm * 2);
  });

  it('merges palettes by color and can reverse the back first', () => {
    const front = snap(['01']);
    const back: ChartSnapshot = { ...snap(['01']), palette: [{ id: 0, hex: '#2F8FD8' }, { id: 1, hex: '#123456' }], backgroundColorId: 0 };
    const c = combineSides(front, back, 'left', false);
    // Back id 0 (blue) is front id 1; back id 1 (#123456) is new.
    const newId = c.palette.find((p) => p.hex === '#123456')!.id;
    expect(rowsOf(c)).toEqual([`0${newId}11`]);
    const reversed = combineSides(front, back, 'left', true);
    // Reversed back "01" → blue/new swapped, then mirrored.
    expect(rowsOf(reversed)).toEqual([`011${newId}`]);
  });

  it('pair runs group equal pairs in knitting order', () => {
    expect(pairRuns([1, 2, 1, 2, 2, 1, 1, 1])).toEqual([
      { first: 1, second: 2, count: 2 }, { first: 2, second: 1, count: 1 }, { first: 1, second: 1, count: 1 },
    ]);
    expect(pairRuns([1])).toEqual([]);
  });
});

describe('double-sided projects (owner 2026-12-11)', () => {
  const stamp = { id: uid(1), now: NOW };
  const make = (reverse = false) => createProject(stamp, {
    name: 'Cowl', chart: chart(['0110', '1001']), back: { chart: chart(['0011', '1100']), reverse },
    construction: 'flat', startSide: 'right', unitSize: 2,
  });

  it('knits the combined chart and keeps both sides', () => {
    const p = make();
    expect(p.chart?.width).toBe(8);
    expect(p.sides?.front.width).toBe(4);
    expect(p.sides?.reverseBack).toBe(false);
    expect(rowStitchCount(p)).toBe(8);
    expect(validateKnitProject(p)).toEqual([]);
  });

  it('counts units in pairs: a unit of 2 is 4 stitches', () => {
    const p = make();
    expect(unitStitches(p)).toBe(4);
    expect(rowUnits(p).map((u) => u.xs.length)).toEqual([4, 4]);
    expect(toggleUnit(p, 1).completedUnits).toEqual([1]);
    expect(toggleUnit(p, 2).completedUnits).toEqual([]);
  });

  it('never reverses rows: the combined chart gives every stitch', () => {
    const p = goToRow(make(), 2);
    expect(isReversedRow(p)).toBe(false);
    expect(stripUnits(p)).toEqual(rowUnits(p));
  });

  it('keeps the reverse choice only where it is allowed', () => {
    expect(make(true).sides?.reverseBack).toBe(true);
    const three = createProject(stamp, {
      name: 'X', chart: chart(['012']), back: { chart: chart(['123']), reverse: true }, construction: 'loop', startSide: 'right',
    });
    expect(three.sides?.reverseBack).toBe(false);
  });

  it('update chart takes new sides with the same choice', () => {
    const p = make(true);
    const q = replaceSides(goToRow(p, 2), snap(['1111', '1111']), snap(['0000', '0101']));
    expect(q.currentRow).toBe(2);
    expect(q.sides?.reverseBack).toBe(true);
    expect(q.chart?.width).toBe(8);
  });

  it('round-trips through the backup format and is part of the fingerprint', () => {
    const p = make();
    const back = projectFromJson(JSON.parse(JSON.stringify(projectToJson(p))) as Record<string, unknown>);
    expect(back).toEqual(p);
    expect(fingerprint('project', p)).not.toBe(fingerprint('project', { ...p, sides: make(true).sides! }));
    const { sides: _s, ...plain } = p;
    expect(fingerprint('project', plain)).not.toBe(fingerprint('project', p));
  });
});

describe('flat double knitting: even rows reversed (owner 2026-12-11)', () => {
  const stamp = { id: uid(1), now: NOW };
  const make = (construction: 'flat' | 'loop') => createProject(stamp, {
    name: 'Scarf', chart: dk(['0011', '0111']), construction, startSide: 'right', unitSize: 2,
  });

  it('shows the other color on even rows of a flat project', () => {
    const p = make('flat');
    expect(isReversedRow(p)).toBe(false);
    expect(rowRuns(p)).toEqual([{ color: 1, count: 3 }, { color: 0, count: 1 }]);
    const row2 = goToRow(p, 2);
    expect(isReversedRow(row2)).toBe(true);
    // Row 2 (top) "0011" is read from the left: 0 0 1 1 → shown reversed 1 1 0 0.
    expect(rowUnits(row2).flatMap((u) => u.colors)).toEqual([0, 0, 1, 1]);
    expect(stripUnits(row2).flatMap((u) => u.colors)).toEqual([1, 1, 0, 0]);
    expect(rowRuns(row2)).toEqual([{ color: 1, count: 2 }, { color: 0, count: 2 }]);
  });

  it('never reverses loop rows or Simple charts', () => {
    expect(isReversedRow(goToRow(make('loop'), 2))).toBe(false);
    const simpleFlat = createProject(stamp, { name: 'S', chart: chart(['01', '10']), construction: 'flat', startSide: 'right' });
    expect(isReversedRow(goToRow(simpleFlat, 2))).toBe(false);
  });
});
