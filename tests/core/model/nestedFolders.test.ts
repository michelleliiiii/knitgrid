import { describe, expect, it } from 'vitest';
import { selectForExport } from '../../../src/core/importexport/backupFormat';
import { mergeImport } from '../../../src/core/importexport/mergeImport';
import { folderEntries, unfileCharts } from '../../../src/core/library/charts';
import { MAX_FOLDER_DEPTH } from '../../../src/core/model/constants';
import { createFolder } from '../../../src/core/model/factories';
import {
  canAddFolderIn, checkFolderMove, childFolders, effectiveParentId, folderDepth, folderPath, folderSubtree, liftSubfolders,
  parentsFirst, setFolderParent, subtreeHeight,
} from '../../../src/core/model/folders';
import type { Folder } from '../../../src/core/model/types';
import { validateFolder } from '../../../src/core/model/validate';
import { at, exampleChart, uid } from '../../fixtures/example';

const folder = (id: number, name: string, parent?: number): Folder => {
  const f = createFolder({ id: uid(id), now: at(0) }, name);
  return parent === undefined ? f : { ...f, parentId: uid(parent) };
};
const empty = { yarns: [], gauges: [], folders: [], assets: [], charts: [], projects: [] };

/** A chain 1 > 2 > … > n. */
const chain = (n: number) => Array.from({ length: n }, (_, i) => folder(i + 1, `L${i + 1}`, i === 0 ? undefined : i));

describe('folders inside folders (owner 2026-12-06, at most 10 levels)', () => {
  const tree = [folder(1, 'Hats'), folder(2, 'Winter', 1), folder(3, 'Kids', 2), folder(4, 'Scarves'), folder(5, 'Summer', 1)];

  it('validates parentId', () => {
    expect(validateFolder(tree[1])).toEqual([]);
    expect(validateFolder({ ...tree[0], parentId: 'x' }).map((i) => i.path)).toEqual(['parentId']);
  });

  it('lists children, paths, depth and subtrees', () => {
    expect(childFolders(tree, null).map((f) => f.name)).toEqual(['Hats', 'Scarves']);
    expect(childFolders(tree, uid(1)).map((f) => f.name)).toEqual(['Winter', 'Summer']);
    expect(folderPath(tree, uid(3)).map((f) => f.name)).toEqual(['Hats', 'Winter', 'Kids']);
    expect(folderDepth(tree, uid(3))).toBe(3);
    expect([...folderSubtree(tree, uid(1))].sort()).toEqual([uid(1), uid(2), uid(3), uid(5)].sort());
    expect(subtreeHeight(tree, uid(1))).toBe(3);
    expect(subtreeHeight(tree, uid(4))).toBe(1);
  });

  it('treats a missing parent or a loop as top level', () => {
    const lost = folder(9, 'Lost', 99);
    expect(childFolders([...tree, lost], null).map((f) => f.name)).toContain('Lost');
    const a = folder(7, 'A', 8), b = folder(8, 'B', 7);
    const byId = new Map([a, b].map((f) => [f.id, f]));
    expect(effectiveParentId(a, byId)).toBeNull();
    expect(childFolders([a, b], null)).toHaveLength(2);
    expect(folderPath([a, b], a.id).map((f) => f.name)).toEqual(['A']);
  });

  it('allows at most 10 levels when adding and moving', () => {
    const ten = chain(MAX_FOLDER_DEPTH);
    expect(canAddFolderIn(ten, uid(9))).toBe(true);
    expect(canAddFolderIn(ten, uid(10))).toBe(false);
    expect(canAddFolderIn(ten, null)).toBe(true);
    const withOther = [...ten, folder(20, 'Other'), folder(21, 'Inner', 20)];
    expect(checkFolderMove(withOther, uid(20), uid(8))).toBe(null); // 8 + 2 = 10 levels
    expect(checkFolderMove(withOther, uid(20), uid(9))).toBe('tooDeep');
  });

  it('refuses moving a folder into itself or a folder inside it, and a name clash', () => {
    expect(checkFolderMove(tree, uid(1), uid(3))).toBe('self');
    expect(checkFolderMove(tree, uid(1), uid(1))).toBe('self');
    expect(checkFolderMove([...tree, folder(6, 'Winter')], uid(6), uid(1))).toBe('taken');
    expect(checkFolderMove(tree, uid(4), uid(1))).toBe(null);
    const moved = setFolderParent(tree[3]!, uid(1), at(4));
    expect(moved).toMatchObject({ parentId: uid(1), updatedAt: at(4) });
    expect('parentId' in setFolderParent(moved, null, at(5))).toBe(false);
    expect(setFolderParent(moved, uid(1), at(6))).toBe(moved);
  });

  it('deleting a folder moves its folders and charts up one level, renaming clashes', () => {
    const folders = [...tree, folder(6, 'Kids', 1)];
    const { changed, parentId } = liftSubfolders(folders, uid(2), at(3));
    expect(parentId).toBe(uid(1));
    expect(changed).toEqual([{ ...folders[2], parentId: uid(1), name: 'Kids (2)', updatedAt: at(3) }]);
    const top = liftSubfolders(tree, uid(1), at(3));
    expect(top.parentId).toBeNull();
    expect(top.changed.map((f) => [f.name, 'parentId' in f])).toEqual([['Winter', false], ['Summer', false]]);
    const c = { ...exampleChart(), folderId: uid(2) };
    expect(unfileCharts([c], uid(2), at(3), uid(1))[0]!.folderId).toBe(uid(1));
  });

  it('folder rows count direct items and subfolders; last edited looks inside', () => {
    const charts = [{ folderId: uid(1), updatedAt: at(1) }, { folderId: uid(3), updatedAt: at(30) }];
    const [hats] = folderEntries(childFolders(tree, null), charts, 'name', undefined, tree);
    expect(hats).toMatchObject({ count: 1, folders: 2, updatedAt: at(30) });
  });
});

