// Two ways to compare entities on import (plan §5.6, with the agreed changes):
//
// 1. contentKey: ALL content, for an incoming entity whose id already exists
//    locally. Leaves out only id, createdAt, updatedAt and lastOpenedAt.
// 2. fingerprint: the narrow SHA-256 fingerprint from the §5.6 table, used
//    only to find the same entity stored under a different id. Projects leave
//    out viewMode (agreed change) and lastOpenedAt.
//
// Both expect references already rewritten to their final ids.

import type {
  Chart, ChartSnapshot, EntityByKind, EntityKind, Folder, Gauge, KnitProject, PaletteColor, Yarn,
} from '../model/types';
import { folderNameKey } from '../model/folders';
import { canonicalJson } from './canonical';
import { sha256Hex } from './sha256';

/** Fields that never count as content. */
const NOT_CONTENT = new Set(['id', 'createdAt', 'updatedAt', 'lastOpenedAt']);

/** Canonical text of everything except id, timestamps and lastOpenedAt. Equal text = same content. */
export function contentKey(entity: object): string {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(entity)) if (!NOT_CONTENT.has(k)) o[k] = v;
  return canonicalJson(o);
}

export function sameContent(a: object, b: object): boolean {
  return contentKey(a) === contentKey(b);
}

// ---------------------------------------------------------------- normalizers

/** Names compare trimmed, with inner whitespace collapsed, case-insensitively. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** "3.5 mm", "3,5mm" and "3.5MM" are the same needle. */
export function normalizeNeedleSize(size: string): string {
  return size.toLowerCase().replace(/\s+/g, '').replace(/,/g, '.');
}

const paletteFields = (p: PaletteColor[]) =>
  p.map((c) => ({ id: c.id, hex: c.hex.toUpperCase(), yarnId: c.yarnId ?? null, yarnColorId: c.yarnColorId ?? null }));

/** A yarn's colors as a sorted list of hex values (color ids and names left out). */
const yarnHexes = (y: Yarn) => [...new Set(y.colors.map((c) => c.hex.toUpperCase()))].sort();

// ---------------------------------------------------------------- fingerprints

function yarnFields(y: Yarn) {
  return { name: normalizeName(y.name), weight: y.weight.trim(), colors: yarnHexes(y) };
}

function gaugeFields(g: Gauge) {
  return {
    yarnId: g.yarnId,
    stitchType: g.stitchType,
    stitchTypeLabel: g.stitchTypeLabel?.trim() ?? null,
    needleSize: normalizeNeedleSize(g.needleSize),
    stitchesPer10cm: g.stitchesPer10cm,
    rowsPer10cm: g.rowsPer10cm,
  };
}

/**
 * Folders are not in the §5.6 table. Owner decision: two folders are the same
 * folder only when their names match exactly (case-sensitive, outer spaces ignored).
 */
function folderFields(f: Folder) {
  // A chart folder and a project folder with the same name are different folders.
  // Folders inside folders: the same name in another parent is another folder.
  return {
    name: folderNameKey(f.name),
    ...(f.scope === undefined ? {} : { scope: f.scope }),
    ...(f.parentId === undefined ? {} : { parentId: f.parentId }),
  };
}

function chartFields(c: Chart) {
  return {
    name: c.name,
    type: c.type,
    width: c.width,
    height: c.height,
    gauge: { stitchesPer10cm: c.gauge.stitchesPer10cm, rowsPer10cm: c.gauge.rowsPer10cm },
    palette: paletteFields(c.palette),
    backgroundColorId: c.backgroundColorId,
    startSide: c.startSide,
    guideInterval: c.guideInterval,
    cells: c.cells,
    objects: c.objects.map((o) => ({
      x: o.x, y: o.y, width: o.width, height: o.height, cells: o.cells, visible: o.visible,
    })),
    referenceImage: c.referenceImage && {
      assetId: c.referenceImage.assetId, x: c.referenceImage.x, y: c.referenceImage.y, scale: c.referenceImage.scale,
      rotation: c.referenceImage.rotation ?? 0, mirrored: c.referenceImage.mirrored ?? false,
    },
  };
}

function snapshotFields(s: ChartSnapshot) {
  return {
    type: s.type,
    width: s.width,
    height: s.height,
    palette: paletteFields(s.palette),
    backgroundColorId: s.backgroundColorId,
    gauge: { stitchesPer10cm: s.gauge.stitchesPer10cm, rowsPer10cm: s.gauge.rowsPer10cm },
    cells: s.cells,
  };
}

/** Fingerprint of a frozen chart snapshot (used inside the project fingerprint). */
export function snapshotFingerprint(s: ChartSnapshot | null): string | null {
  return s === null ? null : sha256Hex(canonicalJson(snapshotFields(s)));
}

function projectFields(p: KnitProject) {
  return {
    name: p.name,
    construction: p.construction,
    startSide: p.startSide,
    unitSize: p.unitSize,
    chart: snapshotFingerprint(p.chart),
    yarnIds: [...p.yarnIds].sort(),
    gaugeId: p.gaugeId,
    // Tag ids are left out: the same tags made on two devices get different ids.
    tags: p.tags
      .map((t) => ({ label: t.label, colorHex: t.colorHex?.toUpperCase() ?? null, fromRow: t.fromRow, toRow: t.toRow }))
      .sort((a, b) => a.fromRow - b.fromRow || a.toRow - b.toRow || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)),
    currentRow: p.currentRow,
    completedUnits: [...p.completedUnits].sort((a, b) => a - b),
    stitchInRow: p.stitchInRow,
    // Double-sided projects (owner 2026-12-11); absent for others, so their fingerprints stay the same.
    ...(p.sides ? {
      sides: { front: snapshotFingerprint(p.sides.front), back: snapshotFingerprint(p.sides.back), reverseBack: p.sides.reverseBack },
    } : {}),
  };
}

const FIELDS: { [K in EntityKind]: (e: EntityByKind[K]) => object } = {
  yarn: yarnFields,
  gauge: gaugeFields,
  folder: folderFields,
  chart: chartFields,
  project: projectFields,
};

/** Narrow SHA-256 fingerprint (plan §5.6 table). */
export function fingerprint<K extends EntityKind>(kind: K, entity: EntityByKind[K]): string {
  return sha256Hex(`${kind}:${canonicalJson(FIELDS[kind](entity))}`);
}

/**
 * Key for "possible duplicates" (plan §5.6 (c), A-07): yarns with the same name
 * and color; projects with the same name and identical chart snapshot.
 * Other kinds have no near-match rule.
 */
export function nearMatchKey<K extends EntityKind>(kind: K, entity: EntityByKind[K]): string | null {
  if (kind === 'yarn') {
    const y = entity as Yarn;
    return `${normalizeName(y.name)}|${yarnHexes(y).join(',')}`;
  }
  if (kind === 'project') {
    const p = entity as KnitProject;
    return `${p.name}|${snapshotFingerprint(p.chart) ?? 'counter'}`;
  }
  return null;
}
