import { describe, expect, it } from 'vitest';
import { fitWidthZoom, followRow, workingZoom, WORKING_MAX_ZOOM } from '../../../src/core/view/trackerView';
import { ZOOM_100 } from '../../../src/core/view/viewport';

const area = { left: 40, top: 20, right: 340, bottom: 620 }; // 300 × 600, margin 8 → 284 wide

describe('tracker view (KNT-04, KNT-05)', () => {
  it('whole view fits the width', () => {
    expect(fitWidthZoom(142, 1, area)).toBeCloseTo(2);
  });

  it('working view: at least 100 %, larger for narrow charts, capped', () => {
    expect(workingZoom(170, 1, area)).toBe(ZOOM_100);
    expect(workingZoom(10, 1, area)).toBeCloseTo(28.4);
    expect(workingZoom(2, 1, area)).toBe(WORKING_MAX_ZOOM);
  });

  it('centres the current row and a narrow chart', () => {
    const v = followRow({ zoom: 20, offsetX: 0, offsetY: 0 }, 1, { width: 10, height: 100 }, area, 40, null);
    expect(v.offsetY + 40.5 * 20).toBe(320); // row middle at the area middle
    expect(v.offsetX).toBe(40 + (300 - 200) / 2);
  });

  it('a tall chart never shows space below row 1 or above the last row; a short one is centred', () => {
    const v = { zoom: 20, offsetX: 0, offsetY: 0 };
    expect(followRow(v, 1, { width: 10, height: 100 }, area, 99, null).offsetY + 100 * 20).toBe(612);
    expect(followRow(v, 1, { width: 10, height: 100 }, area, 0, null).offsetY).toBe(28);
    expect(followRow(v, 1, { width: 10, height: 10 }, area, 0, null).offsetY).toBe(320 - 100);
  });

  it('wide chart: scrolls only when the unit is out of view, never past the edges', () => {
    const start = { zoom: 24, offsetX: 48, offsetY: 0 }; // chart left edge at the inner left
    // Unit at x 0–4 is visible: no move.
    expect(followRow(start, 1, { width: 170, height: 800 }, area, 400, { x0: 0, x1: 4 }).offsetX).toBe(48);
    // Unit at x 100–104 is far right: centred.
    const moved = followRow(start, 1, { width: 170, height: 800 }, area, 400, { x0: 100, x1: 104 });
    expect(moved.offsetX + 102.5 * 24).toBeCloseTo(190);
    // The last unit: the chart's right edge stays at the inner right.
    const end = followRow(start, 1, { width: 170, height: 800 }, area, 400, { x0: 165, x1: 169 });
    expect(end.offsetX + 170 * 24).toBe(332);
  });
});