describe('importing folders inside folders', () => {
  it('sorts parents first', () => {
    const items = [folder(3, 'C', 2), 'junk', folder(2, 'B', 1), folder(1, 'A')];
    expect(parentsFirst(items).map((f) => (typeof f === 'string' ? f : (f as Folder).name))).toEqual(['A', 'B', 'C', 'junk']);
  });

  it('merges a same-named folder only under the same parent, and remaps parentId', () => {
    const local = [folder(1, 'Hats'), folder(2, 'Winter', 1)];
    // Incoming: its own "Hats" (other id) with "Winter" and "Kids" inside; listed child first.
    const plan = mergeImport(
      { ...empty, folders: [folder(13, 'Kids', 12), folder(12, 'Winter', 11), folder(11, 'Hats'), folder(14, 'Winter')] },
      { ...empty, assetIds: [], folders: local },
      { now: at(9) },
    );
    expect(plan.report.merged.map((m) => [m.id, m.localId])).toEqual([[uid(11), uid(1)], [uid(12), uid(2)]]);
    expect(plan.put.folder.map((f) => [f.name, f.parentId])).toEqual([['Winter', undefined], ['Kids', uid(2)]]);
  });

  it('a renamed folder clashes only with its siblings', () => {
    const mine = folder(2, 'Socks', 1);
    const plan = mergeImport(
      { ...empty, folders: [{ ...mine, name: 'Hats', updatedAt: at(5) }] },
      { ...empty, assetIds: [], folders: [folder(1, 'Hats'), mine] },
      { now: at(9) },
    );
    expect(plan.report.renamed).toEqual([]);
  });

  it('exporting selected charts takes the folders above their folder too', () => {
    const folders = [folder(1, 'Hats'), folder(2, 'Winter', 1), folder(3, 'Other')];
    const chart = { ...exampleChart(), folderId: uid(2) };
    const data = selectForExport({ ...empty, folders, charts: [chart] }, { chartIds: [chart.id], includeProjects: false });
    expect(data.folders.map((f) => f.name)).toEqual(['Hats', 'Winter']);
  });
});
