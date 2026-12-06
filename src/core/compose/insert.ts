// Inserting a chart into another chart as an object (plan §6.6, CMP-01 to CMP-03, NS-07).
// - The object is a copy: later edits to the source chart do not change it.
// - Source cells with the source's background become TRANSPARENT (see-through).
// - Other source colors map to host palette ids: by yarn link first, then by hex.
//   Unmatched colors are added to a Simple host (limit 64); a Double-knitting
//   host needs a mapping chosen by the user (D-28).
// - Charts with missing stitches cannot be inserted (D-35, NS-07).
// Core never makes ids: callers pass the new object's id.

import { cellAspect } from '../gauge/aspect';
import { sameHex } from '../model/color';
import { MAX_OBJECTS, MAX_PALETTE_SIZE, NO_STITCH, TRANSPARENT } from '../model/constants';
import type { Chart, PaletteColor, PlacedChart, UUID } from '../model/types';
import type { ChartContent } from '../chart/edits';
import { nextColorId } from '../chart/palette';
import { fail, ok, type OpError, type OpResult } from '../chart/result';

/** The parts of a source chart that inserting reads. */
export type SourceChart = Pick<Chart, 'id' | 'name' | 'type' | 'width' | 'height' | 'gauge' | 'palette' | 'backgroundColorId' | 'cells'>;

/** CMP-03: warn when the cell shapes differ by more than this (5 %). */
export const GAUGE_WARNING_LIMIT = 0.05;

/** Why a chart cannot be inserted here, or null when it can (D-35: shown disabled in the picker). */
export function insertBlocker(host: Pick<ChartContent, 'objects'>, source: Pick<SourceChart, 'cells'>): OpError | null {
  if (source.cells.includes(NO_STITCH)) return 'hasMissingStitches';
  if (host.objects.length >= MAX_OBJECTS) return 'tooManyObjects';
  return null;
}

/** Relative difference of the two cell shapes (0.1 = 10 %), measured against the host. */
export function gaugeDifference(source: Pick<SourceChart, 'gauge'>, host: Pick<ChartContent, 'gauge'>): number {
  const h = cellAspect(host.gauge);
  return Math.abs(cellAspect(source.gauge) - h) / h;
}

/** CMP-03: true when the motif will look different when knitted. */
export function needsGaugeWarning(source: Pick<SourceChart, 'gauge'>, host: Pick<ChartContent, 'gauge'>): boolean {
  return gaugeDifference(source, host) > GAUGE_WARNING_LIMIT + 1e-9;
}

/** Source colors (other than its background) that the cells actually use, in palette order. */
export function sourceColorsUsed(source: SourceChart): PaletteColor[] {
  const used = new Set<number>(source.cells);
  return source.palette.filter((p) => p.id !== source.backgroundColorId && used.has(p.id));
}

export interface ColorMatch {
  /** Source palette id → host palette id. */
  matched: Map<number, number>;
  /** Source colors with no host color of the same yarn or hex. */
  unmatched: PaletteColor[];
}

/** CMP-02: matches each used source color to a host color by yarn link, then by hex. */
export function matchColors(source: SourceChart, host: Pick<ChartContent, 'palette'>): ColorMatch {
  const matched = new Map<number, number>();
  const unmatched: PaletteColor[] = [];
  for (const c of sourceColorsUsed(source)) {
    const byYarn = c.yarnId
      ? host.palette.find((p) => p.yarnId === c.yarnId && (p.yarnColorId ?? null) === (c.yarnColorId ?? null))
      : undefined;
    const hit = byYarn ?? host.palette.find((p) => sameHex(p.hex, c.hex));
    if (hit) matched.set(c.id, hit.id); else unmatched.push(c);
  }
  return { matched, unmatched };
}

/**
 * Simple host: adds the unmatched source colors to the palette (CMP-02, after
 * the user confirms). Returns the new content and the full source → host map.
 */
export function addSourceColors(
  host: ChartContent, match: ColorMatch,
): { ok: true; content: ChartContent; mapping: Map<number, number> } | { ok: false; error: OpError } {
  if (host.type === 'double-knitting') {
    return match.unmatched.length === 0 ? { ok: true, content: host, mapping: new Map(match.matched) } : { ok: false, error: 'doubleKnittingFixedPalette' };
  }
  if (host.palette.length + match.unmatched.length > MAX_PALETTE_SIZE) return { ok: false, error: 'paletteFull' };
  const palette = [...host.palette];
  const mapping = new Map(match.matched);
  for (const c of match.unmatched) {
    const id = nextColorId(palette);
    if (id === null) return { ok: false, error: 'paletteFull' };
    palette.push({
      id, hex: c.hex, ...(c.yarnId ? { yarnId: c.yarnId } : {}), ...(c.yarnColorId ? { yarnColorId: c.yarnColorId } : {}), ...(c.name ? { name: c.name } : {}),
    });
    mapping.set(c.id, id);
  }
  return { ok: true, content: { ...host, palette }, mapping };
}

/**
 * A name not used by any object yet (owner: copies get " (1)", " (2)"…).
 * The first copy keeps the plain name.
 */
export function uniqueObjectName(name: string, objects: readonly Pick<PlacedChart, 'name'>[]): string {
  const taken = new Set(objects.map((o) => o.name));
  if (!taken.has(name)) return name;
  for (let n = 1; ; n++) {
    const candidate = `${name} (${n})`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** The source cells in host palette ids; the source background becomes TRANSPARENT. */
export function mapSourceCells(source: SourceChart, mapping: ReadonlyMap<number, number>): Uint8Array | null {
  const lut = new Int16Array(256).fill(-1);
  lut[source.backgroundColorId] = TRANSPARENT;
  for (const [from, to] of mapping) if (from !== source.backgroundColorId) lut[from] = to;
  const out = new Uint8Array(source.cells.length);
  for (let i = 0; i < out.length; i++) {
    const v = lut[source.cells[i]!]!;
    if (v < 0) return null;
    out[i] = v;
  }
  return out;
}

export interface InsertOptions {
  id: UUID;
  /** Where the object's centre goes, in host cells (CMP-01: the centre of the view). */
  centre: { x: number; y: number };
  /** Source palette id → host palette id for every used non-background color. */
  mapping: ReadonlyMap<number, number>;
}

/**
 * CMP-01: adds a copy of `source` on top of the host's objects. The mapping
 * must cover every used source color and point at host palette colors.
 */
export function insertChart(host: ChartContent, source: SourceChart, o: InsertOptions): OpResult {
  const blocker = insertBlocker(host, source);
  if (blocker) return fail(blocker);
  const hostIds = new Set(host.palette.map((p) => p.id));
  for (const to of o.mapping.values()) if (!hostIds.has(to)) return fail('invalidMapping');
  const cells = mapSourceCells(source, o.mapping);
  if (!cells) return fail('invalidMapping');
  const raw = { x: Math.round(o.centre.x - source.width / 2), y: Math.round(o.centre.y - source.height / 2) };
  const pos = clampPosition(raw.x, raw.y, source, host);
  const object: PlacedChart = {
    id: o.id, name: uniqueObjectName(source.name, host.objects), ...pos,
    width: source.width, height: source.height, cells, visible: true, locked: false, sourceChartId: source.id,
  };
  return ok({ ...host, objects: [...host.objects, object] });
}

/** CMP-04: keeps at least one cell of the object inside the chart. */
export function clampPosition(
  x: number, y: number, size: { width: number; height: number }, host: { width: number; height: number },
): { x: number; y: number } {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));
  return { x: clamp(x, 1 - size.width, host.width - 1), y: clamp(y, 1 - size.height, host.height - 1) };
}
