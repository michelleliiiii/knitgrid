// Plan §10.1 "Import/merge" cases, plus the agreed §5.6 changes.
import { describe, expect, it } from 'vitest';
import { createCounterProject, createFolder, createGauge, createYarn } from '../../../src/core/model/factories';
import type { Asset, Chart, Gauge, KnitProject, Yarn } from '../../../src/core/model/types';
import { mergeImport, type IncomingData, type LocalData } from '../../../src/core/importexport/mergeImport';
import { sha256Hex } from '../../../src/core/importexport/sha256';
import { at, exampleChart, uid } from '../../fixtures/example';

const NOW = at(30);

const yarn = (id: number, over: Partial<Yarn> = {}): Yarn => ({
  ...createYarn({ id: uid(id), now: at(0) }, { name: 'Merino', weight: 'DK', colors: [{ id: uid(id), hex: '#2F8FD8' }] }), ...over,
});
const gauge = (id: number, yarnId: number | null, over: Partial<Gauge> = {}): Gauge => ({
  ...createGauge({ id: uid(id), now: at(0) }, {
    yarnId: yarnId === null ? null : uid(yarnId), stitchType: 'double-knitting', needleSize: '3.5 mm',
    stitchesPer10cm: 22, rowsPer10cm: 30,
  }),
  ...over,
});
const chart = (id: number, over: Partial<Chart> = {}): Chart => ({ ...exampleChart(), id: uid(id), ...over });
const project = (id: number, over: Partial<KnitProject> = {}): KnitProject => ({
  ...createCounterProject({ id: uid(id), now: at(0) }, { name: 'Hat' }), ...over,
});

function incoming(over: Partial<IncomingData> = {}): IncomingData {
  return { yarns: [], gauges: [], folders: [], assets: [], charts: [], projects: [], ...over };
}
function local(over: Partial<LocalData> = {}): LocalData {
  return { yarns: [], gauges: [], folders: [], assetIds: [], charts: [], projects: [], ...over };
}
const run = (inc: IncomingData, loc: LocalData) => mergeImport(inc, loc, { now: NOW });
const nothingWritten = (plan: ReturnType<typeof run>) => {
  expect(plan.put).toEqual({ yarn: [], gauge: [], folder: [], chart: [], project: [] });
  expect(plan.assets).toEqual([]);
  expect(plan.previousVersions).toEqual([]);
};

