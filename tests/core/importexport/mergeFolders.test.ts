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
