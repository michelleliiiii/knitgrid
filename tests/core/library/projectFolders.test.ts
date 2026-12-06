import { describe, expect, it } from 'vitest';
import { fingerprint } from '../../../src/core/importexport/fingerprint';
import { emptyRemap, rewriteProject } from '../../../src/core/importexport/references';
import { createProject } from '../../../src/core/knit/tracker';
import { chartsInFolder, folderEntries, moveProjectToFolder, unfileProjects } from '../../../src/core/library/charts';
import { createFolder } from '../../../src/core/model/factories';
import { checkFolderName, foldersOfScope } from '../../../src/core/model/folders';
import { validateFolder, validateKnitProject } from '../../../src/core/model/validate';
import { at, NOW, uid } from '../../fixtures/example';

describe('project folders (owner 2026-12-06)', () => {
  const chartFolder = createFolder({ id: uid(40), now: NOW }, 'Hats');
  const projectFolder = createFolder({ id: uid(41), now: NOW }, 'Hats', 'project');
  const p = createProject({ id: uid(1), now: NOW }, { name: 'Socks', chart: null, construction: 'loop', startSide: 'right' });

  it('keeps chart and project folders apart', () => {
    expect(projectFolder.scope).toBe('project');
    expect('scope' in chartFolder).toBe(false);
    expect(validateFolder(projectFolder)).toEqual([]);
    expect(validateFolder({ ...chartFolder, scope: 'yarn' }).map((i) => i.code)).toEqual(['enum']);
    const all = [chartFolder, projectFolder];
    expect(foldersOfScope(all, undefined)).toEqual([chartFolder]);
    expect(foldersOfScope(all, 'project')).toEqual([projectFolder]);
    // The same name in the other list is allowed; checks use one list only.
    expect(checkFolderName('Hats', foldersOfScope(all, 'project'))).toBe('taken');
    expect(fingerprint('folder', chartFolder)).not.toBe(fingerprint('folder', projectFolder));
  });

  it('moves projects in and out of a folder', () => {
    const moved = moveProjectToFolder(p, uid(41), at(5));
    expect(moved).toMatchObject({ folderId: uid(41), updatedAt: at(5) });
    expect(validateKnitProject(moved)).toEqual([]);
    expect(moveProjectToFolder(moved, uid(41), at(6))).toBe(moved);
    const back = moveProjectToFolder(moved, null, at(7));
    expect('folderId' in back).toBe(false);
    expect(validateKnitProject({ ...p, folderId: 'nope' }).map((i) => i.path)).toEqual(['folderId']);
  });

  it('lists, unfiles and remaps project folders', () => {
    const a = moveProjectToFolder(p, uid(41), at(12));
    const b = { ...p, id: uid(2) };
    expect(chartsInFolder([a, b], 'unfiled').map((x) => x.id)).toEqual([uid(2)]);
    expect(folderEntries([projectFolder], [a, b], 'date').map((e) => [e.count, e.updatedAt])).toEqual([[1, at(12)]]);
    expect(unfileProjects([a, b], uid(41), at(13))).toEqual([{ ...b, id: uid(1), updatedAt: at(13) }]);
    const remap = emptyRemap();
    remap.folder.set(uid(41), uid(99));
    expect(rewriteProject(a, remap).folderId).toBe(uid(99));
  });
});
