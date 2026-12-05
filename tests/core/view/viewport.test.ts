import { describe, expect, it } from 'vitest';
import {
  actualSize, cellToScreen, fitViewport, keepOnScreen, MAX_ZOOM, MIN_ZOOM, pan, screenToCell, visibleCells, zoomAt,
  zoomPercent, ZOOM_100,
} from '../../../src/core/view/viewport';

const v = { zoom: 10, offsetX: 100, offsetY: 50 };

describe('viewport (plan §4.5, ED-16)', () => {
  it('hit test uses rectangular cells', () => {
    // aspect 1.5: cells 15 wide, 10 tall.
    expect(screenToCell(v, 1.5, 100, 50)).toEqual({ x: 0, y: 0 });
    expect(screenToCell(v, 1.5, 114.9, 59.9)).toEqual({ x: 0, y: 0 });
    expect(screenToCell(v, 1.5, 115, 60)).toEqual({ x: 1, y: 1 });
    expect(screenToCell(v, 1.5, 99, 49)).toEqual({ x: -1, y: -1 });
    expect(cellToScreen(v, 1.5, 2, 3)).toEqual({ x: 130, y: 80 });
  });

  it('zooming keeps the point under the fingers fixed', () => {
    const before = screenToCell(v, 1.5, 200, 120);
    const z = zoomAt(v, 2.5, 200, 120);
    expect(z.zoom).toBe(25);
    // The same chart point is still under (200, 120).
    const chartX = (200 - v.offsetX) / (v.zoom * 1.5);
    expect((200 - z.offsetX) / (z.zoom * 1.5)).toBeCloseTo(chartX);
    expect(screenToCell(z, 1.5, 200, 120)).toEqual(before);
  });

  it('zoom is clamped', () => {
    expect(zoomAt(v, 1000, 0, 0).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(v, 0.0001, 0, 0).zoom).toBe(MIN_ZOOM);
  });

  it('fit centres the whole chart', () => {
    const f = fitViewport(170, 800, 1.36, 375, 600, 0);
    expect(f.zoom).toBeCloseTo(0.75);
    expect(f.offsetY).toBeCloseTo(0);
    expect(f.offsetX).toBeCloseTo((375 - 170 * 0.75 * 1.36) / 2);
    const small = fitViewport(15, 15, 1, 375, 600, 16);
    expect(small.zoom).toBeCloseTo((375 - 32) / 15);
  });

  it('100 % is a 24 px tall cell', () => {
    expect(actualSize(v, 400, 400).zoom).toBe(ZOOM_100);
    expect(zoomPercent({ ...v, zoom: 36 })).toBe(150);
  });

  it('pan moves the chart', () => {
    expect(pan(v, -20, 5)).toEqual({ zoom: 10, offsetX: 80, offsetY: 55 });
  });

  it('visible cells for culling, clipped to the chart', () => {
    expect(visibleCells({ zoom: 10, offsetX: -55, offsetY: 0 }, 1, 100, 30, 170, 800)).toEqual({ x0: 5, y0: 0, x1: 15, y1: 2 });
    expect(visibleCells({ zoom: 10, offsetX: 5000, offsetY: 0 }, 1, 100, 30, 170, 800)).toBeNull();
  });

  it('the chart cannot be panned out of sight', () => {
    const lost = keepOnScreen({ zoom: 10, offsetX: 9999, offsetY: -9999 }, 1, 15, 15, 375, 600);
    expect(lost.offsetX).toBe(375 - 48);
    expect(lost.offsetY).toBe(48 - 150);
  });
});

describe('guide lines thin out when zoomed out', async () => {
  const { visibleGuideInterval } = await import('../../../src/core/view/viewport');
  it('keeps the chart interval when lines are far enough apart', () => {
    expect(visibleGuideInterval(5, 10)).toBe(5);
  });
  it('uses multiples of the interval when cells are tiny', () => {
    expect(visibleGuideInterval(5, 2)).toBe(10); // 5 x 2 px = 10 px is too close; 20 px is fine
    expect(visibleGuideInterval(5, 0.75)).toBe(25);
    expect(visibleGuideInterval(6, 0.1)).toBe(300);
  });
});
