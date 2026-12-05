// Yarn weight from the label's length and weight (owner addition, step 1.6 review).
//
// Based on the standard yarn-weight table the owner supplied (yards per 100 g):
//   0 Lace 656-874 · 1 Super fine (fingering, sock) 437-574 · 2 Fine (sport) 328-437
//   3 Light (DK) 262-328 · 4 Medium (worsted, aran) 200-265 · 5 Bulky 120-142
//   6 Super bulky 109-131
// The table has gaps and overlaps, so the boundaries below sit in the middle of
// each gap or overlap. Medium is split into worsted (thinner) and aran (thicker)
// because the picker lists them separately.

import type { SkeinLengthUnit } from '../model/types';
import type { YarnWeightCode } from './yarns';

export const METERS_PER_YARD = 0.9144;

/** Lower bound in yards per 100 g for each weight, thinnest first. */
export const WEIGHT_THRESHOLDS: readonly { code: YarnWeightCode; minYdPer100g: number }[] = [
  { code: 'lace', minYdPer100g: 615 }, // gap 574-656
  { code: 'fingering', minYdPer100g: 437 },
  { code: 'sport', minYdPer100g: 328 },
  { code: 'dk', minYdPer100g: 263 }, // overlap 262-265
  { code: 'worsted', minYdPer100g: 220 }, // split of medium 200-265
  { code: 'aran', minYdPer100g: 171 }, // gap 142-200
  { code: 'bulky', minYdPer100g: 125 }, // overlap 120-142 / 109-131
  { code: 'super-bulky', minYdPer100g: 0 },
];

export function toYards(length: number, unit: SkeinLengthUnit): number {
  return unit === 'yd' ? length : length / METERS_PER_YARD;
}

export function yardsPer100g(length: number, unit: SkeinLengthUnit, grams: number): number {
  return (toYards(length, unit) * 100) / grams;
}

/** The weight that matches a label such as "380 m / 100 g"; null if the numbers are not usable. */
export function weightFromSkein(length: number, unit: SkeinLengthUnit, grams: number): YarnWeightCode | null {
  if (!(length > 0) || !(grams > 0) || !Number.isFinite(length) || !Number.isFinite(grams)) return null;
  const ydPer100 = yardsPer100g(length, unit, grams);
  for (const t of WEIGHT_THRESHOLDS) if (ydPer100 >= t.minYdPer100g) return t.code;
  return 'super-bulky';
}
