// Row tracker logic (plan §6.9: KNT-01, 03, 08–10, 13; D-18, D-22, D-24, D-34; NS-09).
//
// Pure: every function returns a new project and never touches updatedAt or
// the clock — the state layer stamps changes. Rows are knitting rows
// (1 = bottom). The Finished state is currentRow = total rows + 1 (owner's
// Phase 4 decision): no extra field.

import { flatten } from '../compose/flatten';
import { DEFAULT_UNIT_SIZE, MAX_UNIT_SIZE, MIN_UNIT_SIZE, NO_STITCH } from '../model/constants';
import type {
  Chart, ChartSnapshot, Construction, GaugeSnapshot, IsoDate, KnitProject, StartSide, UUID,
} from '../model/types';
import { knittingOrderX, yForRow } from './coords';
import { chartSnapshotSides, combineSides } from './doubleSided';

// ---------------------------------------------------------------- creating

/** D-24: the knitted picture (base plus visible inserted charts), frozen. */
export function chartSnapshot(chart: Chart): ChartSnapshot {
  const snap: ChartSnapshot = {
    originChartId: chart.id,
    type: chart.type,
    width: chart.width,
    height: chart.height,
    palette: chart.palette.map((p) => ({ ...p })),
    backgroundColorId: chart.backgroundColorId,
    gauge: { ...chart.gauge },
    cells: flatten(chart).slice(),
  };
  return snap;
}

/** KNT-01: unit size default = the chart's guide interval, else 5. */
export function defaultUnitSize(chart: Pick<Chart, 'guideInterval'> | null): number {
  const n = chart?.guideInterval;
  return n !== undefined && Number.isInteger(n) && n >= MIN_UNIT_SIZE && n <= MAX_UNIT_SIZE ? n : DEFAULT_UNIT_SIZE;
}

export interface NewProjectParams {
  name: string;
  /** null = counter-only (D-23). */
  chart: Chart | null;
  construction: Construction;
  startSide: StartSide;
  yarnIds?: UUID[];
  /** The chosen colors of those yarns (schema 2). */
  yarnColorIds?: UUID[];
  gaugeId?: UUID | null;
  gauge?: GaugeSnapshot;
  unitSize?: number;
  /** Counter-only projects: optional total. */
  totalRows?: number;
  /**
   * Double-sided project (owner 2026-12-11): `chart` is the front, this the back
   * (as drawn). The project knits the combined chart; call checkSides first.
   */
  back?: { chart: Chart; reverse: boolean };
}

/**
 * KNT-01: a new project at row 1, showing the whole chart. The stitch counter
 * starts off for chart projects and on for row counters (owner 2026-12-06).
 */
export function createProject({ id, now }: { id: UUID; now: IsoDate }, p: NewProjectParams): KnitProject {
  const project: KnitProject = {
    id,
    createdAt: now,
    updatedAt: now,
    name: p.name,
    chart: p.chart ? chartSnapshot(p.chart) : null,
    yarnIds: [...(p.yarnIds ?? [])],
    gaugeId: p.gaugeId ?? null,
    construction: p.construction,
    startSide: p.startSide,
    unitSize: p.unitSize ?? defaultUnitSize(p.chart),
    currentRow: 1,
    completedUnits: [],
    stitchInRow: p.chart ? null : 0,
    viewMode: 'whole',
    tags: [],
  };
  if (p.chart && p.back) {
    const sides = chartSnapshotSides(chartSnapshot(p.chart), chartSnapshot(p.back.chart), p.back.reverse);
    project.sides = sides;
    project.chart = combineSides(sides.front, sides.back, p.startSide, sides.reverseBack);
  }
  if (p.yarnColorIds) project.yarnColorIds = [...p.yarnColorIds];
  const gauge = p.gauge ?? p.chart?.gauge;
  if (gauge) project.gauge = { ...gauge };
  if (!p.chart && p.totalRows !== undefined) project.totalRows = p.totalRows;
  return project;
}

/** KNT-02 "Duplicate": same settings and chart, its own id, progress kept. */
export function duplicateProject(p: KnitProject, stamp: { id: UUID; now: IsoDate }, name: string): KnitProject {
  const copy: KnitProject = structuredClone(p);
  copy.id = stamp.id;
  copy.createdAt = stamp.now;
  copy.updatedAt = stamp.now;
  copy.name = name;
  delete copy.lastOpenedAt;
  return copy;
}

