// Validation of entities (plan §5.2, §5.4, §8, D-32, D-35).
// Used on import ("any entity that could not be read", §5.6) and in tests.
// Validators accept `unknown` and return a list of issues; an empty list means
// the value is a well-formed entity of that type. Issue codes are stable
// identifiers; the UI translates them, core never builds sentences.

import {
  DK_PALETTE_SIZE, MAX_CHART_HEIGHT, MAX_CHART_WIDTH, MAX_OBJECTS, MAX_PALETTE_ID,
  MAX_PALETTE_SIZE, MAX_UNIT_SIZE, MIN_CHART_SIZE, MIN_PALETTE_ID, MIN_PALETTE_SIZE,
  MIN_UNIT_SIZE, NO_STITCH, SCHEMA_VERSION, TRANSPARENT,
} from './constants';
import { isHexColor } from './color';
import { isAssetId, isIsoDate, isUuid } from './ids';
import {
  CHART_TYPES, CONSTRUCTIONS, FOLDER_SCOPES, LANGUAGES, LENGTH_UNITS, SKEIN_LENGTH_UNITS, START_SIDES, STITCH_TYPES, THEMES, VIEW_MODES,
  type AppSettings, type Chart, type ChartType, type Folder, type Gauge, type KnitProject, type Yarn,
} from './types';

export type IssueCode =
  | 'notObject' | 'required' | 'type' | 'uuid' | 'date' | 'hex' | 'enum' | 'range' | 'integer'
  | 'emptyName' | 'cellsLength' | 'cellValue' | 'paletteSize' | 'paletteDkSize' | 'paletteDuplicateId'
  | 'paletteDuplicateHex' | 'backgroundNotInPalette' | 'tooManyObjects' | 'duplicateId'
  | 'tagRange' | 'schemaVersion' | 'hashMismatch' | 'invalidJson' | 'base64' | 'incomplete';

export interface ValidationIssue {
  /** Dotted path to the offending field, e.g. "palette.1.hex" or "cells.42". */
  path: string;
  code: IssueCode;
}

type Obj = Record<string, unknown>;

class Checker {
  readonly issues: ValidationIssue[] = [];

  add(path: string, code: IssueCode) {
    this.issues.push({ path, code });
  }

  object(v: unknown, path: string): v is Obj {
    if (typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Uint8Array)) return true;
    this.add(path, v === undefined ? 'required' : 'notObject');
    return false;
  }

  string(o: Obj, key: string, path: string, opts: { optional?: boolean; nonEmpty?: boolean } = {}) {
    const v = o[key];
    if (v === undefined && opts.optional) return;
    if (typeof v !== 'string') return this.add(join(path, key), v === undefined ? 'required' : 'type');
    if (opts.nonEmpty && v.trim() === '') this.add(join(path, key), 'emptyName');
  }

  boolean(o: Obj, key: string, path: string) {
    if (typeof o[key] !== 'boolean') this.add(join(path, key), o[key] === undefined ? 'required' : 'type');
  }

  uuid(o: Obj, key: string, path: string, opts: { optional?: boolean; nullable?: boolean } = {}) {
    const v = o[key];
    if (v === undefined && opts.optional) return;
    if (v === null && opts.nullable) return;
    if (!isUuid(v)) this.add(join(path, key), v === undefined ? 'required' : 'uuid');
  }

  date(o: Obj, key: string, path: string, opts: { optional?: boolean } = {}) {
    const v = o[key];
    if (v === undefined && opts.optional) return;
    if (!isIsoDate(v)) this.add(join(path, key), v === undefined ? 'required' : 'date');
  }

  hex(o: Obj, key: string, path: string, opts: { optional?: boolean } = {}) {
    const v = o[key];
    if (v === undefined && opts.optional) return;
    if (!isHexColor(v)) this.add(join(path, key), v === undefined ? 'required' : 'hex');
  }

  enumValue(o: Obj, key: string, path: string, allowed: readonly string[]) {
    const v = o[key];
    if (typeof v !== 'string' || !allowed.includes(v)) this.add(join(path, key), v === undefined ? 'required' : 'enum');
  }

  /** Finite number in [min, max]; `integer` additionally requires a whole number. */
  number(o: Obj, key: string, path: string, opts: { min?: number; max?: number; integer?: boolean; optional?: boolean; exclusiveMin?: boolean } = {}): boolean {
    const v = o[key];
    if (v === undefined && opts.optional) return true;
    const p = join(path, key);
    if (typeof v !== 'number' || !Number.isFinite(v)) { this.add(p, v === undefined ? 'required' : 'type'); return false; }
    if (opts.integer && !Number.isInteger(v)) { this.add(p, 'integer'); return false; }
    if (opts.min !== undefined && (opts.exclusiveMin ? v <= opts.min : v < opts.min)) { this.add(p, 'range'); return false; }
    if (opts.max !== undefined && v > opts.max) { this.add(p, 'range'); return false; }
    return true;
  }

  base(o: Obj, path: string) {
    this.uuid(o, 'id', path);
    this.date(o, 'createdAt', path);
    this.date(o, 'updatedAt', path);
  }
}

