// Schema versioning (plan §4.4, §5.5): older data is migrated step by step,
// newer data is refused with a clear message.

import { SCHEMA_VERSION } from './constants';
import type { EntityKind } from './types';

export type RawEntity = Record<string, unknown>;

/** Upgrades one entity from version `from` to `from + 1`. Must not mutate its input. */
export type MigrationStep = Partial<Record<EntityKind | 'settings', (data: RawEntity) => RawEntity>>;

/**
 * MIGRATIONS[n] upgrades data from version n to n + 1. Kinds without an entry are
 * unchanged by that step. Empty while SCHEMA_VERSION is 1; every new entry needs a test.
 */
export const MIGRATIONS: Readonly<Record<number, MigrationStep>> = {};

export type VersionCheck = 'current' | 'older' | 'newer' | 'invalid';

export function checkSchemaVersion(version: unknown, current = SCHEMA_VERSION): VersionCheck {
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return 'invalid';
  if (version === current) return 'current';
  return version < current ? 'older' : 'newer';
}

export type MigrationResult =
  | { ok: true; data: RawEntity }
  | { ok: false; reason: 'newer' | 'invalid' };

/**
 * Migrates one entity read from version `fromVersion` to `target`. Charts and
 * settings also get their own `schemaVersion` field updated.
 */
export function migrateEntity(
  kind: EntityKind | 'settings',
  data: RawEntity,
  fromVersion: unknown,
  migrations: Readonly<Record<number, MigrationStep>> = MIGRATIONS,
  target: number = SCHEMA_VERSION,
): MigrationResult {
  const check = checkSchemaVersion(fromVersion, target);
  if (check === 'invalid') return { ok: false, reason: 'invalid' };
  if (check === 'newer') return { ok: false, reason: 'newer' };
  let out = data;
  for (let v = fromVersion as number; v < target; v++) {
    const step = migrations[v]?.[kind];
    if (step) out = step(out);
  }
  if ('schemaVersion' in out && out.schemaVersion !== target) out = { ...out, schemaVersion: target };
  return { ok: true, data: out };
}