/** KNT-02 "Restart progress": back to row 1, nothing done. */
export function restartProgress(p: KnitProject): KnitProject {
  return { ...p, currentRow: 1, completedUnits: [], stitchInRow: p.stitchInRow === null ? null : 0 };
}

// ---------------------------------------------------------------- rows

/** Rows in the project: the chart's height, or the counter's optional total. */
export function totalRows(p: KnitProject): number | null {
  return p.chart ? p.chart.height : p.totalRows ?? null;
}

/** KNT-09: past the last row. */
export function isFinished(p: KnitProject): boolean {
  const total = totalRows(p);
  return total !== null && p.currentRow > total;
}

/** KNT-02: share of rows finished, 0..1; null without a total. */
export function progress(p: KnitProject): number | null {
  const total = totalRows(p);
  return total === null ? null : Math.min(1, (p.currentRow - 1) / total);
}

/** The state an advance changes, kept for the undo toast (KNT-10). */
export interface RowState {
  currentRow: number;
  completedUnits: number[];
  stitchInRow: number | null;
}

export function rowState(p: KnitProject): RowState {
  return { currentRow: p.currentRow, completedUnits: [...p.completedUnits], stitchInRow: p.stitchInRow };
}

/** KNT-10: puts back the row and unit state from before an advance. */
export function restoreRowState(p: KnitProject, s: RowState): KnitProject {
  return { ...p, currentRow: s.currentRow, completedUnits: [...s.completedUnits], stitchInRow: s.stitchInRow };
}

/**
 * KNT-09: go to `row` (clamped to 1 … total + 1, the Finished state). A
 * different row clears the done units and resets the stitch counter (D-22);
 * the same row changes nothing.
 */
export function goToRow(p: KnitProject, row: number): KnitProject {
  const total = totalRows(p);
  const to = Math.max(1, total === null ? Math.floor(row) : Math.min(total + 1, Math.floor(row)));
  if (to === p.currentRow) return p;
  return { ...p, currentRow: to, completedUnits: [], stitchInRow: p.stitchInRow === null ? null : 0 };
}

export const nextRow = (p: KnitProject): KnitProject => goToRow(p, p.currentRow + 1);
export const previousRow = (p: KnitProject): KnitProject => goToRow(p, p.currentRow - 1);

// ---------------------------------------------------------------- units

export interface Unit {
  /** 0-based, in knitting order. */
  index: number;
  /** Storage x of each real stitch, in knitting order. */
  xs: number[];
  /** Palette id of each of those stitches. */
  colors: number[];
}

/**
 * Stitches in one unit: unitSize, or for a double-sided project unitSize stitch
 * pairs, i.e. twice as many stitches (owner 2026-12-11).
 */
export function unitStitches(p: KnitProject): number {
  return p.sides ? p.unitSize * 2 : p.unitSize;
}

/**
 * D-18, D-34, NS-09: the real stitches of the current row in knitting order
 * (from where this row starts), split into units of unitStitches; the last unit may
 * be shorter. Missing cells are skipped. Empty for counter-only projects and
 * in the Finished state.
 */
export function rowUnits(p: KnitProject): Unit[] {
  const s = p.chart;
  if (!s || isFinished(p)) return [];
  const y = yForRow(p.currentRow, s.height);
  const units: Unit[] = [];
  const size = unitStitches(p);
  let cur: Unit | null = null;
  for (const x of knittingOrderX(p.currentRow, s.width, p.construction, p.startSide)) {
    const v = s.cells[y * s.width + x]!;
    if (v === NO_STITCH) continue;
    if (!cur || cur.xs.length === size) {
      cur = { index: units.length, xs: [], colors: [] };
      units.push(cur);
    }
    cur.xs.push(x);
    cur.colors.push(v);
  }
  return units;
}

/** NS-09: real stitches in a row (default: the current row); 0 outside the chart. */
export function rowStitchCount(p: KnitProject, row = p.currentRow): number {
  const s = p.chart;
  if (!s || row < 1 || row > s.height) return 0;
  const y = yForRow(row, s.height);
  let n = 0;
  for (let i = y * s.width, end = i + s.width; i < end; i++) if (s.cells[i] !== NO_STITCH) n++;
  return n;
}

