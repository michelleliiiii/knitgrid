// Gauge-derived values (plan §2.2, §5.3). Gauges are always stored per 10 cm.
// Double knitting: "stitches" are stitch pairs, so one cell = one pair.

import type { LengthUnit } from '../model/types';

export interface GaugeNumbers {
  stitchesPer10cm: number;
  rowsPer10cm: number;
}

export const CM_PER_INCH = 2.54;
/** 4 inches in cm: the usual gauge swatch size outside metric countries. */
export const CM_PER_4_INCHES = 4 * CM_PER_INCH;

/**
 * Cell width / height = (100 / stitches) / (100 / rows) = rows / stitches.
 * 22 stitches and 30 rows per 10 cm gives about 1.36 (wider than tall).
 */
export function cellAspect(g: GaugeNumbers): number {
  return g.rowsPer10cm / g.stitchesPer10cm;
}

/** Physical size in cm of a chart of width x height cells. */
export function physicalSizeCm(width: number, height: number, g: GaugeNumbers): { width: number; height: number } {
  return { width: (width * 10) / g.stitchesPer10cm, height: (height * 10) / g.rowsPer10cm };
}

/** Cells needed to cover `cm` at `per10cm` stitches (or rows) per 10 cm; at least 1. */
export function cellsForLength(cm: number, per10cm: number): number {
  return Math.max(1, Math.round((cm * per10cm) / 10));
}

/** Converts a count per 4 inches (10.16 cm) to a count per 10 cm (LIB-02). */
export function per4inToPer10cm(countPer4in: number): number {
  return (countPer4in * 10) / CM_PER_4_INCHES;
}

export function per10cmToPer4in(countPer10cm: number): number {
  return (countPer10cm * CM_PER_4_INCHES) / 10;
}

export function cmToUnit(cm: number, unit: LengthUnit): number {
  return unit === 'cm' ? cm : cm / CM_PER_INCH;
}

export function unitToCm(value: number, unit: LengthUnit): number {
  return unit === 'cm' ? value : value * CM_PER_INCH;
}
