import { describe, expect, it } from 'vitest';
import {
  BackupError, backupFileName, buildBackupFiles, chartFromJson, chartToJson, parseBackupFiles, parseSingleChart,
  selectForExport, type BackupData, type BackupFiles,
} from '../../../src/core/importexport/backupFormat';
import { SCHEMA_VERSION } from '../../../src/core/model/constants';
import { exampleChart, exampleJson, uid } from '../../fixtures/example';
import { sampleLibrary } from '../../fixtures/library';

const info = { exportedAt: '2026-12-05T10:00:00.000Z', appVersion: '0.1.0', scope: 'everything' as const };

/** Plain parsed data, with assets keyed by the manifest time (createdAt is not in the zip). */
function sorted(d: BackupData) {
  const byId = <T extends { id: string }>(xs: T[]) => [...xs].sort((a, b) => (a.id < b.id ? -1 : 1));
  return { ...d, yarns: byId(d.yarns), gauges: byId(d.gauges), folders: byId(d.folders), charts: byId(d.charts), projects: byId(d.projects) };
}

function expectCode(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(BackupError);
    expect((e as BackupError).code).toBe(code);
    return;
  }
  throw new Error('expected a BackupError');
}

describe('backup file name (plan §5.5)', () => {
  it('uses local date and time', () => {
    expect(backupFileName(new Date(2026, 11, 5, 9, 7))).toBe('knitgrid-backup-20261205-0907.zip');
  });
});

describe('chart JSON (cellsBase64)', () => {
  it('matches Appendix A and round-trips', () => {
    const json = chartToJson(exampleChart());
    expect(json.cellsBase64).toBe(exampleJson.cellsBase64);
    expect(json).not.toHaveProperty('cells');
    expect(chartFromJson(json)).toEqual(exampleChart());
  });

  it('reports bad base64', () => {
    const issues: { path: string; code: string }[] = [];
    const out = chartFromJson({ ...chartToJson(exampleChart()), cellsBase64: '***' }, issues as never);
    expect(issues).toEqual([{ path: 'cellsBase64', code: 'base64' }]);
    expect(out).not.toHaveProperty('cells');
  });
});

describe('buildBackupFiles / parseBackupFiles', () => {
  it('has the plan §5.5 layout', () => {
    const files = buildBackupFiles(sampleLibrary(), info);
    expect(Object.keys(files).sort()).toEqual([
      `assets/${sampleLibrary().assets[0]!.id}.png`,
      `charts/${uid(30)}.json`,
      `charts/${uid(31)}.json`,
      'folders.json',
      'gauges.json',
      'manifest.json',
      `projects/${uid(40)}.json`,
      'yarns.json',
    ]);
    expect(JSON.parse(files['manifest.json'] as string)).toEqual({
      app: 'knitgrid', schemaVersion: SCHEMA_VERSION, ...info,
      counts: { yarns: 3, gauges: 1, folders: 1, charts: 2, projects: 1, assets: 1 },
    });
  });

  it('round trip yields identical entities (plan §10.1 Format)', () => {
    const lib = sampleLibrary();
    lib.assets[0]!.createdAt = info.exportedAt;
    const parsed = parseBackupFiles(buildBackupFiles(lib, info));
    expect(parsed.unreadable).toEqual([]);
    expect(sorted(parsed.incoming as unknown as BackupData)).toEqual(sorted(lib));
  });

  it('refuses files that are not KnitGrid backups', () => {
    expectCode(() => parseBackupFiles({}), 'notABackup');
    expectCode(() => parseBackupFiles({ 'manifest.json': '{oops' }), 'notABackup');
    expectCode(() => parseBackupFiles({ 'manifest.json': JSON.stringify({ app: 'other', schemaVersion: 1 }) }), 'notABackup');
  });

  it('refuses a newer schema version with a clear code, and an invalid one', () => {
    const files = buildBackupFiles(sampleLibrary(), info);
    const manifest = JSON.parse(files['manifest.json'] as string);
    expectCode(() => parseBackupFiles({ ...files, 'manifest.json': JSON.stringify({ ...manifest, schemaVersion: SCHEMA_VERSION + 1 }) }), 'newerVersion');
    expectCode(() => parseBackupFiles({ ...files, 'manifest.json': JSON.stringify({ ...manifest, schemaVersion: 'x' }) }), 'invalidVersion');
  });

  it('reports damaged files and keeps reading the rest', () => {
    const files: BackupFiles = buildBackupFiles(sampleLibrary(), info);
    files['yarns.json'] = '[{"broken"';
    files[`charts/${uid(31)}.json`] = 'not json';
    const chart30 = JSON.parse(files[`charts/${uid(30)}.json`] as string);
    files[`charts/${uid(30)}.json`] = JSON.stringify({ ...chart30, cellsBase64: '@@' });
    const parsed = parseBackupFiles(files);
    expect(parsed.unreadable.map((u) => [u.kind, u.file, u.issues[0]!.code])).toEqual([
      ['file', 'yarns.json', 'invalidJson'],
      ['chart', `charts/${uid(30)}.json`, 'base64'],
      ['chart', `charts/${uid(31)}.json`, 'invalidJson'],
    ]);
    expect(parsed.incoming.gauges).toHaveLength(1);
    expect(parsed.incoming.projects).toHaveLength(1);
  });

  it('ignores unknown files and tolerates missing lists', () => {
    const files = buildBackupFiles({ yarns: [], gauges: [], folders: [], charts: [], projects: [], assets: [] }, info);
    delete files['folders.json'];
    files['notes.txt'] = 'hello';
    expect(parseBackupFiles(files).unreadable).toEqual([]);
  });
});

describe('single chart file (plan §5.5)', () => {
  it('reads the Appendix A chart file', () => {
    const parsed = parseSingleChart(JSON.stringify(exampleJson));
    // Appendix A is schema 1: it is migrated to the current version on reading.
    expect(parsed.incoming.charts).toEqual([{ ...exampleChart(), schemaVersion: SCHEMA_VERSION }]);
  });
  it('refuses other JSON and newer versions', () => {
    expectCode(() => parseSingleChart('{"name":"x"}'), 'notABackup');
    expectCode(() => parseSingleChart(JSON.stringify({ ...exampleJson, schemaVersion: SCHEMA_VERSION + 1 })), 'newerVersion');
  });
});

describe('selectForExport (BKP-01 "Selected charts")', () => {
  it('includes the chart and what it references, nothing else', () => {
    const lib = sampleLibrary();
    const sel = selectForExport(lib, { chartIds: [uid(30)], includeProjects: false });
    expect(sel.charts.map((c) => c.id)).toEqual([uid(30)]);
    expect(sel.yarns.map((y) => y.id)).toEqual([uid(1), uid(2)]);
    expect(sel.gauges.map((g) => g.id)).toEqual([uid(10)]);
    expect(sel.assets).toHaveLength(1);
    expect(sel.folders).toEqual([]);
    expect(sel.projects).toEqual([]);
  });

  it('optionally includes projects made from the selected charts', () => {
    const lib = sampleLibrary();
    expect(selectForExport(lib, { chartIds: [uid(30)], includeProjects: true }).projects.map((p) => p.id)).toEqual([uid(40)]);
    expect(selectForExport(lib, { chartIds: [uid(31)], includeProjects: true }).projects).toEqual([]);
  });

  it('includes the folder of a selected chart', () => {
    const sel = selectForExport(sampleLibrary(), { chartIds: [uid(31)], includeProjects: false });
    expect(sel.folders.map((f) => f.id)).toEqual([uid(20)]);
    expect(sel.yarns).toEqual([]);
  });
});
