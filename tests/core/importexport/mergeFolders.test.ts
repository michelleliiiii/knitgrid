import { describe, expect, it } from 'vitest';
import { createFolder } from '../../../src/core/model/factories';
import { mergeImport } from '../../../src/core/importexport/mergeImport';
import { at, exampleChart, uid } from '../../fixtures/example';

const folder = (id: number, name: string) => createFolder({ id: uid(id), now: at(0) }, name);
const empty = { yarns: [], gauges: [], folders: [], assets: [], charts: [], projects: [] };

describe('importing folders (case-sensitive names)', () => {
  it('a folder with exactly the same name merges, and its charts move to the local folder', () => {
    const plan = mergeImport(
      { ...empty, folders: [folder(11, 'Scarf')], charts: [{ ...exampleChart(), folderId: uid(11) }] },
      { ...empty, assetIds: [], folders: [folder(1, 'Scarf')] },
      { now: at(9) },
    );
    expect(plan.report.merged).toEqual([{ kind: 'folder', id: uid(11), name: 'Scarf', localId: uid(1) }]);
    expect(plan.put.chart[0]!.folderId).toBe(uid(1));
  });

  it('a folder whose name differs only in case is a separate folder', () => {
    const plan = mergeImport(
      { ...empty, folders: [folder(11, 'scarf')] },
      { ...empty, assetIds: [], folders: [folder(1, 'Scarf')] },
      { now: at(9) },
    );
    expect(plan.report.added).toEqual([{ kind: 'folder', id: uid(11), name: 'scarf' }]);
    expect(plan.report.merged).toEqual([]);
  });
});

describe('imported folder rename that clashes (owner decision: rename for identification)', () => {
  it('renames the imported folder "Name (2)" and reports it', () => {
    const mine = folder(1, 'Socks');
    const other = folder(2, 'Hats');
    const renamedOnPhone = { ...mine, name: 'Hats', updatedAt: at(5) };
    const plan = mergeImport(
      { ...empty, folders: [renamedOnPhone] },
      { ...empty, assetIds: [], folders: [mine, other] },
      { now: at(9) },
    );
    expect(plan.put.folder).toEqual([{ ...renamedOnPhone, name: 'Hats (2)', updatedAt: at(9) }]);
    expect(plan.report.renamed).toEqual([{ kind: 'folder', id: uid(1), from: 'Hats', to: 'Hats (2)' }]);
    expect(plan.report.updated).toEqual([{ kind: 'folder', id: uid(1), name: 'Hats (2)' }]);
  });

  it('picks the first free number', () => {
    const plan = mergeImport(
      { ...empty, folders: [{ ...folder(1, 'Hats'), updatedAt: at(5) }] },
      { ...empty, assetIds: [], folders: [folder(1, 'Socks'), folder(2, 'Hats'), folder(3, 'Hats (2)')] },
      { now: at(9) },
    );
    expect(plan.report.renamed[0]!.to).toBe('Hats (3)');
  });

  it('a case-only difference is not a clash', () => {
    const plan = mergeImport(
      { ...empty, folders: [{ ...folder(1, 'hats'), updatedAt: at(5) }] },
      { ...empty, assetIds: [], folders: [folder(1, 'Socks'), folder(2, 'Hats')] },
      { now: at(9) },
    );
    expect(plan.report.renamed).toEqual([]);
    expect(plan.put.folder[0]!.name).toBe('hats');
  });
});