describe('mergeImport', () => {
  it('adds everything into an empty library, keeping ids', () => {
    const data = incoming({
      yarns: [yarn(1)], gauges: [gauge(2, 1)], folders: [createFolder({ id: uid(3), now: at(0) }, 'Scarf')],
      charts: [chart(4, { folderId: uid(3) })], projects: [project(5)],
    });
    const plan = run(data, local());
    expect(plan.put.yarn.map((y) => y.id)).toEqual([uid(1)]);
    expect(plan.put.gauge[0]!.yarnId).toBe(uid(1));
    expect(plan.put.chart[0]!.folderId).toBe(uid(3));
    expect(plan.report.added.map((i) => i.kind)).toEqual(['yarn', 'gauge', 'folder', 'chart', 'project']);
    expect(plan.report.added[3]).toEqual({ kind: 'chart', id: uid(4), name: 'Example motif' });
  });

  it('importing the same data twice changes nothing (S4)', () => {
    const data = incoming({ yarns: [yarn(1)], gauges: [gauge(2, 1)], charts: [chart(4)], projects: [project(5)] });
    const first = run(data, local());
    const plan = run(data, local({
      yarns: first.put.yarn, gauges: first.put.gauge, charts: first.put.chart, projects: first.put.project,
    }));
    nothingWritten(plan);
    expect(plan.report.skipped).toHaveLength(4);
    expect(plan.report.added).toEqual([]);
  });

  describe('(a) same id, different content', () => {
    it('newer incoming wins; the local version goes to the previous-version slot', () => {
      const mine = yarn(1);
      const theirs = yarn(1, { name: 'Merino Blue', updatedAt: at(5) });
      const plan = run(incoming({ yarns: [theirs] }), local({ yarns: [mine] }));
      expect(plan.put.yarn).toEqual([theirs]);
      expect(plan.previousVersions).toEqual([{ kind: 'yarn', entityId: uid(1), savedAt: NOW, data: mine }]);
      expect(plan.report.updated).toEqual([{ kind: 'yarn', id: uid(1), name: 'Merino Blue' }]);
    });

    it('older incoming loses; it is kept in the previous-version slot', () => {
      const mine = yarn(1, { name: 'Mine', updatedAt: at(9) });
      const theirs = yarn(1, { name: 'Theirs', updatedAt: at(5) });
      const plan = run(incoming({ yarns: [theirs] }), local({ yarns: [mine] }));
      expect(plan.put.yarn).toEqual([]);
      expect(plan.previousVersions).toEqual([{ kind: 'yarn', entityId: uid(1), savedAt: NOW, data: theirs }]);
      expect(plan.report.keptLocal).toEqual([{ kind: 'yarn', id: uid(1), name: 'Mine' }]);
    });

    it('equal timestamps keep the local version', () => {
      const mine = yarn(1, { name: 'Mine' });
      const theirs = yarn(1, { name: 'Theirs' });
      const plan = run(incoming({ yarns: [theirs] }), local({ yarns: [mine] }));
      expect(plan.put.yarn).toEqual([]);
      expect(plan.previousVersions[0]!.data).toBe(theirs);
      expect(plan.report.keptLocal).toHaveLength(1);
    });

    it('timestamps in different ISO formats compare by time', () => {
      const mine = yarn(1, { name: 'Mine', updatedAt: '2026-12-05T18:00:00+08:00' }); // 10:00Z
      const theirs = yarn(1, { name: 'Theirs', updatedAt: '2026-12-05T10:01:00Z' });
      expect(run(incoming({ yarns: [theirs] }), local({ yarns: [mine] })).report.updated).toHaveLength(1);
    });

    it('compares ALL content: a different viewMode or notes counts as a change', () => {
      const mine = project(5);
      const plan = run(incoming({ projects: [{ ...mine, viewMode: 'whole', updatedAt: at(2) }] }), local({ projects: [mine] }));
      expect(plan.report.updated).toHaveLength(1);
      const plan2 = run(incoming({ projects: [{ ...mine, notes: 'x', updatedAt: at(2) }] }), local({ projects: [mine] }));
      expect(plan2.report.updated).toHaveLength(1);
    });

    it('lastOpenedAt alone is not a change; the later value is kept', () => {
      const mine = project(5, { lastOpenedAt: at(1) });
      const plan = run(incoming({ projects: [{ ...mine, lastOpenedAt: at(8) }] }), local({ projects: [mine] }));
      expect(plan.report.skipped).toHaveLength(1);
      expect(plan.previousVersions).toEqual([]);
      expect(plan.put.project).toEqual([{ ...mine, lastOpenedAt: at(8) }]);
      // An older lastOpenedAt writes nothing.
      nothingWritten(run(incoming({ projects: [{ ...mine, lastOpenedAt: at(0) }] }), local({ projects: [mine] })));
    });

    it('the winner keeps the later lastOpenedAt of the two', () => {
      const mine = project(5, { lastOpenedAt: at(20) });
      const theirs = project(5, { currentRow: 7, updatedAt: at(10), lastOpenedAt: at(10) });
      const plan = run(incoming({ projects: [theirs] }), local({ projects: [mine] }));
      expect(plan.put.project).toEqual([{ ...theirs, lastOpenedAt: at(20) }]);
    });
  });

  describe('(b) different id, identical fingerprint', () => {
    it('merges and remaps references to the local id', () => {
      const mine = yarn(1);
      const theirs = yarn(11, { notes: 'from phone', updatedAt: at(4) });
      const plan = run(incoming({ yarns: [theirs], gauges: [gauge(12, 11)] }), local({ yarns: [mine] }));
      expect(plan.put.yarn).toEqual([]);
      expect(plan.report.merged).toEqual([{ kind: 'yarn', id: uid(11), name: 'Merino', localId: uid(1) }]);
      expect(plan.remap.yarn.get(uid(11))).toBe(uid(1));
      expect(plan.put.gauge[0]!.yarnId).toBe(uid(1));
    });

    it('chains: once the yarn and gauge merge, a gauge that matched only after remapping also merges', () => {
      const plan = run(
        incoming({ yarns: [yarn(11)], gauges: [gauge(12, 11)] }),
        local({ yarns: [yarn(1)], gauges: [gauge(2, 1)] }),
      );
      expect(plan.report.merged.map((m) => m.localId)).toEqual([uid(1), uid(2)]);
      nothingWritten(plan);
    });

    it('a chart that exists locally with a different id merges (S4)', () => {
      const mine = chart(4, { palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8', yarnId: uid(1) }] });
      const theirs = chart(40, { palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8', yarnId: uid(11) }], folderId: null });
      const theirProject = project(41, {
        chart: { originChartId: uid(40), type: theirs.type, width: 5, height: 4, palette: theirs.palette, backgroundColorId: 0, gauge: theirs.gauge, cells: theirs.cells },
        yarnIds: [uid(11)],
      });
      const plan = run(
        incoming({ yarns: [yarn(11)], charts: [theirs], projects: [theirProject] }),
        local({ yarns: [yarn(1)], charts: [mine] }),
      );
      expect(plan.report.merged.map((m) => [m.kind, m.localId])).toEqual([['yarn', uid(1)], ['chart', uid(4)]]);
      const p = plan.put.project[0]!;
      expect(p.yarnIds).toEqual([uid(1)]);
      expect(p.chart!.originChartId).toBe(uid(4));
      expect(p.chart!.palette[1]!.yarnId).toBe(uid(1));
    });

    it('a deliberate Duplicate (new name) stays separate (A-05)', () => {
      const plan = run(incoming({ charts: [chart(40, { name: 'Example motif copy' })] }), local({ charts: [chart(4)] }));
      expect(plan.report.added).toHaveLength(1);
    });

    it('projects differing only in viewMode merge (agreed change)', () => {
      const plan = run(incoming({ projects: [project(50, { viewMode: 'whole' })] }), local({ projects: [project(5)] }));
      expect(plan.report.merged).toEqual([{ kind: 'project', id: uid(50), name: 'Hat', localId: uid(5) }]);
    });

    it('merging keeps the later lastOpenedAt on the local entity', () => {
      const mine = project(5, { lastOpenedAt: at(1) });
      const plan = run(incoming({ projects: [project(50, { lastOpenedAt: at(9) })] }), local({ projects: [mine] }));
      expect(plan.put.project).toEqual([{ ...mine, lastOpenedAt: at(9) }]);
    });

    it('duplicates inside one zip collapse into the first', () => {
      const plan = run(incoming({ yarns: [yarn(11), yarn(12)], gauges: [gauge(13, 12)] }), local());
      expect(plan.put.yarn.map((y) => y.id)).toEqual([uid(11)]);
      expect(plan.put.gauge[0]!.yarnId).toBe(uid(11));
    });
  });

  describe('(c) possible duplicates', () => {
    it('flags a yarn with the same name and color but another weight', () => {
      const plan = run(incoming({ yarns: [yarn(11, { weight: 'Worsted' })] }), local({ yarns: [yarn(1)] }));
      expect(plan.put.yarn.map((y) => y.id)).toEqual([uid(11)]);
      expect(plan.report.possibleDuplicates).toEqual([{ kind: 'yarn', id: uid(11), name: 'Merino', existingId: uid(1) }]);
    });

    it('flags a project with the same name and chart but different progress', () => {
      const plan = run(incoming({ projects: [project(50, { currentRow: 12 })] }), local({ projects: [project(5)] }));
      expect(plan.report.possibleDuplicates).toEqual([{ kind: 'project', id: uid(50), name: 'Hat', existingId: uid(5) }]);
    });

    it('does not flag unrelated entities', () => {
      const plan = run(incoming({ yarns: [yarn(11, { name: 'Alpaca' })] }), local({ yarns: [yarn(1)] }));
      expect(plan.report.possibleDuplicates).toEqual([]);
    });
  });

  describe('unreadable entities', () => {
    it('are reported and skipped; everything else still imports', () => {
      const badCells = { ...chart(40), cells: new Uint8Array(3) };
      const plan = run(incoming({ yarns: [{ id: uid(11), name: 7 }, yarn(12)], charts: [badCells], projects: [null] }), local());
      expect(plan.put.yarn.map((y) => y.id)).toEqual([uid(12)]);
      expect(plan.put.chart).toEqual([]);
      expect(plan.report.unreadable.map((u) => [u.kind, u.id])).toEqual([
        ['yarn', uid(11)], ['chart', uid(40)], ['project', undefined],
      ]);
      expect(plan.report.unreadable[1]!.issues).toEqual([{ path: 'cells', code: 'cellsLength' }]);
    });
  });

  describe('assets', () => {
    const bytes = Uint8Array.from([137, 80, 78, 71, 1, 2, 3]);
    const asset: Asset = { id: sha256Hex(bytes), mimeType: 'image/png', bytes, createdAt: at(0) };

    it('adds new assets and skips ones already stored (content hash = id)', () => {
      expect(run(incoming({ assets: [asset] }), local()).assets).toEqual([asset]);
      const plan = run(incoming({ assets: [asset, asset] }), local({ assetIds: [asset.id] }));
      expect(plan.assets).toEqual([]);
      expect(plan.report.assets).toEqual({ added: 0, skipped: 2 });
    });

    it('rejects an asset whose bytes do not match its id', () => {
      const plan = run(incoming({ assets: [{ ...asset, bytes: Uint8Array.from([1]) }] }), local());
      expect(plan.report.unreadable).toEqual([{ kind: 'asset', id: asset.id, issues: [{ path: 'bytes', code: 'hashMismatch' }] }]);
    });
  });

  it('never mutates its inputs', () => {
    const theirs = yarn(11);
    const inc = incoming({ yarns: [theirs], gauges: [gauge(12, 11)] });
    const snapshot = JSON.stringify(inc);
    run(inc, local({ yarns: [yarn(1)] }));
    expect(JSON.stringify(inc)).toBe(snapshot);
  });

  it('handles a 170 x 800 chart quickly', () => {
    const big = chart(60, { width: 170, height: 800, cells: new Uint8Array(170 * 800) });
    const t = performance.now();
    const plan = run(incoming({ charts: [big] }), local({ charts: [{ ...big, id: uid(61) }] }));
    expect(plan.report.merged).toHaveLength(1);
    expect(performance.now() - t).toBeLessThan(1000);
  });
});
