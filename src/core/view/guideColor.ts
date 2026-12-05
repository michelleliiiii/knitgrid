// Guide-line color (owner decision, step 2.4 review): one solid color, picked
// automatically so it does not blend into the chart.
// - Black or white when one of them is clearly different from every chart
//   color (calm, like printed charts): the better of the two.
// - Otherwise (light and dark colors together) the clear color whose smallest
//   perceptual distance (CIE76 in Lab) to the chart's colors is largest.
// Ties go to the earlier candidate.

/** Candidates in order of preference. */
export const GUIDE_CANDIDATES = [
  '#000000', '#FFFFFF', '#E53935', '#1E88E5', '#FDD835', '#43A047', '#D81B60', '#FB8C00', '#8E24AA', '#00ACC1',
] as const;

function srgbToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** CIE L*a*b* (D65) of a "#RRGGBB" color. */
export function hexToLab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = srgbToLinear((n >> 16) & 255), g = srgbToLinear((n >> 8) & 255), b = srgbToLinear(n & 255);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function colorDistance(a: string, b: string): number {
  const [l1, a1, b1] = hexToLab(a);
  const [l2, a2, b2] = hexToLab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** Distance that counts as "clearly different" for black or white. */
export const NEUTRAL_MIN_DISTANCE = 45;

function bestOf(candidates: readonly string[], chartColors: readonly string[]): { color: string; score: number } {
  let color = candidates[0]!;
  let score = -1;
  for (const cand of candidates) {
    const s = Math.min(...chartColors.map((c) => colorDistance(cand, c)));
    if (s > score + 1e-9) { color = cand; score = s; }
  }
  return { color, score };
}

/** The guide color that stands out from all of `chartColors` (hex). */
export function pickGuideColor(chartColors: readonly string[]): string {
  if (chartColors.length === 0) return GUIDE_CANDIDATES[0];
  const neutral = bestOf(GUIDE_CANDIDATES.slice(0, 2), chartColors);
  if (neutral.score >= NEUTRAL_MIN_DISTANCE) return neutral.color;
  return bestOf(GUIDE_CANDIDATES, chartColors).color;
}
