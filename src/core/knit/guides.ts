// Guide lines (D-20, ED-19, KNT-06): a thick line after every N-th column and
// N-th row, counted from column 1 (the start side) and row 1 (the bottom row),
// so groups line up with how the knitter counts. The same N is used for both.
//
// Positions are cell BOUNDARIES in storage coordinates: a vertical line at x = 5
// runs between storage columns 4 and 5. The chart's outer edges are not included.

import type { StartSide } from '../model/types';

export interface GuidePositions {
  /** Vertical lines: boundaries between storage columns. */
  xs: number[];
  /** Horizontal lines: boundaries between storage rows. */
  ys: number[];
}

export function guideLines(width: number, height: number, interval: number, startSide: StartSide): GuidePositions {
  const xs: number[] = [];
  const ys: number[] = [];
  if (interval >= 1) {
    for (let n = interval; n < width; n += interval) xs.push(startSide === 'left' ? n : width - n);
    for (let n = interval; n < height; n += interval) ys.push(height - n);
  }
  return { xs: xs.sort((a, b) => a - b), ys: ys.sort((a, b) => a - b) };
}
