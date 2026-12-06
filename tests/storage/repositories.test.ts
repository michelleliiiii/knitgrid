import { describe, expect, it } from 'vitest';
import { createChart, createYarn, InvalidEntityError } from '../../src/core/model/factories';
import { deleteEntity, getEntity, listEntities, putEntities, putEntity } from '../../src/storage/repositories';
import { at, exampleChart, uid } from '../fixtures/example';
import { freshDb } from './helpers';

describe('repositories', () => {
  it('stores and reads entities, with cells as Uint8Array', async () => {
    const db = freshDb();
    const c = exampleChart();
    await putEntity(db, 'chart', c);
    const back = await getEntity(db, 'chart', c.id);
    expect(back).toEqual(c);
    expect(back!.cells).toBeInstanceOf(Uint8Array);
  });

  it('refuses invalid entities and writes nothing', async () => {
    const db = freshDb();
    const bad = { ...exampleChart(), cells: new Uint8Array(3) };
    await expect(putEntity(db, 'chart', bad)).rejects.toThrow(InvalidEntityError);
    const y = createYarn({ id: uid(1), now: at(0) }, { name: 'A', weight: 'DK', colors: [{ id: uid(1), hex: '#000000' }] });
    await expect(putEntities(db, 'yarn', [y, { ...y, id: uid(2), colors: [{ id: uid(2), hex: 'black' }] }])).rejects.toThrow();
    expect(await listEntities(db, 'yarn')).toEqual([]);
  });

  it('lists, replaces and deletes', async () => {
    const db = freshDb();
    const y = createYarn({ id: uid(1), now: at(0) }, { name: 'A', weight: 'DK', colors: [{ id: uid(1), hex: '#000000' }] });
    await putEntities(db, 'yarn', [y, { ...y, id: uid(2), name: 'B' }]);
    await putEntity(db, 'yarn', { ...y, name: 'A2', updatedAt: at(1) });
    expect((await listEntities(db, 'yarn')).map((x) => x.name).sort()).toEqual(['A2', 'B']);
    await deleteEntity(db, 'yarn', uid(2));
    expect((await listEntities(db, 'yarn')).map((x) => x.id)).toEqual([uid(1)]);
  });

  it('saves a 170 x 800 chart in well under a second (plan §8 target: 100 ms in the browser)', async () => {
    const db = freshDb();
    const c = createChart({ id: uid(9), now: at(0) }, {
      name: 'Scarf', type: 'double-knitting', width: 170, height: 800,
      gauge: { stitchesPer10cm: 22, rowsPer10cm: 30 },
      palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#000000' }], backgroundColorId: 0,
    });
    const t = performance.now();
    await putEntity(db, 'chart', c);
    expect(performance.now() - t).toBeLessThan(1000);
    expect((await getEntity(db, 'chart', c.id))!.cells.length).toBe(136_000);
  });
});
