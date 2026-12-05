import { describe, expect, it } from 'vitest';
import { applyEdit, contentOf, diffFromWrites, stateEdit, type Edit } from '../../../src/core/chart/edits';
import { canRedo, canUndo, emptyHistory, perform, record, redo, undo } from '../../../src/core/chart/history';
import { exampleChart } from '../../fixtures/example';

describe('cell diffs', () => {
  it('keeps only real changes, last write wins, sorted', () => {
    const cells = Uint8Array.from([0, 1, 0, 1]);
    const d = diffFromWrites(cells, [3, 0, 1, 0], [0, 1, 1, 0]);
    expect(Array.from(d.indices)).toEqual([3]);
    expect(Array.from(d.before)).toEqual([1]);
    expect(Array.from(d.after)).toEqual([0]);
  });
});

describe('undo history (ED-17, plan §4.7)', () => {
  const paint = (i: number, v: number): Edit => {
    const c = exampleChart();
    return { kind: 'cells', diff: diffFromWrites(c.cells, [i], v) };
  };

  it('perform, undo and redo restore the exact cells and never mutate', () => {
    const c0 = exampleChart();
    const snapshot = c0.cells.slice();
    let s = perform(c0, emptyHistory(), paint(0, 1));
    expect(s.chart.cells[0]).toBe(1);
    expect(c0.cells).toEqual(snapshot);
    s = undo(s.chart, s.history);
    expect(s.chart.cells).toEqual(snapshot);
    expect(canRedo(s.history)).toBe(true);
    s = redo(s.chart, s.history);
    expect(s.chart.cells[0]).toBe(1);
    expect(canUndo(s.history)).toBe(true);
  });

  it('a new edit clears redo', () => {
    let s = perform(exampleChart(), emptyHistory(), paint(0, 1));
    s = undo(s.chart, s.history);
    s = perform(s.chart, s.history, paint(1, 1));
    expect(canRedo(s.history)).toBe(false);
  });

  it('keeps at most 200 steps, dropping the oldest', () => {
    let h = emptyHistory();
    for (let i = 0; i < 205; i++) h = record(h, paint(i % 20, 1));
    expect(h.past).toHaveLength(200);
  });

  it('undo/redo with empty lists change nothing', () => {
    const c = exampleChart();
    expect(undo(c, emptyHistory()).chart).toBe(c);
    expect(redo(c, emptyHistory()).chart).toBe(c);
  });

  it('state edits swap the whole content (structural changes)', () => {
    const c = exampleChart();
    const after = { ...contentOf(c), width: 4, height: 5, cells: new Uint8Array(20) };
    const e = stateEdit(c, after);
    const done = applyEdit(c, e);
    expect([done.width, done.height]).toEqual([4, 5]);
    const back = applyEdit(done, e, 'undo');
    expect([back.width, back.height]).toEqual([5, 4]);
    expect(back.cells).toEqual(c.cells);
    expect(back.id).toBe(c.id);
  });
});