function join(path: string, key: string | number): string {
  return path ? `${path}.${key}` : String(key);
}

// ---------------------------------------------------------------- shared parts

function checkGaugeNumbers(c: Checker, g: Obj, path: string) {
  c.number(g, 'stitchesPer10cm', path, { min: 0, exclusiveMin: true });
  c.number(g, 'rowsPer10cm', path, { min: 0, exclusiveMin: true });
}

function checkGaugeSnapshot(c: Checker, v: unknown, path: string) {
  if (!c.object(v, path)) return;
  checkGaugeNumbers(c, v, path);
  c.uuid(v, 'sourceGaugeId', path, { optional: true });
  c.string(v, 'label', path, { optional: true });
}

/**
 * Checks a palette and returns the set of valid ids (as a 256-entry lookup) so
 * cell arrays can be checked against it, or null when the palette is unusable.
 */
function checkPalette(c: Checker, o: Obj, path: string, type: ChartType | undefined): Uint8Array | null {
  const p = join(path, 'palette');
  const palette = o.palette;
  if (!Array.isArray(palette)) { c.add(p, palette === undefined ? 'required' : 'type'); return null; }
  if (palette.length < MIN_PALETTE_SIZE || palette.length > MAX_PALETTE_SIZE) c.add(p, 'paletteSize');
  if (type === 'double-knitting' && palette.length !== DK_PALETTE_SIZE) c.add(p, 'paletteDkSize');
  const known = new Uint8Array(256);
  const hexes = new Set<string>();
  palette.forEach((color: unknown, i) => {
    const cp = join(p, i);
    if (!c.object(color, cp)) return;
    if (c.number(color, 'id', cp, { min: MIN_PALETTE_ID, max: MAX_PALETTE_ID, integer: true })) {
      const id = color.id as number;
      if (known[id]) c.add(join(cp, 'id'), 'paletteDuplicateId');
      known[id] = 1;
    }
    c.hex(color, 'hex', cp);
    if (isHexColor(color.hex)) {
      const h = color.hex.toUpperCase();
      if (hexes.has(h)) c.add(join(cp, 'hex'), 'paletteDuplicateHex');
      hexes.add(h);
    }
    c.uuid(color, 'yarnId', cp, { optional: true });
    c.uuid(color, 'yarnColorId', cp, { optional: true });
    c.string(color, 'name', cp, { optional: true });
  });
  if (c.number(o, 'backgroundColorId', path, { min: MIN_PALETTE_ID, max: MAX_PALETTE_ID, integer: true })) {
    if (!known[o.backgroundColorId as number]) c.add(join(path, 'backgroundColorId'), 'backgroundNotInPalette');
  }
  return known;
}

/**
 * Checks a cell array's length and values. `allowed` marks valid values;
 * only the first bad cell is reported to keep reports short.
 */
function checkCells(c: Checker, cells: unknown, path: string, length: number | null, allowed: Uint8Array | null) {
  if (!(cells instanceof Uint8Array)) { c.add(path, cells === undefined ? 'required' : 'type'); return; }
  if (length !== null && cells.length !== length) { c.add(path, 'cellsLength'); return; }
  if (!allowed) return;
  for (let i = 0; i < cells.length; i++) {
    if (!allowed[cells[i]!]) { c.add(join(path, i), 'cellValue'); return; }
  }
}

