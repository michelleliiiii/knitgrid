import { NO_STITCH } from '../model/constants';
import type { PaletteColor } from '../model/types';
import { pickGuideColor } from './guideColor';

/** How missing stitches are drawn in the editor (NS-02); also counts for the guide color. */
export const MISSING_HEX = '#D9D9D9';

/** Hex values that actually appear in the cells (unused palette colors do not matter). */
export function usedHexes(palette: readonly PaletteColor[], cells: Uint8Array): string[] {
  const seen = new Uint8Array(256);
  for (const v of cells) seen[v] = 1;
  const out = palette.filter((p) => seen[p.id]).map((p) => p.hex);
  if (seen[NO_STITCH]) out.push(MISSING_HEX);
  return out;
}

/** The single guide-line color for a chart (owner decision). */
export function guideColorFor(palette: readonly PaletteColor[], cells: Uint8Array): string {
  return pickGuideColor(usedHexes(palette, cells));
}
