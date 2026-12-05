// Canonical JSON (plan §5.6): object keys sorted, no whitespace, so the same
// content always gives the same text regardless of key order.
// - undefined object fields are left out (same as a missing optional field);
// - Uint8Array (cells, image bytes) becomes its base64 string;
// - -0 becomes 0; NaN and Infinity are refused (never valid in stored data).

import { bytesToBase64 } from '../model/base64';

export function canonicalJson(value: unknown): string {
  return write(value);
}

function write(v: unknown): string {
  if (v === null) return 'null';
  switch (typeof v) {
    case 'string':
      return JSON.stringify(v);
    case 'boolean':
      return v ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(v)) throw new Error('Cannot canonicalize a non-finite number');
      return Object.is(v, -0) ? '0' : JSON.stringify(v);
    case 'object': {
      if (v instanceof Uint8Array) return JSON.stringify(bytesToBase64(v));
      if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : write(x))).join(',')}]`;
      const o = v as Record<string, unknown>;
      const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${write(o[k])}`).join(',')}}`;
    }
    default:
      throw new Error(`Cannot canonicalize a ${typeof v}`);
  }
}