/** NS-09 "48 stitches (+2)": change from the row knitted before; null for row 1. */
export function rowStitchChange(p: KnitProject, row = p.currentRow): number | null {
  if (!p.chart || row <= 1 || row > p.chart.height) return null;
  return rowStitchCount(p, row) - rowStitchCount(p, row - 1);
}

function unitCount(p: KnitProject): number {
  return Math.ceil(rowStitchCount(p) / unitStitches(p));
}

const sorted = (xs: Iterable<number>) => [...xs].sort((a, b) => a - b);

/** KNT-08: tap a unit to mark it done or not done. Unknown indexes change nothing. */
export function toggleUnit(p: KnitProject, index: number): KnitProject {
  if (p.unitsOff || isFinished(p) || !Number.isInteger(index) || index < 0 || index >= unitCount(p)) return p;
  const done = new Set(p.completedUnits);
  if (done.has(index)) done.delete(index); else done.add(index);
  return { ...p, completedUnits: sorted(done) };
}

/** KNT-08 row menu "Mark all done". */
export function markAllDone(p: KnitProject): KnitProject {
  if (p.unitsOff || isFinished(p)) return p;
  return { ...p, completedUnits: Array.from({ length: unitCount(p) }, (_, i) => i) };
}

/** KNT-08 row menu "Reset row". */
export function resetRow(p: KnitProject): KnitProject {
  return p.completedUnits.length === 0 ? p : { ...p, completedUnits: [] };
}

/** Project settings: a new unit size (2–50); the ticks of the current row no longer fit, so they are cleared. */
export function setUnitSize(p: KnitProject, size: number): KnitProject {
  const n = Math.round(size);
  if (!Number.isFinite(n) || n < MIN_UNIT_SIZE || n > MAX_UNIT_SIZE || n === p.unitSize) return p;
  return { ...p, unitSize: n, completedUnits: [] };
}

/** Project settings: units on or off. Turning them off clears the ticks. */
export function setUnitsOff(p: KnitProject, off: boolean): KnitProject {
  if ((p.unitsOff === true) === off) return p;
  const q: KnitProject = { ...p, completedUnits: [] };
  if (off) q.unitsOff = true; else delete q.unitsOff;
  return q;
}

/** Project settings: flat or loop. Row directions change, so the ticks are cleared. */
export function setConstruction(p: KnitProject, construction: Construction): KnitProject {
  return p.construction === construction ? p : { ...p, construction, completedUnits: [] };
}

/** One color and how many stitches of it in a row, as in "white 2 → blue 3" (owner's picture). */
export interface ColorRun { color: number; count: number }

/** Consecutive equal colors, in the order given. */
export function colorRuns(colors: readonly number[]): ColorRun[] {
  const runs: ColorRun[] = [];
  for (const c of colors) {
    const last = runs[runs.length - 1];
    if (last && last.color === c) last.count++; else runs.push({ color: c, count: 1 });
  }
  return runs;
}

/**
 * Flat double knitting (owner 2026-12-11): on even rows the knitter faces the
 * back, where every pair shows the other color. Not for double-sided projects:
 * their chart already gives every real stitch.
 */
export function isReversedRow(p: KnitProject, row = p.currentRow): boolean {
  return !p.sides && p.chart?.type === 'double-knitting' && p.chart.palette.length === 2
    && p.construction === 'flat' && row % 2 === 0;
}

/**
 * The units as the strip shows them: on a reversed row (isReversedRow) each
 * color is the other double-knitting color; otherwise as in the chart.
 */
export function stripUnits(p: KnitProject): Unit[] {
  const units = rowUnits(p);
  if (!isReversedRow(p)) return units;
  const [a, b] = [p.chart!.palette[0]!.id, p.chart!.palette[1]!.id];
  return units.map((u) => ({ ...u, colors: u.colors.map((c) => (c === a ? b : c === b ? a : c)) }));
}

/** The whole current row as color runs in knitting order (units off), as the strip shows it. Missing cells are skipped. */
export function rowRuns(p: KnitProject): ColorRun[] {
  return colorRuns(stripUnits(p).flatMap((u) => u.colors));
}

