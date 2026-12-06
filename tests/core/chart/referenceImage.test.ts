import { describe, expect, it } from 'vitest';
import {
  centreOf, clampScale, composeOrientation, downscaledSize, footprint, grabImage, moveImage, placeNewImage, scaleByDrag, scaleImage,
  scaleImageBy, setImageOpacity, transformImage, transformImageWithChart, unusedAssetIds,
  type Orientation,
} from '../../../src/core/chart/referenceImage';
import { transformChart, type Transform } from '../../../src/core/chart/transform';
import type { ReferenceImage } from '../../../src/core/model/types';
import { simple, valid } from './content';

const img: ReferenceImage = {
  assetId: 'a'.repeat(64), pixelWidth: 40, pixelHeight: 20, x: 2, y: 3, scale: 0.5, opacity: 0.4, visible: true,
};
const ALL: Transform[] = ['rotateCW', 'rotateCCW', 'rotate180', 'flipH', 'flipV'];

describe('image orientation (mirror, then rotate)', () => {
  const start: Orientation = { rotation: 0, mirrored: false };
  it('composes rotations', () => {
    expect(composeOrientation(start, 'rotateCW')).toEqual({ rotation: 90, mirrored: false });
    expect(composeOrientation({ rotation: 90, mirrored: false }, 'rotateCCW')).toEqual(start);
  });
  it('a flip after a rotation reverses the rotation', () => {
    expect(composeOrientation({ rotation: 90, mirrored: false }, 'flipH')).toEqual({ rotation: 270, mirrored: true });
    expect(composeOrientation(start, 'flipV')).toEqual({ rotation: 180, mirrored: true });
  });
  it('every transform followed by its inverse gives the start', () => {
    const inverse: Record<Transform, Transform> = { rotateCW: 'rotateCCW', rotateCCW: 'rotateCW', rotate180: 'rotate180', flipH: 'flipH', flipV: 'flipV' };
    for (const r of [0, 90, 180, 270] as const) for (const m of [false, true]) for (const t of ALL) {
      const o = { rotation: r, mirrored: m };
      expect(composeOrientation(composeOrientation(o, t), inverse[t])).toEqual(o);
    }
  });
});

describe('image-only operations while selected (REF-03)', () => {
  const aspect = 1.5;
  it('footprint uses square pixels on non-square cells, and swaps when turned', () => {
    expect(footprint(img, aspect)).toEqual({ width: 20, height: 15 });
    expect(footprint({ ...img, rotation: 90 }, aspect)).toEqual({ width: 10, height: 30 });
  });
  it('rotating and flipping keep the centre in place', () => {
    const c = centreOf(img, aspect);
    for (const t of ALL) expect(centreOf(transformImage(img, t, aspect), aspect)).toEqual(c);
    expect(transformImage(img, 'rotateCW', aspect).rotation).toBe(90);
  });
  it('scaling keeps the centre; bad scales are ignored', () => {
    const s = scaleImage(img, 1, aspect);
    expect(s.scale).toBe(1);
    expect(centreOf(s, aspect)).toEqual(centreOf(img, aspect));
    expect(scaleImage(img, 0, aspect)).toBe(img);
  });
  it('move and opacity', () => {
    expect(moveImage(img, 1.5, -2)).toMatchObject({ x: 3.5, y: 1 });
    expect(setImageOpacity(img, 2).opacity).toBe(1);
  });
  it('never touches the drawing', () => {
    const c = { ...simple(['120', '300']), referenceImage: img };
    const after = { ...c, referenceImage: transformImage(img, 'flipH', 1.36) };
    expect(after.cells).toBe(c.cells);
  });
});

