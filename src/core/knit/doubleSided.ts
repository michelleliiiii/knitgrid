// Double-sided projects (owner 2026-12-11): double knitting with a different
// chart on each side. The back chart is drawn as seen from the back; it is
// mirrored and its columns merged with the front's, pair by pair: one front
// stitch, one back stitch. The result is a chart twice as wide where every
// column is one real stitch, so it is knitted like any colorwork chart (flat
// rows need no color reversal). The front and back charts are kept in the
// project so the tracker can show them.
//
// In each pair the front stitch is the one met first on row 1 (a right-side
// row): from the right (startSide 'right') it is the right column of the pair.

import { MAX_PALETTE_ID, MAX_PALETTE_SIZE, NO_STITCH } from '../model/constants';
import { sameHex } from '../model/color';
import type { ChartSnapshot, PaletteColor, ProjectSides, StartSide } from '../model/types';

export type SidesProblem = 'sizeDiffers' | 'missingStitches' | 'tooManyColors';

/** Palette ids the cells use, in palette order. */
function usedIds(s: ChartSnapshot): number[] {
  const seen = new Set<number>(s.cells);
  return s.palette.map((p) => p.id).filter((id) => seen.has(id));
}

/**
 * The back chart's colors can be reversed when it is a double-knitting chart or
 * uses exactly two colors (owner 2026-12-11).
 */
export function canReverseColors(s: ChartSnapshot): boolean {
  return s.type === 'double-knitting' ? s.palette.length === 2 : usedIds(s).length === 2;
}

/** The two colors trade places (background included). Unchanged when not allowed. */
export function reverseColors(s: ChartSnapshot): ChartSnapshot {
  if (!canReverseColors(s)) return s;
  const [a, b] = s.type === 'double-knitting' ? [s.palette[0]!.id, s.palette[1]!.id] : usedIds(s) as [number, number];
  const cells = s.cells.map((v) => (v === a ? b : v === b ? a : v));
  const backgroundColorId = s.backgroundColorId === a ? b : s.backgroundColorId === b ? a : s.backgroundColorId;
  return { ...s, cells, backgroundColorId };
}

/** Why two charts cannot be knitted as the two sides, or null when they can. */
export function checkSides(front: ChartSnapshot, back: ChartSnapshot): SidesProblem | null {
  if (front.width !== back.width || front.height !== back.height) return 'sizeDiffers';
  if (front.cells.includes(NO_STITCH) || back.cells.includes(NO_STITCH)) return 'missingStitches';
  if (mergePalettes(front.palette, back.palette) === null) return 'tooManyColors';
  return null;
}

/** Front palette, then the back colors not in it (by hex) with new ids; null past 64 colors. */
function mergePalettes(front: readonly PaletteColor[], back: readonly PaletteColor[]): { palette: PaletteColor[]; backIds: Map<number, number> } | null {
  const palette = front.map((p) => ({ ...p }));
  const backIds = new Map<number, number>();
  const used = new Set(palette.map((p) => p.id));
  let next = 0;
  for (const c of back) {
    const same = palette.find((p) => sameHex(p.hex, c.hex));
    if (same) { backIds.set(c.id, same.id); continue; }
    while (used.has(next)) next++;
    if (next > MAX_PALETTE_ID || palette.length >= MAX_PALETTE_SIZE) return null;
    used.add(next);
    palette.push({ ...c, id: next });
    backIds.set(c.id, next);
  }
  return { palette, backIds };
}

/** The sides as stored in a project; the reverse choice only counts where it is allowed. */
export function chartSnapshotSides(front: ChartSnapshot, back: ChartSnapshot, reverse: boolean): ProjectSides {
  return { front, back, reverseBack: reverse && canReverseColors(back) };
}

/** Storage x of the front and the back stitch of front column i (0 = left). */
export function pairColumns(i: number, startSide: StartSide): { front: number; back: number } {
  return startSide === 'right' ? { front: 2 * i + 1, back: 2 * i } : { front: 2 * i, back: 2 * i + 1 };
}

/**
 * The chart that is knitted: width × 2, each front column followed by the
 * mirrored back column (reversed first when `reverseBack`). Its stitch gauge is
 * doubled so the cells keep the true shape. Call checkSides first.
 */
export function combineSides(front: ChartSnapshot, backAsDrawn: ChartSnapshot, startSide: StartSide, reverseBack: boolean): ChartSnapshot {
  const back = reverseBack ? reverseColors(backAsDrawn) : backAsDrawn;
  const merged = mergePalettes(front.palette, back.palette);
  if (!merged || checkSides(front, back) !== null) throw new Error('These charts cannot be combined');
  const { width: w, height: h } = front;
  const cells = new Uint8Array(w * 2 * h);
  for (let y = 0; y < h; y++) {
    for (let i = 0; i < w; i++) {
      const { front: fx, back: bx } = pairColumns(i, startSide);
      cells[y * w * 2 + fx] = front.cells[y * w + i]!;
      // Seen from the back the chart is mirrored: front column i meets back column w-1-i.
      cells[y * w * 2 + bx] = merged.backIds.get(back.cells[y * w + (w - 1 - i)]!)!;
    }
  }
  const combined: ChartSnapshot = {
    type: 'simple',
    width: w * 2,
    height: h,
    palette: merged.palette,
    backgroundColorId: front.backgroundColorId,
    gauge: { ...front.gauge, stitchesPer10cm: front.gauge.stitchesPer10cm * 2 },
    cells,
  };
  if (front.originChartId) combined.originChartId = front.originChartId;
  return combined;
}

/** "A|B × 3": one stitch pair (in knitting order) and how many times it repeats. */
export interface PairRun { first: number; second: number; count: number }

/** Consecutive equal pairs; `colors` are stitches in knitting order (an odd last stitch is dropped). */
export function pairRuns(colors: readonly number[]): PairRun[] {
  const runs: PairRun[] = [];
  for (let i = 0; i + 1 < colors.length; i += 2) {
    const first = colors[i]!, second = colors[i + 1]!;
    const last = runs[runs.length - 1];
    if (last && last.first === first && last.second === second) last.count++;
    else runs.push({ first, second, count: 1 });
  }
  return runs;
}
