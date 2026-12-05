import { describe, expect, it } from 'vitest';
import { brushCells, clampBrush, lineCells } from '../../../src/core/chart/geometry';
import { StrokeBuilder } from '../../../src/core/chart/stroke';
import { mirrorPoints } from '../../../src/core/chart/mirror';
import { picture, rowsOf } from './draw';

const size = { width: 7, height: 5 };

describe('lines (ED-01: no gaps between pointer samples)', () => {
  it('connects points with no gaps, both ends included', () => {
    expect(picture(size, lineCells({ x: 0, y: 0 }, { x: 6, y: 2 }))).toEqual([
      '##.....',
      '..###..',
      '.....##',
      '.......',
      '.......',
    ]);
  });
  it('is the same backwards and handles single points', () => {
    const a = { x: 1, y: 4 }, b = { x: 5, y: 0 };
    expect(new Set(lineCells(a, b).map((p) => `${p.x},${p.y}`))).toEqual(new Set(lineCells(b, a).map((p) => `${p.x},${p.y}`)));
    expect(lineCells(a, a)).toEqual([a]);
  });
});

describe('brush (ED-01: square 1 to 9)', () => {
  it('odd sizes are centred, even sizes extend right and down', () => {
    expect(picture(size, brushCells({ x: 3, y: 2 }, 3))).toEqual(['.......', '..###..', '..###..', '..###..', '.......']);
    expect(picture(size, brushCells({ x: 3, y: 2 }, 2))).toEqual(['.......', '.......', '...##..', '...##..', '.......']);
    expect(brushCells({ x: 0, y: 0 }, 1)).toEqual([{ x: 0, y: 0 }]);
  });
  it('clamps to 1..9', () => {
    expect(clampBrush(0)).toBe(1);
    expect(clampBrush(12)).toBe(9);
  });
});

describe('StrokeBuilder (one stroke = one undo step)', () => {
  it('paints live into a copy and returns only changed cells', () => {
    const src = new Uint8Array(35);
    src[3] = 1;
    const s = new StrokeBuilder(size, src, 1);
    s.moveTo({ x: 0, y: 0 });
    s.moveTo({ x: 6, y: 0 }); // drag across the top row
    expect(rowsOf(size, s.cells)[0]).toBe('1111111');
    expect(src[0]).toBe(0); // chart cells untouched
    const d = s.finish();
    expect(Array.from(d.indices)).toEqual([0, 1, 2, 4, 5, 6]); // cell 3 already had the value
  });

  it('clips at the chart edge and supports mirror expansion', () => {
    const s = new StrokeBuilder(size, new Uint8Array(35), 2, 1, (p) => mirrorPoints({ x2: 7, y2: null }, p));
    s.moveTo({ x: 0, y: 4 });
    expect(rowsOf(size, s.cells)[4]).toBe('2000002');
    const edge = new StrokeBuilder(size, new Uint8Array(35), 1, 3);
    edge.moveTo({ x: 0, y: 0 });
    expect(rowsOf(size, edge.cells).slice(0, 2)).toEqual(['1100000', '1100000']);
  });

  it('finishing an untouched stroke gives an empty diff', () => {
    const s = new StrokeBuilder(size, new Uint8Array(35).fill(1), 1);
    s.moveTo({ x: 2, y: 2 });
    expect(s.finish().indices.length).toBe(0);
  });
});