/** KNT-09: every unit of the row is done (Next is emphasised; auto-advance may follow). */
export function allUnitsDone(p: KnitProject): boolean {
  if (p.unitsOff) return false;
  const n = unitCount(p);
  return n > 0 && p.completedUnits.length === n;
}

/** KNT-08: the unit to keep in view — the first one not done (null when all are). */
export function firstOpenUnit(p: KnitProject): number | null {
  const done = new Set(p.completedUnits);
  for (let i = 0, n = unitCount(p); i < n; i++) if (!done.has(i)) return i;
  return null;
}

// ---------------------------------------------------------------- stitch counter

/** KNT-13: the counter's maximum — the row's real stitches; none for counter-only projects. */
export function stitchCounterMax(p: KnitProject): number | null {
  return p.chart ? rowStitchCount(p) : null;
}

/** KNT-13: set the stitch counter (rounded, kept within 0 … max). */
export function setStitchCounter(p: KnitProject, value: number): KnitProject {
  const max = stitchCounterMax(p);
  let v = Math.max(0, Math.round(Number.isFinite(value) ? value : 0));
  if (max !== null) v = Math.min(max, v);
  return v === p.stitchInRow ? p : { ...p, stitchInRow: v };
}

export const stepStitchCounter = (p: KnitProject, delta: number): KnitProject =>
  setStitchCounter(p, (p.stitchInRow ?? 0) + delta);

// ---------------------------------------------------------------- update chart

/** KNT-03: the new snapshot has another size, so the owner must confirm first. */
export function snapshotSizeChanged(p: KnitProject, next: ChartSnapshot): boolean {
  return !p.chart || p.chart.width !== next.width || p.chart.height !== next.height;
}

/**
 * KNT-03 "Update chart": take the new snapshot; keep the row where possible
 * (clamped to the new last row; a finished project stays finished unless the
 * new chart is taller), clear the done units, and keep the stitch counter
 * within the new row.
 */
export function replaceSnapshot(p: KnitProject, next: ChartSnapshot): KnitProject {
  const row = Math.min(p.currentRow, isFinished(p) ? next.height + 1 : next.height);
  const q: KnitProject = { ...p, chart: next, currentRow: row, completedUnits: [] };
  delete q.totalRows;
  if (q.stitchInRow !== null) q.stitchInRow = Math.min(q.stitchInRow, rowStitchCount(q));
  return q;
}

/**
 * KNT-03 for a double-sided project (owner 2026-12-11): new front and back
 * charts, the same reverse choice; the combined chart replaces the old one like
 * replaceSnapshot. Call checkSides first.
 */
export function replaceSides(p: KnitProject, front: ChartSnapshot, back: ChartSnapshot): KnitProject {
  const sides = chartSnapshotSides(front, back, p.sides?.reverseBack ?? false);
  return { ...replaceSnapshot(p, combineSides(sides.front, sides.back, p.startSide, sides.reverseBack)), sides };
}

/**
 * KNT-16: a counter-only project's optional total (null = none). A total below the
 * current row moves the project to the Finished state (row = total + 1).
 * Chart projects take their total from the chart and are left unchanged.
 */
export function setTotalRows(p: KnitProject, total: number | null): KnitProject {
  if (p.chart) return p;
  if (total === null) {
    if (p.totalRows === undefined) return p;
    const q = { ...p };
    delete q.totalRows;
    return q;
  }
  if (!Number.isInteger(total) || total < 1 || total === p.totalRows) return p;
  const q: KnitProject = { ...p, totalRows: total };
  if (q.currentRow > total + 1) q.currentRow = total + 1;
  return q;
}

/**
 * "Finish project" in project settings (owner 2026-12-06): the Finished state
 * (currentRow = total + 1, units and counter cleared). A row counter without a
 * total gets total = current row (the row shown counts as knitted).
 */
export function finishProject(p: KnitProject): KnitProject {
  if (isFinished(p)) return p;
  const q = totalRows(p) === null ? setTotalRows(p, Math.max(1, p.currentRow)) : p;
  const total = totalRows(q)!;
  return { ...q, currentRow: total + 1, completedUnits: [], stitchInRow: q.stitchInRow === null ? null : 0 };
}
