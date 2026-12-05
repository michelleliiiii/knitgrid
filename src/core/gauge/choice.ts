// How a chart gets its cell shape (CR-04, D-08, A-11):
// - from a saved gauge (a snapshot of its numbers is stored),
// - from stitches and rows typed in,
// - from a cell ratio typed in directly (no real size known),
// - or skipped: a default ratio of 1.25, clearly marked as an estimate.
// Charts store stitches and rows per 10 cm in every case; the label tells the
// UI when those numbers do not describe a real size.

import { DEFAULT_CELL_ASPECT } from '../model/constants';
import type { Gauge, GaugeSnapshot } from '../model/types';

/** Label for gauges built from a typed ratio: no physical size. */
export const RATIO_ONLY_LABEL = 'ratio-only';
/** Label for the skipped step: default ratio, an estimate (A-11). */
export const ESTIMATE_LABEL = 'estimate';

const BASE = 20; // any value works: only rows / stitches matters for the shape

export function snapshotFromGauge(g: Gauge): GaugeSnapshot {
  return { stitchesPer10cm: g.stitchesPer10cm, rowsPer10cm: g.rowsPer10cm, sourceGaugeId: g.id };
}

export function snapshotFromCounts(stitchesPer10cm: number, rowsPer10cm: number): GaugeSnapshot {
  return { stitchesPer10cm, rowsPer10cm };
}

/** A typed cell ratio (width ÷ height), e.g. 1.36. */
export function snapshotFromRatio(ratio: number): GaugeSnapshot {
  return { stitchesPer10cm: BASE, rowsPer10cm: BASE * ratio, label: RATIO_ONLY_LABEL };
}

export function estimatedSnapshot(): GaugeSnapshot {
  return { stitchesPer10cm: BASE, rowsPer10cm: BASE * DEFAULT_CELL_ASPECT, label: ESTIMATE_LABEL };
}

/** False when the gauge only gives a shape, not a real size (ratio or estimate). */
export function hasPhysicalSize(g: GaugeSnapshot): boolean {
  return g.label !== RATIO_ONLY_LABEL && g.label !== ESTIMATE_LABEL;
}

export function isEstimate(g: GaugeSnapshot): boolean {
  return g.label === ESTIMATE_LABEL;
}
