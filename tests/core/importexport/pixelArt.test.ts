import { describe, expect, it } from 'vitest';
import {
  clampRegion, hexToRgb, mergeColors, nearestIndex, reduceColors, rgbToHex, sampleBlocks, setPaletteColor, suggestSize, type RgbaImage,
} from '../../../src/core/importexport/pixelArt';

const W = 0xffffff, B = 0x2f8fd8, R = 0xd00000;

/** An image from rows of color numbers; null = transparent. Each art pixel is `block` × `block`. */
function image(rows: (number | null)[][], block = 1): RgbaImage {
  const h = rows.length * block, w = rows[0]!.length * block;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = rows[Math.floor(y / block)]![Math.floor(x / block)]!;
      const i = (y * w + x) * 4;
      if (c === null) continue;
      data[i] = c >> 16; data[i + 1] = (c >> 8) & 255; data[i + 2] = c & 255; data[i + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}

describe('pixel-art import (IMP-01 to IMP-07)', () => {
  it('converts colors and keeps the region inside the image', () => {
    expect(rgbToHex(hexToRgb('#2F8FD8'))).toBe('#2F8FD8');
    expect(clampRegion({ width: 10, height: 8 }, { x: -3, y: 2.4, width: 50, height: 0 })).toEqual({ x: 0, y: 2, width: 10, height: 1 });
  });

  it('samples block centres; transparent pixels become the background (IMP-03, IMP-07)', () => {
    const img = image([[W, B], [null, R]], 4);
    const cells = sampleBlocks(img, { x: 0, y: 0, width: 8, height: 8 }, 2, 2, 'center', 0x123456);
    expect([...cells]).toEqual([W, B, 0x123456, R]);
  });

  it('most common color per block', () => {
    // A 4 × 4 block with 3 blue pixels in one corner and the rest white.
    const img = image([[B, B, W, W], [B, W, W, W], [W, W, W, W], [W, W, W, W]]);
    expect([...sampleBlocks(img, { x: 0, y: 0, width: 4, height: 4 }, 1, 1, 'common', 0)]).toEqual([W]);
    expect([...sampleBlocks(img, { x: 0, y: 0, width: 4, height: 4 }, 2, 2, 'common', 0)]).toEqual([B, W, W, W]);
  });

  it('suggests the size when the art is scaled by whole pixels (IMP-02)', () => {
    const img = image([[W, B, W], [B, B, R]], 5);
    expect(suggestSize(img, { x: 0, y: 0, width: 15, height: 10 })).toEqual({ cols: 3, rows: 2 });
    expect(suggestSize(image([[W, B], [B, W]]), { x: 0, y: 0, width: 2, height: 2 })).toBeNull();
  });

  it('keeps exact colors when there are few, most used first', () => {
    const r = reduceColors(Uint32Array.from([W, B, W, R, W]), 4);
    expect(r.palette).toEqual([W, B, R]);
    expect([...r.indexes]).toEqual([0, 1, 0, 2, 0]);
  });

  it('reduces to N colors with median cut (IMP-04)', () => {
    const shades = [0xffffff, 0xfafafa, 0xf0f0f0, 0x101010, 0x000000, 0x080808];
    const r = reduceColors(Uint32Array.from(shades), 2);
    expect(r.palette).toHaveLength(2);
    expect(new Set(r.indexes.slice(0, 3)).size).toBe(1);
    expect(new Set(r.indexes.slice(3)).size).toBe(1);
    expect(r.indexes[0]).not.toBe(r.indexes[3]);
    expect(r.palette.some((c) => (c >> 16) > 200)).toBe(true);
  });

  it('merges colors and changes a color (IMP-05)', () => {
    const r = { palette: [W, B, R], indexes: Uint8Array.from([0, 1, 2, 2]) };
    const m = mergeColors(r, 1, 2);
    expect(m.palette).toEqual([W, R]);
    expect([...m.indexes]).toEqual([0, 1, 1, 1]);
    expect(mergeColors(r, 1, 1)).toBe(r);
    const c = setPaletteColor(r, 1, 0x00ff00);
    expect(c.palette).toEqual([W, 0x00ff00, R]);
    // Setting a color equal to another merges them.
    expect(setPaletteColor(r, 2, W).palette).toEqual([W, B]);
    expect(nearestIndex([W, B, R], 0xee0000)).toBe(2);
  });
});
