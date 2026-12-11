// Palette rules (plan §5.4, D-05, D-07, ED-09, ED-14).
// - 2 to 64 colors; double knitting exactly 2; hex values unique (any case).
// - One color is the background: the eraser is the pen with the background color.
// - Changing the background: only to a color no cell uses; old background
//   cells become the new background.
// - Removing a used color needs a replacement; editing a hex recolors its cells.
// Placed objects use the host palette, so their cells are mapped too
// (TRANSPARENT stays transparent).

import { isHexColor, normalizeHex, sameHex } from '../model/color';
import { DK_PALETTE_SIZE, MAX_PALETTE_ID, MAX_PALETTE_SIZE, MIN_PALETTE_SIZE, NO_STITCH } from '../model/constants';
import type { PaletteColor, UUID } from '../model/types';
import type { CellDiff, ChartContent } from './edits';
import { fail, ok, type OpResult } from './result';

const has = (c: ChartContent, id: number) => c.palette.some((p) => p.id === id);

/** How many base cells use each value (palette ids, NO_STITCH). */
export function cellCounts(cells: Uint8Array): Map<number, number> {
  const counts = new Uint32Array(256);
  for (const v of cells) counts[v]!++;
  const out = new Map<number, number>();
  counts.forEach((n, v) => { if (n) out.set(v, n); });
  return out;
}

/** True when the chart's own cells or any object uses this palette id. */
export function isColorUsed(c: ChartContent, id: number): boolean {
  return c.cells.includes(id) || c.objects.some((o) => o.cells.includes(id));
}

/** Palette ids used by the chart (base and objects), in palette order. */
export function usedColorIds(c: ChartContent): number[] {
  return c.palette.map((p) => p.id).filter((id) => isColorUsed(c, id));
}

/** Smallest free id 0..63 (ids are never reused while cells use them). */
export function nextColorId(palette: PaletteColor[]): number | null {
  const used = new Set(palette.map((p) => p.id));
  for (let id = 0; id <= MAX_PALETTE_ID; id++) if (!used.has(id)) return id;
  return null;
}

/** Maps every cell value (base and objects) through `map`; unmapped values stay. */
function mapCells(c: ChartContent, map: Map<number, number>): ChartContent {
  const convert = (cells: Uint8Array) => {
    const out = cells.slice();
    for (let i = 0; i < out.length; i++) {
      const to = map.get(out[i]!);
      if (to !== undefined) out[i] = to;
    }
    return out;
  };
  return {
    ...c,
    cells: convert(c.cells),
    objects: c.objects.map((o) => ({ ...o, cells: convert(o.cells) })),
  };
}

export function addColor(c: ChartContent, hex: string, link: { yarnId?: UUID; yarnColorId?: UUID; name?: string } = {}): OpResult {
  if (c.type === 'double-knitting') return fail('doubleKnittingFixedPalette');
  if (!isHexColor(normalizeHexSafe(hex))) return fail('invalidHex');
  const h = normalizeHex(hex);
  if (c.palette.some((p) => sameHex(p.hex, h))) return fail('duplicateHex');
  if (c.palette.length >= MAX_PALETTE_SIZE) return fail('paletteFull');
  const id = nextColorId(c.palette);
  if (id === null) return fail('paletteFull');
  return ok({ ...c, palette: [...c.palette, { id, hex: h, ...link }] });
}

function normalizeHexSafe(hex: string): string {
  try { return normalizeHex(hex); } catch { return ''; }
}

/**
 * Removes a color. If cells use it, `replacementId` is required and those cells
 * become that color. The background cannot be removed.
 */
export function removeColor(c: ChartContent, id: number, replacementId?: number): OpResult {
  if (!has(c, id)) return fail('unknownColor');
  if (id === c.backgroundColorId) return fail('isBackground');
  if (c.type === 'double-knitting') return fail('doubleKnittingFixedPalette');
  if (c.palette.length <= MIN_PALETTE_SIZE) return fail('paletteTooSmall');
  let next = c;
  if (isColorUsed(c, id)) {
    if (replacementId === undefined || replacementId === id || !has(c, replacementId)) return fail('needsReplacement');
    next = mapCells(c, new Map([[id, replacementId]]));
  }
  return ok({ ...next, palette: next.palette.filter((p) => p.id !== id) });
}

/** Changes a color's hex (its cells change with it). Removes a yarn link unless one is given. */
export function editColor(c: ChartContent, id: number, hex: string, link: { yarnId?: UUID; yarnColorId?: UUID; name?: string } = {}): OpResult {
  if (!has(c, id)) return fail('unknownColor');
  const h = normalizeHexSafe(hex);
  if (!h) return fail('invalidHex');
  if (c.palette.some((p) => p.id !== id && sameHex(p.hex, h))) return fail('duplicateHex');
  return ok({ ...c, palette: c.palette.map((p) => (p.id === id ? { id, hex: h, ...link } : p)) });
}

/**
 * Makes another palette color the background. Allowed only if no cell uses that
 * color yet; the old background's cells are converted to the new background.
 */
export function changeBackground(c: ChartContent, newId: number): OpResult {
  if (!has(c, newId)) return fail('unknownColor');
  if (newId === c.backgroundColorId) return ok(c);
  if (isColorUsed(c, newId)) return fail('backgroundInUse');
  const mapped = mapCells(c, new Map([[c.backgroundColorId, newId]]));
  return ok({ ...mapped, backgroundColorId: newId });
}

/**
 * Replace color (ED-09): every base cell of `from` becomes `to`. Either may be
 * the background; NO_STITCH may be used in Simple charts (NS-04).
 */
export function replaceColorDiff(c: ChartContent, from: number, to: number): CellDiff | null {
  const valid = (v: number) => has(c, v) || (v === NO_STITCH && c.type === 'simple');
  if (!valid(from) || !valid(to)) return null;
  const idx: number[] = [];
  if (from !== to) for (let i = 0; i < c.cells.length; i++) if (c.cells[i] === from) idx.push(i);
  return {
    indices: Uint32Array.from(idx),
    before: new Uint8Array(idx.length).fill(from),
    after: new Uint8Array(idx.length).fill(to),
  };
}

/** "Convert missing to background" (NS-04). */
export function missingToBackgroundDiff(c: ChartContent): CellDiff {
  return replaceColorDiff({ ...c, type: 'simple' }, NO_STITCH, c.backgroundColorId)!;
}

/**
 * Double knitting "Reverse colors" (ED-09): the two colors trade places in every
 * cell (base and objects), showing the other side of the fabric. The background
 * moves to the other color too (owner 2026-12-11), so the reversed chart looks
 * like the back side, background included.
 */
export function swapDoubleKnittingColors(c: ChartContent): OpResult {
  if (c.type !== 'double-knitting' || c.palette.length !== DK_PALETTE_SIZE) return fail('notAllowed');
  const [a, b] = [c.palette[0]!.id, c.palette[1]!.id];
  const background = c.backgroundColorId === a ? b : c.backgroundColorId === b ? a : c.backgroundColorId;
  return ok({ ...mapCells(c, new Map([[a, b], [b, a]])), backgroundColorId: background });
}

export { mapCells as mapChartCells };
