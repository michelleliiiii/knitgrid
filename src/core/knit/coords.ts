// Conversions between storage coordinates and knitting numbers (plan §2.2).
// Storage: x = 0 left, y = 0 TOP. Knitting: row 1 = BOTTOM row; column 1 is
// the rightmost cell when startSide = 'right', the leftmost when 'left'.
// Use these at the edges (rendering, labels) only, never inside chart operations.

import type { Construction, StartSide } from '../model/types';

/** Knitting row number of storage row y. */
export function rowNumber(y: number, height: number): number {
  return height - y;
}

/** Storage row y of knitting row `row`. */
export function yForRow(row: number, height: number): number {
  return height - row;
}

/** Knitting column number of storage column x. */
export function columnNumber(x: number, width: number, startSide: StartSide): number {
  return startSide === 'right' ? width - x : x + 1;
}

/** Storage column x of knitting column `column`. */
export function xForColumn(column: number, width: number, startSide: StartSide): number {
  return startSide === 'right' ? width - column : column - 1;
}

export function oppositeSide(side: StartSide): StartSide {
  return side === 'right' ? 'left' : 'right';
}

/**
 * The side where knitting row `row` starts.
 * Flat: odd rows start at the start side, even rows at the opposite side.
 * Loop: every row starts at the start side.
 */
export function rowStartSide(row: number, construction: Construction, startSide: StartSide): StartSide {
  if (construction === 'loop' || row % 2 === 1) return startSide;
  return oppositeSide(startSide);
}

/** Storage x positions of a row in the order they are knitted. */
export function knittingOrderX(row: number, width: number, construction: Construction, startSide: StartSide): number[] {
  const xs = Array.from({ length: width }, (_, i) => i);
  return rowStartSide(row, construction, startSide) === 'right' ? xs.reverse() : xs;
}
