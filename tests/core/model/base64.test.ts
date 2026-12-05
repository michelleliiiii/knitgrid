import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64 } from '../../../src/core/model/base64';
import { exampleJson, exampleRows } from '../../fixtures/example';

const enc = (s: string) => new TextEncoder().encode(s);

describe('base64 (plan §5.5 cellsBase64)', () => {
  it.each([
    ['', ''],
    ['f', 'Zg=='],
    ['fo', 'Zm8='],
    ['foo', 'Zm9v'],
    ['foob', 'Zm9vYg=='],
    ['fooba', 'Zm9vYmE='],
    ['foobar', 'Zm9vYmFy'],
  ])('RFC 4648 vector %j', (text, b64) => {
    expect(bytesToBase64(enc(text))).toBe(b64);
    expect(base64ToBytes(b64)).toEqual(enc(text));
  });

  it('decodes the Appendix A cells', () => {
    expect(Array.from(base64ToBytes(exampleJson.cellsBase64))).toEqual(exampleRows.flat());
    expect(bytesToBase64(Uint8Array.from(exampleRows.flat()))).toBe(exampleJson.cellsBase64);
  });

  it('round-trips every byte value and many lengths', () => {
    for (let n = 0; n < 300; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
      expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
    }
  });

  it('round-trips a maximum-size chart (1,000,000 cells)', () => {
    const bytes = new Uint8Array(500 * 2000).map((_, i) => i % 7);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });

  it('ignores whitespace and rejects bad input', () => {
    expect(base64ToBytes('Zm9v\nYmFy')).toEqual(enc('foobar'));
    expect(() => base64ToBytes('Zm9')).toThrow();
    expect(() => base64ToBytes('Zm9*')).toThrow();
    expect(() => base64ToBytes('Zm9é')).toThrow();
  });
});
