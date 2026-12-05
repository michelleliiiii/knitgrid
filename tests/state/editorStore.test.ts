import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { diffFromWrites } from '../../src/core/chart/edits';
import { setDbForTests } from '../../src/state/db';
import { autosaver, useEditor } from '../../src/state/editorStore';
import { useLibrary } from '../../src/state/libraryStore';
import { getEntity } from '../../src/storage/repositories';
import type { KnitGridDb } from '../../src/storage/db';
import { freshDb } from '../storage/helpers';

const params = {
  name: 'Motif', type: 'double-knitting' as const, width: 5, height: 4,
  gauge: { stitchesPer10cm: 22, rowsPer10cm: 30 },
  palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8' }], backgroundColorId: 0,
};

let db: KnitGridDb;
beforeEach(async () => {
  db = freshDb();
  setDbForTests(db);
  useLibrary.setState({ status: 'idle', yarns: [], gauges: [], folders: [], charts: [], projects: [] });
  useEditor.setState({ chart: null });
  await useLibrary.getState().load();
});
afterEach(() => { vi.useRealTimers(); });

describe('creating a chart (CR-01)', () => {
  it('saves it with background cells and lists it', async () => {
    const c = await useLibrary.getState().createChart(params);
    expect(c.cells.every((v) => v === 0)).toBe(true);
    expect(await getEntity(db, 'chart', c.id)).toEqual(c);
    expect(useLibrary.getState().charts).toHaveLength(1);
  });
});

describe('editor store (ED-17, ED-18)', () => {
  it('opens, edits, undoes and autosaves', async () => {
    const c = await useLibrary.getState().createChart(params);
    expect(useEditor.getState().open(c.id)).toBe(true);
    expect(useEditor.getState().open('nope')).toBe(false);

    useEditor.getState().perform({ kind: 'cells', diff: diffFromWrites(c.cells, [0, 1], 1) });
    expect(useEditor.getState().chart!.cells[0]).toBe(1);
    expect(useEditor.getState().canUndo()).toBe(true);
    // The library list shows the change at once.
    expect(useLibrary.getState().charts[0]!.cells[0]).toBe(1);

    await autosaver.flush();
    expect((await getEntity(db, 'chart', c.id))!.cells[0]).toBe(1);

    useEditor.getState().undo();
    expect(useEditor.getState().chart!.cells[0]).toBe(0);
    useEditor.getState().redo();
    expect(useEditor.getState().chart!.cells[1]).toBe(1);

    useEditor.getState().updateDetails({ name: 'Renamed' });
    await useEditor.getState().close();
    expect(useEditor.getState().chart).toBeNull();
    expect((await getEntity(db, 'chart', c.id))!.name).toBe('Renamed');
  });

  it('closing clears the undo history (A-02)', async () => {
    const c = await useLibrary.getState().createChart(params);
    useEditor.getState().open(c.id);
    useEditor.getState().perform({ kind: 'cells', diff: diffFromWrites(c.cells, [0], 1) });
    await useEditor.getState().close();
    useEditor.getState().open(c.id);
    expect(useEditor.getState().canUndo()).toBe(false);
    expect(useEditor.getState().chart!.cells[0]).toBe(1);
  });
});
