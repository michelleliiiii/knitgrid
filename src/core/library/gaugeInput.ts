// Number entry rules for the gauge form (owner decision, step 1.6 review):
// - needle size: a number of millimetres with at most 2 decimals; "mm" is added
//   by the app, never typed. Stored as text "3.5 mm" (plan §5.2 needleSize: string).
// - stitches and rows: a number with at most 1 decimal; stored per 10 cm,
//   rounded to 1 decimal.
// A comma is accepted as the decimal separator.

export const NEEDLE_DECIMALS = 2;
export const COUNT_DECIMALS = 1;
const MAX_INTEGER_DIGITS = 3;

/**
 * True while the text can still become a valid number with at most `decimals`
 * decimals ("", "3", "3.", "3.5"). Used to ignore keystrokes that would break the rule.
 */
export function isDecimalDraft(text: string, decimals: number): boolean {
  const re = new RegExp(`^\\d{0,${MAX_INTEGER_DIGITS}}([.,]\\d{0,${decimals}})?$`);
  return re.test(text);
}

/** A complete number greater than 0 with at most `decimals` decimals, or null. */
export function parseLimitedDecimal(text: string, decimals: number, maxIntegerDigits = MAX_INTEGER_DIGITS): number | null {
  const s = text.trim();
  const re = new RegExp(`^\\d{1,${maxIntegerDigits}}([.,]\\d{1,${decimals}})?$`);
  if (!re.test(s)) return null;
  const n = Number(s.replace(',', '.'));
  return n > 0 ? n : null;
}

export function roundTo(n: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/** 3.5 -> "3.5 mm" (stored form). */
export function formatNeedleSize(mm: number): string {
  return `${roundTo(mm, NEEDLE_DECIMALS)} mm`;
}

/**
 * The millimetre number in a stored needle size ("3.5 mm", "3,5mm", "4") so it
 * can be edited; "" when there is none (e.g. older free text like "US 6").
 */
export function needleSizeDraft(stored: string): string {
  const m = /^\s*(\d{1,3}(?:[.,]\d+)?)\s*(mm)?\s*$/i.exec(stored);
  if (!m) return '';
  return String(roundTo(Number(m[1]!.replace(',', '.')), NEEDLE_DECIMALS));
}

/**
 * Cleans typed or pasted text into an allowed draft: keeps digits and the first
 * "." or ",", drops everything else (such as "mm" or spaces), and cuts extra
 * decimals and integer digits. "3.755 mm" -> "3.75" (2 decimals), "21.55" -> "21.5".
 */
export function sanitizeDecimal(text: string, decimals: number, maxIntegerDigits = MAX_INTEGER_DIGITS): string {
  let intPart = '';
  let frac: string | null = null;
  let sep = '';
  for (const ch of text) {
    if (ch >= '0' && ch <= '9') {
      if (frac === null) { if (intPart.length < maxIntegerDigits) intPart += ch; }
      else if (frac.length < decimals) frac += ch;
    } else if ((ch === '.' || ch === ',') && frac === null) {
      sep = ch;
      frac = '';
    }
  }
  return frac === null ? intPart : `${intPart}${sep}${frac}`;
}
