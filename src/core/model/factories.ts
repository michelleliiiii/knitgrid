// Creating new entities with the plan's defaults. IDs and timestamps are passed
// in (core never reads the clock or generates randomness), so results are
// deterministic in tests.

import {
  DEFAULT_BACKUP_REMINDER_DAYS, DEFAULT_GUIDE_THICKNESS, DEFAULT_UNIT_SIZE, SCHEMA_VERSION,
} from './constants';
import type {
  AppLanguage, AppSettings, Chart, ChartType, Folder, FolderScope, Gauge, GaugeSnapshot, IsoDate, KnitProject,
  PaletteColor, StartSide, StitchType, UUID, Yarn, YarnColor,
} from './types';
import { validateChart, type ValidationIssue } from './validate';

export interface Stamp {
  id: UUID;
  now: IsoDate;
}

export class InvalidEntityError extends Error {
  constructor(readonly kind: string, readonly issues: ValidationIssue[]) {
    super(`Invalid ${kind}: ${issues.map((i) => `${i.path || '(root)'} ${i.code}`).join(', ')}`);
    this.name = 'InvalidEntityError';
  }
}

export interface NewChartParams {
  name: string;
  type: ChartType;
  width: number;
  height: number;
  gauge: GaugeSnapshot;
  palette: PaletteColor[];
  backgroundColorId: number;
  folderId?: UUID | null;
  startSide?: StartSide;
  guideInterval?: number;
}

/** A new chart with every cell set to the background color (CR-03). Throws if invalid. */
export function createChart({ id, now }: Stamp, p: NewChartParams): Chart {
  const cells = new Uint8Array(p.width * p.height);
  cells.fill(p.backgroundColorId);
  const chart: Chart = {
    id,
    createdAt: now,
    updatedAt: now,
    schemaVersion: SCHEMA_VERSION,
    name: p.name,
    folderId: p.folderId ?? null,
    type: p.type,
    width: p.width,
    height: p.height,
    gauge: { ...p.gauge },
    palette: p.palette.map((c) => ({ ...c })),
    backgroundColorId: p.backgroundColorId,
    cells,
    startSide: p.startSide ?? 'right',
    guideInterval: p.guideInterval ?? DEFAULT_UNIT_SIZE,
    referenceImage: null,
    objects: [],
  };
  const issues = validateChart(chart);
  if (issues.length) throw new InvalidEntityError('chart', issues);
  return chart;
}

export function createYarn(
  { id, now }: Stamp,
  p: { name: string; weight: string; colors: YarnColor[]; notes?: string },
): Yarn {
  return { id, createdAt: now, updatedAt: now, ...p, colors: p.colors.map((c) => ({ ...c })) };
}

export function createGauge(
  { id, now }: Stamp,
  p: {
    yarnId?: UUID | null; stitchType: StitchType; stitchTypeLabel?: string; needleSize: string;
    stitchesPer10cm: number; rowsPer10cm: number;
  },
): Gauge {
  const { yarnId = null, ...rest } = p;
  return { id, createdAt: now, updatedAt: now, yarnId, ...rest };
}

export function createFolder({ id, now }: Stamp, name: string, scope?: FolderScope): Folder {
  const f: Folder = { id, createdAt: now, updatedAt: now, name };
  if (scope !== undefined) f.scope = scope;
  return f;
}

/** A counter-only project (D-23). Chart projects are created in Phase 4 (KNT-01). */
export function createCounterProject(
  { id, now }: Stamp,
  p: { name: string; construction?: 'flat' | 'loop'; startSide?: StartSide; unitSize?: number; totalRows?: number },
): KnitProject {
  const project: KnitProject = {
    id,
    createdAt: now,
    updatedAt: now,
    name: p.name,
    chart: null,
    yarnIds: [],
    gaugeId: null,
    construction: p.construction ?? 'flat',
    startSide: p.startSide ?? 'right',
    unitSize: p.unitSize ?? DEFAULT_UNIT_SIZE,
    currentRow: 1,
    completedUnits: [],
    stitchInRow: null,
    viewMode: 'working',
    tags: [],
  };
  if (p.totalRows !== undefined) project.totalRows = p.totalRows;
  return project;
}

export function defaultSettings(language: AppLanguage): AppSettings {
  return {
    schemaVersion: SCHEMA_VERSION,
    language,
    theme: 'system',
    lengthUnit: 'cm',
    guideThickness: DEFAULT_GUIDE_THICKNESS,
    keepAwake: true,
    backupReminderDays: DEFAULT_BACKUP_REMINDER_DAYS,
    screenLockEnabled: false,
    autoAdvance: false,
  };
}
