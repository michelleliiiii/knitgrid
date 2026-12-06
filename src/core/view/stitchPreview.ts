// Stockinette preview geometry (plan §6.7, PRV-01 to PRV-04, D-17, A-09). Pure numbers.
// Each cell is drawn as a knit stitch: two slanted legs that meet in the middle of
// the cell, like the owner's example images (Appendix B). The legs of one stitch
// form a chevron of the cell's height; its point sticks out of the cell by `dip`
// and the next stitch's notch takes it in, so the stitches tile without gaps.

/** Below this cell width (CSS px) cells are drawn as flat rectangles (PRV-03). */
export const PREVIEW_V_MIN_PX = 6;

/** How far the point of a V reaches past its cell, as a share of the cell height. */
export const V_DIP = 0.45;

export interface Point { x: number; y: number }

/**
 * The two legs of the stitch in the cell at (left, top) of size w × h, in px.
 * `up` = false: a V pointing down (the default orientation); true: pointing up
 * (preview flipped vertically, A-09). Each leg is a 4-point polygon.
 */
export function stitchLegs(left: number, top: number, w: number, h: number, up: boolean): [Point[], Point[]] {
  const d = h * V_DIP, mid = left + w / 2, right = left + w;
  if (!up) {
    return [
      [{ x: left, y: top }, { x: mid, y: top + d }, { x: mid, y: top + h + d }, { x: left, y: top + h }],
      [{ x: right, y: top }, { x: mid, y: top + d }, { x: mid, y: top + h + d }, { x: right, y: top + h }],
    ];
  }
  const bottom = top + h;
  return [
    [{ x: left, y: bottom }, { x: mid, y: bottom - d }, { x: mid, y: top - d }, { x: left, y: top }],
    [{ x: right, y: bottom }, { x: mid, y: bottom - d }, { x: mid, y: top - d }, { x: right, y: top }],
  ];
}

export interface PreviewFlip { horizontal: boolean; vertical: boolean }

/**
 * The chart cell shown at display position (dx, dy) (PRV-02). Flip horizontal
 * mirrors the picture; flip vertical only turns each stitch's V upside down and
 * leaves every cell where it is (owner 2026-12-06).
 */
export function sourceCell(dx: number, dy: number, width: number, _height: number, flip: PreviewFlip): { x: number; y: number } {
  return { x: flip.horizontal ? width - 1 - dx : dx, y: dy };
}

/** Draw order of display rows so every V point lies on top of the stitch it dips into. */
export function rowOrder(y0: number, y1: number, up: boolean): number[] {
  const rows: number[] = [];
  if (!up) for (let y = y0; y <= y1; y++) rows.push(y);
  else for (let y = y1; y >= y0; y--) rows.push(y);
  return rows;
}

/** A darker shade of a color for the stitch outline (PRV-01: "thin darker outline"). */
export function outlineColor(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = 0.62;
  const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0').toUpperCase()}`;
}

const NICE = { cm: [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500], in: [0.25, 0.5, 1, 2, 4, 6, 12, 24, 48, 96, 192] };
const CM_PER_IN = 2.54;

/**
 * PRV-04 scale bar: a round length (cm or inches) whose bar is close to
 * `targetPx` at the current cell width. `cellPx` = cell width on screen.
 */
export function scaleBar(cellPx: number, stitchesPer10cm: number, unit: 'cm' | 'in' = 'cm', targetPx = 100): { length: number; px: number } {
  const pxPerUnit = ((cellPx * stitchesPer10cm) / 10) * (unit === 'in' ? CM_PER_IN : 1);
  let best = NICE[unit][0]!;
  for (const n of NICE[unit]) if (Math.abs(n * pxPerUnit - targetPx) < Math.abs(best * pxPerUnit - targetPx)) best = n;
  return { length: best, px: best * pxPerUnit };
}
