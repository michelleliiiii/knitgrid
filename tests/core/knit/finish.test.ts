import { describe, expect, it } from 'vitest';
import { createProject, finishProject, goToRow, isFinished, restartProgress } from '../../../src/core/knit/tracker';
import { validateKnitProject } from '../../../src/core/model/validate';
import { NOW, uid } from '../../fixtures/example';
import { sampleLibrary } from '../../fixtures/library';

describe('finish project (owner 2026-12-06)', () => {
  it('puts a chart project in the Finished state', () => {
    const chart = sampleLibrary().charts[0]!;
    const p = goToRow(createProject({ id: uid(1), now: NOW }, {
      name: 'Hat', chart, construction: 'flat', startSide: 'right',
    }), 2);
    const f = finishProject({ ...p, completedUnits: [0], stitchInRow: 3 });
    expect(f).toMatchObject({ currentRow: chart.height + 1, completedUnits: [], stitchInRow: 0 });
    expect(isFinished(f)).toBe(true);
    expect(finishProject(f)).toBe(f);
    expect(validateKnitProject(f)).toEqual([]);
    expect(restartProgress(f).currentRow).toBe(1);
  });

  it('a row counter without a total gets total = current row', () => {
    const base = createProject({ id: uid(2), now: NOW }, { name: 'Socks', chart: null, construction: 'loop', startSide: 'right' });
    const f = finishProject(goToRow(base, 12));
    expect(f).toMatchObject({ totalRows: 12, currentRow: 13 });
    expect(isFinished(f)).toBe(true);
    const withTotal = finishProject(goToRow({ ...base, totalRows: 40 }, 5));
    expect(withTotal).toMatchObject({ totalRows: 40, currentRow: 41 });
  });
});