describe('the image turns with the whole chart (ED-10, owner decision)', () => {
  const aspect = 1;
  const host = { width: 30, height: 20 };
  it('rotating the chart moves the image centre to the matching place', () => {
    const r = transformImageWithChart(img, 'rotateCW', host.width, host.height, aspect);
    // Centre (12, 8) in a 30 x 20 chart goes to (20 - 8, 12) = (12, 12) in the 20 x 30 result.
    expect(centreOf(r, aspect)).toEqual({ x: 12, y: 12 });
    expect(r.rotation).toBe(90);
  });
  it('four quarter turns and double flips return the image exactly', () => {
    for (const t of ['rotateCW', 'rotateCCW'] as Transform[]) {
      let r = img;
      let w = host.width, h = host.height;
      for (let i = 0; i < 4; i++) { r = transformImageWithChart(r, t, w, h, aspect); [w, h] = [h, w]; }
      expect(r).toEqual({ ...img, rotation: 0, mirrored: false });
    }
    for (const t of ['flipH', 'flipV', 'rotate180'] as Transform[]) {
      const twice = transformImageWithChart(transformImageWithChart(img, t, 30, 20, aspect), t, 30, 20, aspect);
      expect(twice).toEqual({ ...img, rotation: 0, mirrored: false });
    }
  });
  it('transformChart carries the image along and stays valid', () => {
    const c = { ...simple(['120', '300']), referenceImage: img };
    const out = transformChart(c, 'flipH');
    expect(out.referenceImage?.mirrored).toBe(true);
    expect(valid(out)).toEqual([]);
    expect(transformChart({ ...c, referenceImage: null }, 'flipH').referenceImage).toBeNull();
  });
});

describe('adding and adjusting the image (REF-01 to REF-04)', () => {
  it('downscales the longest side to 2048 px', () => {
    expect(downscaledSize(4096, 1024)).toEqual({ width: 2048, height: 512 });
    expect(downscaledSize(1000, 3000)).toEqual({ width: 683, height: 2048 });
    expect(downscaledSize(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('a new image fits inside the chart, centred, at 40 % opacity', () => {
    const n = placeNewImage('b'.repeat(64), 200, 100, 20, 20, 1);
    expect(n.scale).toBe(0.1);
    expect(footprint(n, 1)).toEqual({ width: 20, height: 10 });
    expect([n.x, n.y]).toEqual([0, 5]);
    expect([n.opacity, n.visible]).toEqual([0.4, true]);
    // Tall cells (aspect 2 = cells twice as wide as tall): rows limit the size.
    const t = placeNewImage('b'.repeat(64), 100, 100, 20, 20, 2);
    expect(footprint(t, 2)).toEqual({ width: 10, height: 20 });
    expect(t.x).toBe(5);
  });

  it('scales around the centre within limits', () => {
    const s = scaleImageBy(img, 2, 1);
    expect(s.scale).toBe(1);
    expect(centreOf(s, 1)).toEqual(centreOf(img, 1));
    expect(clampScale(img, 1e-9)).toBe(1 / 40);
    expect(clampScale(img, 1e9)).toBe(100);
  });

  it('a touch grabs a corner handle, the inside, or nothing', () => {
    // img: 20 × 10 cells at (2, 3).
    expect(grabImage(img, { x: 2.3, y: 3.2 }, 1, 1)).toBe('scale');
    expect(grabImage(img, { x: 22, y: 13 }, 1, 1)).toBe('scale');
    expect(grabImage(img, { x: 10, y: 8 }, 1, 1)).toBe('move');
    expect(grabImage(img, { x: 30, y: 8 }, 1, 1)).toBeNull();
  });

  it('dragging a handle away from the centre enlarges the image', () => {
    const c = centreOf(img, 1); // (12, 8)
    const s = scaleByDrag(img, { x: 22, y: 8 }, { x: 32, y: 8 }, 1);
    expect(s.scale).toBeCloseTo(1);
    expect(centreOf(s, 1)).toEqual(c);
    expect(scaleByDrag(img, c, { x: 30, y: 30 }, 1)).toBe(img);
  });

  it('finds assets no chart uses any more', () => {
    const a = 'a'.repeat(64), b = 'b'.repeat(64);
    expect(unusedAssetIds([a, b], [{ referenceImage: img }, { referenceImage: null }])).toEqual([b]);
  });
});
