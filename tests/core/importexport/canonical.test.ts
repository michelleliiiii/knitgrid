import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../../../src/core/importexport/canonical';

describe('canonicalJson (plan §5.6)', () => {
  it('sorts keys at every level and has no whitespace', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { y: 1, x: 2 }], c: 'é' } })).toBe('{"a":{"c":"é","d":[3,{"x":2,"y":1}]},"b":1}');
  });

  it('is the same for any key order', () => {
    expect(canonicalJson({ x: 1, y: [1, 2], z: null })).toBe(canonicalJson({ z: null, y: [1, 2], x: 1 }));
  });

  it('keeps array order', () => {
    expect(canonicalJson([2, 1])).not.toBe(canonicalJson([1, 2]));
  });

  it('leaves out undefined fields, so missing and undefined are the same', () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe(canonicalJson({ a: 1 }));
  });

  it('writes byte arrays as base64', () => {
    expect(canonicalJson({ cells: Uint8Array.from([0, 0, 1]) })).toBe('{"cells":"AAAB"}');
  });

  it('normalizes -0 and refuses non-finite numbers', () => {
    expect(canonicalJson(-0)).toBe('0');
    expect(() => canonicalJson(NaN)).toThrow();
    expect(() => canonicalJson({ a: Infinity })).toThrow();
  });
});
