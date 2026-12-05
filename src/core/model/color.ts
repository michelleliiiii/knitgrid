const HEX_RE = /^#[0-9a-f]{6}$/i;

/** "#RRGGBB" (either case). */
export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_RE.test(value);
}

/** Canonical stored form: upper case "#RRGGBB". Accepts "rgb", "#rgb", "rrggbb". */
export function normalizeHex(value: string): string {
  let s = value.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(s)) throw new Error(`Invalid hex color: ${value}`);
  return `#${s.toUpperCase()}`;
}

export function sameHex(a: string, b: string): boolean {
  return a.toUpperCase() === b.toUpperCase();
}
