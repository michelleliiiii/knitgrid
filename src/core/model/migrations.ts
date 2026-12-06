// Schema versioning (plan §4.4, §5.5): older data is migrated step by step,
// newer data is refused with a clear message.

import { SCHEMA_VERSION } from './constants';
import type { EntityKind } from './types';

export type RawEntity = Record<string, unknown>;

/** Upgrades one entity from version `from` to `from + 1`. Must not mutate its input. */
export type MigrationStep = Partial<Record<EntityKind | 'settings', (data: RawEntity) => RawEntity>>;

/**
 * MIGRATIONS[n] upgrades data from version n to n + 1. Kinds without an entry are
 * unchanged by that step. Every entry needs a test.
 */
export const MIGRATIONS: Readonly<Record<number, MigrationStep>> = {
  // 1 -> 2 (owner 2026-12-06): a yarn has a list of colors. The old single color
  // becomes the yarn's only color, with id = the yarn's id, so palette links
  // (yarnId) gain yarnColorId = yarnId and projects pick that color.
  1: {
    yarn: (y) => {
      const { colorHex, colorName, ...rest } = y;
      const color: RawEntity = { id: y.id, hex: colorHex };
      if (typeof colorName === 'string') color.name = colorName;
      return { ...rest, colors: [color] };
    },
    chart: (c) => ({ ...c, palette: linkColors(c.palette) }),
    project: (p) => {
      const out: RawEntity = { ...p };
      const chart = p.chart as RawEntity | null | undefined;
      if (chart && typeof chart === 'object') out.chart = { ...chart, palette: linkColors(chart.palette) };
      if (Array.isArray(p.yarnIds) && p.yarnColorIds === undefined) out.yarnColorIds = [...(p.yarnIds as unknown[])];
      return out;
    },
  },
};

/** Schema 1 → 2: a palette color linked to a yarn links to that yarn's (only) color. */
function linkColors(palette: unknown): unknown {
  if (!Array.isArray(palette)) return palette;
  return palette.map((c: unknown) => {
    if (!c || typeof c !== 'object') return c;
    const p = c as RawEntity;
    return typeof p.yarnId === 'string' && p.yarnColorId === undefined ? { ...p, yarnColorId: p.yarnId } : p;
  });
}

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