function chartSize(c: Checker, o: Obj, path: string): number | null {
  const okW = c.number(o, 'width', path, { min: MIN_CHART_SIZE, max: MAX_CHART_WIDTH, integer: true });
  const okH = c.number(o, 'height', path, { min: MIN_CHART_SIZE, max: MAX_CHART_HEIGHT, integer: true });
  return okW && okH ? (o.width as number) * (o.height as number) : null;
}

function validType(o: Obj): ChartType | undefined {
  return (CHART_TYPES as readonly unknown[]).includes(o.type) ? (o.type as ChartType) : undefined;
}

// ---------------------------------------------------------------- entities

export function validateYarn(v: unknown): ValidationIssue[] {
  const c = new Checker();
  if (!c.object(v, '')) return c.issues;
  c.base(v, '');
  c.string(v, 'name', '', { nonEmpty: true });
  c.string(v, 'weight', '');
  if (!Array.isArray(v.colors) || v.colors.length === 0) c.add('colors', v.colors === undefined ? 'required' : 'type');
  else {
    const ids = new Set<unknown>();
    v.colors.forEach((color: unknown, i) => {
      const p = join('colors', i);
      if (!c.object(color, p)) return;
      c.uuid(color, 'id', p);
      if (ids.has(color.id)) c.add(join(p, 'id'), 'duplicateId');
      ids.add(color.id);
      c.hex(color, 'hex', p);
      c.string(color, 'name', p, { optional: true });
    });
  }
  c.string(v, 'notes', '', { optional: true });
  // Skein length and weight: all three or none.
  const skein = [v.skeinLength, v.skeinLengthUnit, v.skeinGrams].filter((x) => x !== undefined).length;
  if (skein > 0 && skein < 3) c.add('skeinLength', 'incomplete');
  if (skein === 3) {
    c.number(v, 'skeinLength', '', { min: 0, exclusiveMin: true });
    c.enumValue(v, 'skeinLengthUnit', '', SKEIN_LENGTH_UNITS);
    c.number(v, 'skeinGrams', '', { min: 0, exclusiveMin: true });
  }
  return c.issues;
}

export function validateGauge(v: unknown): ValidationIssue[] {
  const c = new Checker();
  if (!c.object(v, '')) return c.issues;
  c.base(v, '');
  c.uuid(v, 'yarnId', '', { nullable: true });
  c.enumValue(v, 'stitchType', '', STITCH_TYPES);
  c.string(v, 'stitchTypeLabel', '', { optional: true });
  c.string(v, 'needleSize', '');
  checkGaugeNumbers(c, v, '');
  return c.issues;
}

export function validateFolder(v: unknown): ValidationIssue[] {
  const c = new Checker();
  if (!c.object(v, '')) return c.issues;
  c.base(v, '');
  c.string(v, 'name', '', { nonEmpty: true });
  if (v.scope !== undefined) c.enumValue(v, 'scope', '', FOLDER_SCOPES);
  c.uuid(v, 'parentId', '', { optional: true });
  return c.issues;
}

