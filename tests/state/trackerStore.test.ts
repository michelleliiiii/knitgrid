import { beforeEach, describe, expect, it } from 'vitest';
import { nextRow, restartProgress, toggleUnit } from '../../src/core/knit/tracker';
import { setDbForTests } from '../../src/state/db';
import { autosaver } from '../../src/state/editorStore';
import { useLibrary } from '../../src/state/libraryStore';
import { useTracker } from '../../src/state/trackerStore';
import { getEntity, listEntities } from '../../src/storage/repositories';
import type { KnitGridDb } from '../../src/storage/db';
import { freshDb } from '../storage/helpers';

const chartParams = {
  name: 'Motif', type: 'simple' as const, width: 7, height: 4,
  gauge: { stitchesPer10cm: 22, rowsPer10cm: 30 },
  palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8' }], backgroundColorId: 0,
};

let db: KnitGridDb;
beforeEach(async () => {
  db = freshDb();
  setDbForTests(db);
  useLibrary.setState({ status: 'idle', yarns: [], gauges: [], folders: [], charts: [], projects: [] });
  useTracker.setState({ project: null });
  await useLibrary.getState().load();
});

async function newProject() {
  const chart = await useLibrary.getState().createChart(chartParams);
  return useLibrary.getState().createProject({ name: 'Scarf', chart, construction: 'flat', startSide: 'right', unitSize: 3 });
}

describe('projects in the library (KNT-01, KNT-02)', () => {
  it('creates, renames, duplicates and deletes', async () => {
    const p = await newProject();
    expect(await getEntity(db, 'project', p.id)).toEqual(p);
    await useLibrary.getState().saveProject({ ...p, name: 'Hat' });
    expect((await getEntity(db, 'project', p.id))?.name).toBe('Hat');
    const copy = await useLibrary.getState().duplicateProject(p.id, 'Hat copy');
    expect(await listEntities(db, 'project')).toHaveLength(2);
    await useLibrary.getState().deleteProject(p.id);
    expect((await listEntities(db, 'project')).map((x) => x.id)).toEqual([copy.id]);
    expect(useLibrary.getState().projects.map((x) => x.id)).toEqual([copy.id]);
  });

  it('restart is saved', async () => {
    const p = await newProject();
    await useLibrary.getState().saveProject(restartProgress(nextRow(p)));
    expect((await getEntity(db, 'project', p.id))?.currentRow).toBe(1);
  });
});

describe('tracker store (KNT-15, D-22)', () => {
  it('opening notes lastOpenedAt without changing updatedAt', async () => {
    const p = await newProject();
    expect(useTracker.getState().open(p.id)).toBe(true);
    await autosaver.flush();
    const saved = await getEntity(db, 'project', p.id);
    expect(saved?.lastOpenedAt).toBeDefined();
    expect(saved?.updatedAt).toBe(p.updatedAt);
  });

  it('saves row, units and counter; reopening restores them', async () => {
    const p = await newProject();
    useTracker.getState().open(p.id);
    useTracker.getState().update(nextRow);
    useTracker.getState().update((x) => toggleUnit(x, 1));
    await useTracker.getState().close();
    const saved = await getEntity(db, 'project', p.id);
    expect(saved).toMatchObject({ currentRow: 2, completedUnits: [1] });
    expect(useLibrary.getState().projects[0]).toMatchObject({ currentRow: 2, completedUnits: [1] });
    useTracker.getState().open(p.id);
    expect(useTracker.getState().project).toMatchObject({ currentRow: 2, completedUnits: [1] });
  });

  it('a change that changes nothing is not saved', async () => {
    const p = await newProject();
    useTracker.getState().open(p.id);
    const before = useTracker.getState().project;
    useTracker.getState().update((x) => toggleUnit(x, 99));
    expect(useTracker.getState().project).toBe(before);
  });
});
