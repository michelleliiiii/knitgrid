import { describe, expect, it } from 'vitest';
import { isHexColor, normalizeHex, sameHex } from '../../../src/core/model/color';
import { isAssetId, isIsoDate, isUuid } from '../../../src/core/model/ids';

describe('ids', () => {
  it('accepts UUIDs', () => {
    expect(isUuid('6f1c2a9e-0f43-4a7b-9d52-2d3f6b8e1a10')).toBe(true);
    expect(isUuid('6F1C2A9E-0F43-4A7B-9D52-2D3F6B8E1A10')).toBe(true);
  });
  it.each(['', 'abc', '6f1c2a9e0f434a7b9d522d3f6b8e1a10', '6f1c2a9e-0f43-4a7b-cd52-2d3f6b8e1a10', 42, null])('rejects %j', (v) => {
    expect(isUuid(v)).toBe(false);
  });
  it('checks asset ids (sha-256 hex)', () => {
    expect(isAssetId('a'.repeat(64))).toBe(true);
    expect(isAssetId('A'.repeat(64))).toBe(false);
    expect(isAssetId('a'.repeat(63))).toBe(false);
  });
  it('checks ISO dates', () => {
    expect(isIsoDate('2026-12-04T22:00:00Z')).toBe(true);
    expect(isIsoDate('2026-12-04T22:00:00.123Z')).toBe(true);
    expect(isIsoDate('2026-12-04T22:00:00+08:00')).toBe(true);
    expect(isIsoDate('2026-12-04')).toBe(false);
    expect(isIsoDate('2026-13-45T22:00:00Z')).toBe(false);
  });
});

describe('colors', () => {
  it('validates #RRGGBB', () => {
    expect(isHexColor('#2F8FD8')).toBe(true);
    expect(isHexColor('#2f8fd8')).toBe(true);
    expect(isHexColor('2F8FD8')).toBe(false);
    expect(isHexColor('#2F8')).toBe(false);
  });
  it('normalizes to upper-case #RRGGBB', () => {
    expect(normalizeHex('#2f8fd8')).toBe('#2F8FD8');
    expect(normalizeHex(' 2f8fd8 ')).toBe('#2F8FD8');
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(() => normalizeHex('#12345')).toThrow();
  });
  it('compares case-insensitively (plan §5.4)', () => {
    expect(sameHex('#ffffff', '#FFFFFF')).toBe(true);
    expect(sameHex('#FFFFFE', '#FFFFFF')).toBe(false);
  });
});