export function validateChart(v: unknown): ValidationIssue[] {
  const c = new Checker();
  if (!c.object(v, '')) return c.issues;
  c.base(v, '');
  c.number(v, 'schemaVersion', '', { min: 1, max: SCHEMA_VERSION, integer: true });
  c.string(v, 'name', '');
  c.uuid(v, 'folderId', '', { nullable: true });
  c.enumValue(v, 'type', '', CHART_TYPES);
  const type = validType(v);
  const length = chartSize(c, v, '');
  checkGaugeSnapshot(c, v.gauge, 'gauge');
  const palette = checkPalette(c, v, '', type);
  c.enumValue(v, 'startSide', '', START_SIDES);
  c.number(v, 'guideInterval', '', { min: MIN_UNIT_SIZE, max: MAX_UNIT_SIZE, integer: true });
  c.uuid(v, 'derivedFromId', '', { optional: true });

  // Own cells: palette ids; NO_STITCH only in Simple charts (D-32). Never TRANSPARENT.
  let baseAllowed: Uint8Array | null = null;
  if (palette) {
    baseAllowed = palette.slice();
    if (type === 'simple') baseAllowed[NO_STITCH] = 1;
  }
  checkCells(c, v.cells, 'cells', length, baseAllowed);

  if (v.referenceImage !== null) {
    const r = v.referenceImage;
    if (c.object(r, 'referenceImage')) {
      if (!isAssetId(r.assetId)) c.add('referenceImage.assetId', r.assetId === undefined ? 'required' : 'type');
      c.number(r, 'pixelWidth', 'referenceImage', { min: 1, integer: true });
      c.number(r, 'pixelHeight', 'referenceImage', { min: 1, integer: true });
      if (r.rotation !== undefined && ![0, 90, 180, 270].includes(r.rotation as number)) c.add('referenceImage.rotation', 'enum');
      if (r.mirrored !== undefined && typeof r.mirrored !== 'boolean') c.add('referenceImage.mirrored', 'type');
      c.number(r, 'x', 'referenceImage');
      c.number(r, 'y', 'referenceImage');
      c.number(r, 'scale', 'referenceImage', { min: 0, exclusiveMin: true });
      c.number(r, 'opacity', 'referenceImage', { min: 0, max: 1 });
      c.boolean(r, 'visible', 'referenceImage');
    }
  }

  // Objects: host palette ids or TRANSPARENT; never NO_STITCH (D-35).
  if (!Array.isArray(v.objects)) {
    c.add('objects', v.objects === undefined ? 'required' : 'type');
  } else {
    if (v.objects.length > MAX_OBJECTS) c.add('objects', 'tooManyObjects');
    let objAllowed: Uint8Array | null = null;
    if (palette) { objAllowed = palette.slice(); objAllowed[TRANSPARENT] = 1; }
    const ids = new Set<unknown>();
    v.objects.forEach((obj: unknown, i) => {
      const p = join('objects', i);
      if (!c.object(obj, p)) return;
      c.uuid(obj, 'id', p);
      if (ids.has(obj.id)) c.add(join(p, 'id'), 'duplicateId');
      ids.add(obj.id);
      c.string(obj, 'name', p);
      c.number(obj, 'x', p, { integer: true });
      c.number(obj, 'y', p, { integer: true });
      const len = chartSize(c, obj, p);
      checkCells(c, obj.cells, join(p, 'cells'), len, objAllowed);
      c.boolean(obj, 'visible', p);
      c.boolean(obj, 'locked', p);
      c.uuid(obj, 'sourceChartId', p, { optional: true });
    });
  }
  return c.issues;
}

/** A frozen chart snapshot in a project (D-24). */
function checkSnapshot(c: Checker, s: unknown, path: string) {
  if (!c.object(s, path)) return;
  c.uuid(s, 'originChartId', path, { optional: true });
  c.enumValue(s, 'type', path, CHART_TYPES);
  const type = validType(s);
  const length = chartSize(c, s, path);
  checkGaugeSnapshot(c, s.gauge, join(path, 'gauge'));
  const palette = checkPalette(c, s, path, type);
  // A snapshot is flattened: palette ids, plus NO_STITCH in Simple charts.
  let allowed: Uint8Array | null = null;
  if (palette) { allowed = palette.slice(); if (type === 'simple') allowed[NO_STITCH] = 1; }
  checkCells(c, s.cells, join(path, 'cells'), length, allowed);
}

