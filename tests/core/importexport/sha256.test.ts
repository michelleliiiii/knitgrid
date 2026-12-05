import { describe, expect, it } from 'vitest';
import { sha256Hex, utf8 } from '../../../src/core/importexport/sha256';

async function reference(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

describe('sha256Hex', () => {
  it.each([
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
  ])('FIPS vector %j', (text, hex) => {
    expect(sha256Hex(text)).toBe(hex);
  });

  it('one million "a"', () => {
    expect(sha256Hex('a'.repeat(1_000_000))).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
  });

  it('matches WebCrypto for every length around the block boundaries', async () => {
    for (const n of [1, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 4097]) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 31 + n) & 255);
      expect(sha256Hex(bytes)).toBe(await reference(bytes));
    }
  });
});

describe('utf8', () => {
  it('matches TextEncoder, including Chinese and emoji', () => {
    for (const s of ['', 'abc', 'é', '毛线 双面编织', '🧶 yarn', 'a\u0000b']) {
      expect(utf8(s)).toEqual(new TextEncoder().encode(s));
    }
  });
  it('replaces lone surrogates', () => {
    expect(utf8('\ud800x')).toEqual(new TextEncoder().encode('\ufffdx'));
  });
});
