import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../../../src/core/model/constants';
import { checkSchemaVersion, migrateEntity, MIGRATIONS, type MigrationStep } from '../../../src/core/model/migrations';

describe('schema versions (plan §4.4, §5.5)', () => {
  it('classifies versions', () => {
    expect(checkSchemaVersion(SCHEMA_VERSION)).toBe('current');
    expect(checkSchemaVersion(1, 3)).toBe('older');
    expect(checkSchemaVersion(SCHEMA_VERSION + 1)).toBe('newer');
    expect(checkSchemaVersion(0)).toBe('invalid');
    expect(checkSchemaVersion('1')).toBe('invalid');
    expect(checkSchemaVersion(undefined)).toBe('invalid');
  });

  it('has a migration step for every older version', () => {
    for (let v = 1; v < SCHEMA_VERSION; v++) expect(MIGRATIONS[v]).toBeDefined();
  });

  it('leaves current data unchanged', () => {
    const data = { schemaVersion: SCHEMA_VERSION, name: 'x' };
    expect(migrateEntity('chart', data, SCHEMA_VERSION)).toEqual({ ok: true, data });
  });

  it('refuses newer data and invalid versions', () => {
    expect(migrateEntity('chart', {}, SCHEMA_VERSION + 1)).toEqual({ ok: false, reason: 'newer' });
    expect(migrateEntity('chart', {}, 'v1')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('applies steps in order, per kind, without mutating the input', () => {
    const steps: Record<number, MigrationStep> = {
      1: { chart: (d) => ({ ...d, guideInterval: 5 }) },
      2: { chart: (d) => ({ ...d, name: `${String(d.name)}!` }), yarn: (d) => ({ ...d, weight: 'DK' }) },
    };
    const input = { schemaVersion: 1, name: 'a' };
    expect(migrateEntity('chart', input, 1, steps, 3)).toEqual({
      ok: true, data: { schemaVersion: 3, name: 'a!', guideInterval: 5 },
    });
    expect(input).toEqual({ schemaVersion: 1, name: 'a' });
    expect(migrateEntity('yarn', { name: 'y' }, 2, steps, 3)).toEqual({ ok: true, data: { name: 'y', weight: 'DK' } });
    expect(migrateEntity('folder', { name: 'f' }, 1, steps, 3)).toEqual({ ok: true, data: { name: 'f' } });
  });
});
