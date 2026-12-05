import { describe, expect, it } from 'vitest';
import { transformChart, transformGrid, transformObject, type Transform } from '../../../src/core/chart/transform';
import { NO_STITCH, TRANSPARENT } from '../../../src/core/model/constants';
import type { PlacedChart } from '../../../src/core/model/types';
import { uid } from '../../fixtures/example';
import { rowsOf } from './draw';
import { simple, valid } from './content';

const c = simple(['120', '300']); // 3 wide, 2 tall
const rows = (g: { width: number; height: number; cells: Uint8Array }) => rowsOf(g, g.cells);

describe('transforms (ED-10, D-12)', () => {
  it('rotate clockwise swaps width and height', () => {
    expect(rows(transformGrid(c, 'rotateCW'))).toEqual(['31', '02', '00']);
  });
  it('rotate counter-clockwise, 180, flips', () => {
    expect(rows(transformGrid(c, 'rotateCCW'))).toEqual(['00', '20', '13']);
    expect(rows(transformGrid(c, 'rotate180'))).toEqual(['003', '021']);
    expect(rows(transformGrid(c, 'flipH'))).toEqual(['021', '003']);
    expect(rows(transformGrid(c, 'flipV'))).toEqual(['300', '120']);
  });
  it('four quarter turns and double flips return the original', () => {
    for (const t of ['rotateCW', 'rotateCCW'] as Transform[]) {
      let g = { width: c.width, height: c.height, cells: c.cells };
      for (let i = 0; i < 4; i++) g = transformGrid(g, t);
      expect(g.cells).toEqual(c.cells);
    }
    for (const t of ['flipH', 'flipV', 'rotate180'] as Transform[]) {
      expect(transformGrid(transformGrid(c, t), t).cells).toEqual(c.cells);
    }
    expect(transformGrid(transformGrid(c, 'rotateCW'), 'rotateCCW').cells).toEqual(c.cells);
  });
  it('missing stitches move with their cells (NS-04)', () => {
    const s = simple(['10', '00']);
    s.cells[0] = NO_STITCH;
    expect(transformGrid(s, 'flipH').cells[1]).toBe(NO_STITCH);
  });
  it('a transformed chart is still valid', () => {
    expect(valid(transformChart(c, 'rotateCW'))).toEqual([]);
  });
});

describe('objects follow the chart (ED-10) and rotate around their centre (CMP-06)', () => {
  const obj: PlacedChart = {
    id: uid(1), name: 'o', x: 0, y: 0, width: 2, height: 1,
    cells: Uint8Array.from([1, TRANSPARENT]), visible: true, locked: false,
  };
  it('chart rotation moves the object rectangle', () => {
    const host = { ...simple(['000', '000']), objects: [obj] };
    const out = transformChart(host, 'rotateCW').objects[0]!;
    // Top-left 2x1 in a 3x2 host lands in the top-right column of the 2x3 result.
    expect([out.x, out.y, out.width, out.height]).toEqual([1, 0, 1, 2]);
    expect(Array.from(out.cells)).toEqual([1, TRANSPARENT]);
  });
  it('object rotation keeps its centre', () => {
    const o = { ...obj, x: 4, y: 4, width: 3, height: 1, cells: Uint8Array.from([1, 2, 3]) };
    const r = transformObject(o, 'rotateCW');
    expect([r.x, r.y, r.width, r.height]).toEqual([5, 3, 1, 3]);
    expect(Array.from(r.cells)).toEqual([1, 2, 3]);
  });
});
