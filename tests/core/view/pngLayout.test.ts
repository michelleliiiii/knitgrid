import { describe, expect, it } from 'vitest';
import { PNG_MAX_SIDE, pngFileName, pngLayout } from '../../../src/core/view/pngLayout';

const all = { grid: true, guides: true, numbers: true, key: true };
const none = { grid: false, guides: false, numbers: false, key: false };

describe('PNG export layout (ED-22)', () => {
  it('uses big cells for small charts and keeps the stitch shape', () => {
    const l = pngLayout(15, 15, 1.5, none, 0);
    expect(l.cellH).toBe(40);
    expect(l.cellW).toBe(60);
    expect(l.band).toBe(0);
    expect(l.width).toBe(16 + 15 * 60 + 16);
    expect(l.key).toBeNull();
  });

  it('fits a 170 × 800 chart within the size limit', () => {
    const l = pngLayout(170, 800, 1.36, none, 0);
    expect(l.cellH).toBe(5);
    expect(800 * l.cellH).toBeLessThanOrEqual(PNG_MAX_SIDE);
  });

  it('adds number bands and a key below', () => {
    const l = pngLayout(20, 10, 1, all, 5);
    expect(l.band).toBe(28);
    expect(l.left).toBe(16 + 28);
    expect(l.key).not.toBeNull();
    expect(l.key!.top).toBe(16 + 28 + 10 * 40 + 28 + 16);
    expect(l.height).toBe(l.key!.top + Math.ceil(5 / l.key!.columns) * 28 + 16);
  });

  it('makes a safe file name', () => {
    expect(pngFileName('Heart / scarf: v2')).toBe('Heart - scarf- v2.png');
    expect(pngFileName('   ')).toBe('chart.png');
  });
});
