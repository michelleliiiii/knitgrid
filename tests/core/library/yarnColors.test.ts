// Yarns with several colors (owner 2026-12-06, schema 2).
import { describe, expect, it } from 'vitest';
import { mergeImport } from '../../../src/core/importexport/mergeImport';
import {
  checkYarnColors, findYarnColor, unlinkYarn, unlinkYarnColors, yarnColorChoices, yarnColorLabel, yarnColorUsage,
} from '../../../src/core/library/yarns';
import { migrateEntity } from '../../../src/core/model/migrations';
import { createYarn } from '../../../src/core/model/factories';
import { validateChart, validateKnitProject, validateYarn } from '../../../src/core/model/validate';
import { at, exampleChart, uid } from '../../fixtures/example';
import { sampleLibrary } from '../../fixtures/library';

const merino = createYarn({ id: uid(1), now: at(0) }, {
  name: 'Merino', weight: 'dk', colors: [{ id: uid(11), hex: '#FFFFFF', name: 'White' }, { id: uid(12), hex: '#C0392B', name: 'Red' }, { id: uid(13), hex: '#2F8FD8' }],
});

describe('yarn colors', () => {
  it('checks the color list', () => {
    expect(validateYarn(merino)).toEqual([]);
    expect(checkYarnColors(merino.colors)).toBeNull();
    expect(checkYarnColors([])).toBe('empty');
    expect(checkYarnColors([{ hex: '#12' }])).toBe('hex');
    expect(checkYarnColors([{ hex: '#ffffff' }, { hex: '#FFFFFF' }])).toBe('duplicate');
  });

  it('labels and lists every color with the yarn name', () => {
    expect(yarnColorChoices([merino]).map((c) => c.label)).toEqual(['Merino · White', 'Merino · Red', 'Merino']);
    expect(yarnColorLabel(merino, undefined)).toBe('Merino');
    expect(findYarnColor([merino], uid(1), uid(12)).color?.name).toBe('Red');
    expect(findYarnColor([merino], uid(1), uid(99))).toEqual({ yarn: merino });
  });

  it('removing a color unlinks it in charts and projects', () => {
    const chart = { ...exampleChart(), schemaVersion: 2, palette: [
      { id: 0, hex: '#FFFFFF', yarnId: uid(1), yarnColorId: uid(11) }, { id: 1, hex: '#C0392B', yarnId: uid(1), yarnColorId: uid(12) },
    ] };
    const project = { ...sampleLibrary().projects[0]!, yarnIds: [uid(1)], yarnColorIds: [uid(11), uid(12)] };
    expect(yarnColorUsage(uid(1), [uid(12)], { charts: [chart], projects: [project] })).toBe(2);
    expect(yarnColorUsage(uid(1), [uid(13)], { charts: [chart], projects: [project] })).toBe(0);
    const out = unlinkYarnColors(uid(1), [uid(12)], { charts: [chart], projects: [project] }, at(9));
    expect(out.charts[0]!.palette[1]).toEqual({ id: 1, hex: '#C0392B', yarnId: uid(1) });
    expect(out.charts[0]!.palette[0]!.yarnColorId).toBe(uid(11));
    expect(out.projects[0]!.yarnColorIds).toEqual([uid(11)]);
    expect(validateChart(out.charts[0]!)).toEqual([]);
    expect(validateKnitProject(out.projects[0]!)).toEqual([]);
    // Deleting the yarn drops its colors from projects as well.
    expect(unlinkYarn(uid(1), { gauges: [], charts: [], projects: [project] }, at(9), merino.colors.map((c) => c.id)).projects[0]!.yarnColorIds).toEqual([]);
  });

  it('import: a yarn merged into a local one maps its colors by hex', () => {
    const incomingYarn = { ...merino, id: uid(2), colors: merino.colors.map((c, i) => ({ ...c, id: uid(20 + i) })) };
    const chart = { ...exampleChart(), id: uid(30), schemaVersion: 2, palette: [
      { id: 0, hex: '#FFFFFF', yarnId: uid(2), yarnColorId: uid(20) }, { id: 1, hex: '#2F8FD8' },
    ] };
    const plan = mergeImport(
      { yarns: [incomingYarn], gauges: [], folders: [], assets: [], charts: [chart], projects: [] },
      { yarns: [merino], gauges: [], folders: [], assetIds: [], charts: [], projects: [] },
      { now: at(30) },
    );
    expect(plan.report.merged.map((m) => m.localId)).toEqual([uid(1)]);
    expect(plan.put.chart[0]!.palette[0]).toEqual({ id: 0, hex: '#FFFFFF', yarnId: uid(1), yarnColorId: uid(11) });
  });
});

describe('schema 1 -> 2 migration', () => {
  it('turns a yarn color into a list and links palettes and projects to it', () => {
    const y = migrateEntity('yarn', { id: uid(1), createdAt: at(0), updatedAt: at(0), name: 'M', weight: 'dk', colorHex: '#FFFFFF', colorName: 'Snow' }, 1);
    expect(y).toEqual({ ok: true, data: { id: uid(1), createdAt: at(0), updatedAt: at(0), name: 'M', weight: 'dk', colors: [{ id: uid(1), hex: '#FFFFFF', name: 'Snow' }] } });
    expect(validateYarn(y.ok ? y.data : null)).toEqual([]);
    const plain = migrateEntity('yarn', { id: uid(2), createdAt: at(0), updatedAt: at(0), name: 'N', weight: 'dk', colorHex: '#000000' }, 1);
    expect(plain.ok && plain.data.colors).toEqual([{ id: uid(2), hex: '#000000' }]);

    const c = migrateEntity('chart', { ...exampleChart(), palette: [{ id: 0, hex: '#FFFFFF', yarnId: uid(1) }, { id: 1, hex: '#2F8FD8' }] }, 1);
    expect(c.ok && c.data.schemaVersion).toBe(2);
    expect(c.ok && c.data.palette).toEqual([{ id: 0, hex: '#FFFFFF', yarnId: uid(1), yarnColorId: uid(1) }, { id: 1, hex: '#2F8FD8' }]);

    const p = sampleLibrary().projects[0]!;
    const old = { ...p, chart: { ...p.chart!, palette: [{ id: 0, hex: '#FFFFFF', yarnId: uid(1) }, { id: 1, hex: '#2F8FD8' }] } };
    const m = migrateEntity('project', old as unknown as Record<string, unknown>, 1);
    expect(m.ok && m.data.yarnColorIds).toEqual([uid(1), uid(2)]);
    expect(m.ok && (m.data.chart as { palette: unknown }).palette).toEqual([{ id: 0, hex: '#FFFFFF', yarnId: uid(1), yarnColorId: uid(1) }, { id: 1, hex: '#2F8FD8' }]);
    expect(validateKnitProject(m.ok ? m.data : null)).toEqual([]);
  });
});
