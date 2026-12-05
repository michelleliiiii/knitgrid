import { describe, expect, it } from 'vitest';
import { colorDistance, hexToLab, pickGuideColor } from '../../../src/core/view/guideColor';

describe('guide-line color (owner decision)', () => {
  it('Lab basics', () => {
    expect(hexToLab('#FFFFFF')[0]).toBeCloseTo(100, 0);
    expect(hexToLab('#000000')[0]).toBeCloseTo(0, 5);
    expect(colorDistance('#123456', '#123456')).toBe(0);
  });

  it('light pattern only: black stands out', () => {
    expect(pickGuideColor(['#FFFFFF', '#F3EBDC'])).toBe('#000000');
  });

  it('dark pattern only: white stands out', () => {
    expect(pickGuideColor(['#000000', '#1F3A5F'])).toBe('#FFFFFF');
  });

  it('light and dark together: a clear color different from both', () => {
    const c = pickGuideColor(['#1F3A5F', '#F3EBDC']); // navy and cream
    expect(['#000000', '#FFFFFF', '#1E88E5']).not.toContain(c);
    for (const used of ['#1F3A5F', '#F3EBDC']) expect(colorDistance(c, used)).toBeGreaterThan(40);
  });

  it('never picks a color that is in the chart', () => {
    expect(pickGuideColor(['#000000', '#FFFFFF', '#E53935'])).not.toMatch(/^#(000000|FFFFFF|E53935)$/);
  });

  it('is deterministic and handles an empty list', () => {
    expect(pickGuideColor(['#808080'])).toBe(pickGuideColor(['#808080']));
    expect(pickGuideColor([])).toBe('#000000');
  });
});

describe('guide color for a chart', async () => {
  const { guideColorFor, usedHexes } = await import('../../../src/core/view/chartColors');
  const palette = [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#1F3A5F' }, { id: 2, hex: '#F3EBDC' }];
  it('only counts colors that are used, plus missing stitches', () => {
    expect(usedHexes(palette, Uint8Array.from([0, 0]))).toEqual(['#FFFFFF']);
    expect(usedHexes(palette, Uint8Array.from([0, 254]))).toEqual(['#FFFFFF', '#D9D9D9']);
  });
  it('a blank chart gets black lines; adding navy changes them', () => {
    expect(guideColorFor(palette, Uint8Array.from([2, 2]))).toBe('#000000');
    expect(guideColorFor(palette, Uint8Array.from([2, 1]))).not.toBe('#000000');
  });
});
