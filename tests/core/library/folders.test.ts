import { describe, expect, it } from 'vitest';
import { chartsInFolder, folderEntries, moveChartToFolder, renameFolder, unfileCharts } from '../../../src/core/library/charts';
import { createFolder } from '../../../src/core/model/factories';
import { validateChart, validateFolder } from '../../../src/core/model/validate';
import { at, uid } from '../../fixtures/example';
import { sampleLibrary } from '../../fixtures/library';

describe('folders (LIB-05)', () => {
  const lib = sampleLibrary();
  const chart = lib.charts[0]!;
  const f = uid(40), g = uid(41);
  const a = { ...chart, id: uid(50), folderId: f };
  const b = { ...chart, id: uid(51), folderId: null };
  const c = { ...chart, id: uid(52), folderId: g };

  it('filters by folder', () => {
    expect(chartsInFolder([a, b, c], 'all')).toHaveLength(3);
    expect(chartsInFolder([a, b, c], 'unfiled').map((x) => x.id)).toEqual([uid(51)]);
    expect(chartsInFolder([a, b, c], f).map((x) => x.id)).toEqual([uid(50)]);
  });

  it('lists folders with chart count and last edited, sorted (LIB-05)', () => {
    const F = { id: f, name: 'Hats', updatedAt: at(1) }, G = { id: g, name: 'Bags', updatedAt: at(9) };
    const x = { ...a, updatedAt: at(12) }, y = { ...a, id: uid(53), updatedAt: at(3) };
    const byDate = folderEntries([F, G], [x, y, b, c], 'date');
    expect(byDate.map((e) => [e.folder.name, e.count, e.updatedAt])).toEqual([['Hats', 2, at(12)], ['Bags', 1, at(9)]]);
    expect(folderEntries([F, G], [], 'name').map((e) => [e.folder.name, e.count])).toEqual([['Bags', 0], ['Hats', 0]]);
  });

  it('moves a chart and unfiles a deleted folder', () => {
    const moved = moveChartToFolder(b, g, at(5));
    expect(moved).toMatchObject({ folderId: g, updatedAt: at(5) });
    expect(validateChart(moved)).toEqual([]);
    expect(moveChartToFolder(moved, g, at(6))).toBe(moved);
    expect(unfileCharts([a, b, c], f, at(7))).toEqual([{ ...a, folderId: null, updatedAt: at(7) }]);
  });

  it('renames with the outer spaces removed', () => {
    const folder = createFolder({ id: f, now: at(1) }, 'Scarf');
    expect(renameFolder(folder, '  Hats ', at(2))).toMatchObject({ name: 'Hats', updatedAt: at(2) });
    expect(renameFolder(folder, ' Scarf ', at(2))).toBe(folder);
    expect(validateFolder(renameFolder(folder, 'Hats', at(2)))).toEqual([]);
  });
});
