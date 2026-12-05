// Number, length and date formatting with Intl (I18N-02). UI only.

import { cmToUnit } from '../core/gauge/aspect';
import type { LengthUnit } from '../core/model/types';

export function formatNumber(n: number, lang: string, maxFractionDigits = 1): string {
  return new Intl.NumberFormat(lang, { maximumFractionDigits: maxFractionDigits }).format(n);
}

/** Width and height in the chosen unit, as numbers ready for a translated template. */
export function sizeIn(widthCm: number, heightCm: number, unit: LengthUnit, lang: string): { w: string; h: string } {
  return { w: formatNumber(cmToUnit(widthCm, unit), lang), h: formatNumber(cmToUnit(heightCm, unit), lang) };
}

export function formatDateTime(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}
