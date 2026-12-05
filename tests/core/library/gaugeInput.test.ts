import { describe, expect, it } from 'vitest';
import {
  COUNT_DECIMALS, formatNeedleSize, sanitizeDecimal, isDecimalDraft, NEEDLE_DECIMALS, needleSizeDraft, parseLimitedDecimal, roundTo,
} from '../../../src/core/library/gaugeInput';

describe('gauge number entry (owner decision)', () => {
  it('allows typing numbers with up to 2 decimals for needles', () => {
    for (const ok of ['', '3', '3.', '3.5', '3.75', '3,75', '.', '12']) expect(isDecimalDraft(ok, NEEDLE_DECIMALS)).toBe(true);
    for (const bad of ['3.755', '3 mm', 'mm', '3mm', '-3', '1e2', '3..5', '1234']) expect(isDecimalDraft(bad, NEEDLE_DECIMALS)).toBe(false);
  });

  it('allows up to 1 decimal for stitch and row counts', () => {
    expect(isDecimalDraft('21.5', COUNT_DECIMALS)).toBe(true);
    expect(isDecimalDraft('21.55', COUNT_DECIMALS)).toBe(false);
  });

  it('parses complete numbers greater than 0', () => {
    expect(parseLimitedDecimal('3.75', 2)).toBe(3.75);
    expect(parseLimitedDecimal('3,5', 2)).toBe(3.5);
    expect(parseLimitedDecimal(' 22 ', 1)).toBe(22);
    for (const bad of ['', '3.', '.5', '0', '0.0', '21.55', 'abc']) expect(parseLimitedDecimal(bad, 1)).toBeNull();
  });

  it('formats and reads back needle sizes', () => {
    expect(formatNeedleSize(3.5)).toBe('3.5 mm');
    expect(formatNeedleSize(4)).toBe('4 mm');
    expect(needleSizeDraft('3.5 mm')).toBe('3.5');
    expect(needleSizeDraft('3,25mm')).toBe('3.25');
    expect(needleSizeDraft('4')).toBe('4');
    expect(needleSizeDraft('US 6')).toBe('');
    expect(needleSizeDraft('')).toBe('');
  });

  it('rounds', () => {
    expect(roundTo(21.6535, 1)).toBe(21.7);
    expect(roundTo(30.02, 1)).toBe(30);
  });
});

describe('sanitizeDecimal (typing and pasting)', () => {
  it.each([
    ['3.755 mm', 2, '3.75'],
    ['3 mm', 2, '3'],
    ['21.55', 1, '21.5'],
    ['30,05', 1, '30,0'],
    ['abc', 1, ''],
    ['1.2.3', 2, '1.23'],
    ['12345', 1, '123'],
    ['-4', 1, '4'],
    ['.5', 1, '.5'],
  ])('%j (%i decimals) -> %j', (input, decimals, out) => {
    expect(sanitizeDecimal(input, decimals)).toBe(out);
  });
});