export function validateKnitProject(v: unknown): ValidationIssue[] {
  const c = new Checker();
  if (!c.object(v, '')) return c.issues;
  c.base(v, '');
  c.string(v, 'name', '');
  if (v.chart !== null) checkSnapshot(c, v.chart, 'chart');
  // Double-sided project (owner 2026-12-11): optional front and back charts.
  if (v.sides !== undefined && c.object(v.sides, 'sides')) {
    checkSnapshot(c, v.sides.front, 'sides.front');
    checkSnapshot(c, v.sides.back, 'sides.back');
    c.boolean(v.sides, 'reverseBack', 'sides');
    if (v.chart === null) c.add('sides', 'type');
  }
  if (!Array.isArray(v.yarnIds)) c.add('yarnIds', v.yarnIds === undefined ? 'required' : 'type');
  else v.yarnIds.forEach((id, i) => { if (!isUuid(id)) c.add(join('yarnIds', i), 'uuid'); });
  if (v.yarnColorIds !== undefined) {
    if (!Array.isArray(v.yarnColorIds)) c.add('yarnColorIds', 'type');
    else v.yarnColorIds.forEach((id, i) => { if (!isUuid(id)) c.add(join('yarnColorIds', i), 'uuid'); });
  }
  c.uuid(v, 'gaugeId', '', { nullable: true });
  if (v.gauge !== undefined) checkGaugeSnapshot(c, v.gauge, 'gauge');
  c.enumValue(v, 'construction', '', CONSTRUCTIONS);
  c.enumValue(v, 'startSide', '', START_SIDES);
  c.number(v, 'unitSize', '', { min: MIN_UNIT_SIZE, max: MAX_UNIT_SIZE, integer: true });
  c.number(v, 'totalRows', '', { min: 1, integer: true, optional: true });
  c.number(v, 'currentRow', '', { min: 1, integer: true });
  if (!Array.isArray(v.completedUnits)) c.add('completedUnits', v.completedUnits === undefined ? 'required' : 'type');
  else {
    const seen = new Set<number>();
    v.completedUnits.forEach((u, i) => {
      if (typeof u !== 'number' || !Number.isInteger(u) || u < 0) c.add(join('completedUnits', i), 'range');
      else if (seen.has(u)) c.add(join('completedUnits', i), 'duplicateId');
      else seen.add(u);
    });
  }
  if (v.stitchInRow !== null) c.number(v, 'stitchInRow', '', { min: 0, integer: true });
  c.enumValue(v, 'viewMode', '', VIEW_MODES);
  if (v.squareCells !== undefined) c.boolean(v, 'squareCells', '');
  if (v.unitsOff !== undefined) c.boolean(v, 'unitsOff', '');
  if (!Array.isArray(v.tags)) c.add('tags', v.tags === undefined ? 'required' : 'type');
  else v.tags.forEach((tag: unknown, i) => {
    const p = join('tags', i);
    if (!c.object(tag, p)) return;
    c.uuid(tag, 'id', p);
    c.string(tag, 'label', p);
    c.hex(tag, 'colorHex', p, { optional: true });
    const okFrom = c.number(tag, 'fromRow', p, { min: 1, integer: true });
    const okTo = c.number(tag, 'toRow', p, { min: 1, integer: true });
    if (okFrom && okTo && (tag.fromRow as number) > (tag.toRow as number)) c.add(p, 'tagRange');
    if (tag.open !== undefined) c.boolean(tag, 'open', p);
  });
  c.uuid(v, 'folderId', '', { optional: true });
  if (v.rowNotes !== undefined) {
    if (!Array.isArray(v.rowNotes)) c.add('rowNotes', 'type');
    else v.rowNotes.forEach((note: unknown, i) => {
      const p = join('rowNotes', i);
      if (!c.object(note, p)) return;
      c.uuid(note, 'id', p);
      c.number(note, 'row', p, { min: 1, integer: true });
      c.string(note, 'text', p, { nonEmpty: true });
    });
  }
  c.string(v, 'notes', '', { optional: true });
  c.date(v, 'lastOpenedAt', '', { optional: true });
  return c.issues;
}

export function validateSettings(v: unknown): ValidationIssue[] {
  const c = new Checker();
  if (!c.object(v, '')) return c.issues;
  c.number(v, 'schemaVersion', '', { min: 1, max: SCHEMA_VERSION, integer: true });
  c.enumValue(v, 'language', '', LANGUAGES);
  c.enumValue(v, 'theme', '', THEMES);
  c.enumValue(v, 'lengthUnit', '', LENGTH_UNITS);
  c.number(v, 'guideThickness', '', { min: 1, max: 8 });
  c.boolean(v, 'keepAwake', '');
  c.number(v, 'backupReminderDays', '', { min: 0, max: 365, integer: true });
  c.date(v, 'lastBackupAt', '', { optional: true });
  c.date(v, 'lastChangeAt', '', { optional: true });
  c.date(v, 'firstRunAt', '', { optional: true });
  c.date(v, 'backupReminderDismissedAt', '', { optional: true });
  c.boolean(v, 'screenLockEnabled', '');
  c.boolean(v, 'autoAdvance', '');
  return c.issues;
}

// Type guards built on the validators.
export const isYarn = (v: unknown): v is Yarn => validateYarn(v).length === 0;
export const isGauge = (v: unknown): v is Gauge => validateGauge(v).length === 0;
export const isFolder = (v: unknown): v is Folder => validateFolder(v).length === 0;
export const isChart = (v: unknown): v is Chart => validateChart(v).length === 0;
export const isKnitProject = (v: unknown): v is KnitProject => validateKnitProject(v).length === 0;
export const isSettings = (v: unknown): v is AppSettings => validateSettings(v).length === 0;
