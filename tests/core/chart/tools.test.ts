import { describe, expect, it } from 'vitest';
import { defaultPen, eyedropperPick, isValidPen, keepValidPen, paintValue } from '../../../src/core/chart/tools';
import { NO_STITCH } from '../../../src/core/model/constants';

const simple = { type: 'simple' as const, backgroundColorId: 0, palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#000000' }, { id: 2, hex: '#FF0000' }] };
const dk = { ...simple, type: 'double-knitting' as const, palette: simple.palette.slice(0, 2) };

describe('tool rules (D-05, NS-03)', () => {
  it('the background is never a pen color; Missing only in Simple charts', () => {
    expect(isValidPen(simple, 0)).toBe(false);
    expect(isValidPen(simple, 2)).toBe(true);
    expect(isValidPen(simple, NO_STITCH)).toBe(true);
    expect(isValidPen(dk, NO_STITCH)).toBe(false);
    expect(isValidPen(simple, 9)).toBe(false);
  });

  it('default and fallback pen', () => {
    expect(defaultPen(simple)).toBe(1);
    expect(keepValidPen(dk, NO_STITCH)).toBe(1);
    expect(keepValidPen(simple, 2)).toBe(2);
  });

  it('eraser paints the background; others paint the pen', () => {
    expect(paintValue(simple, 'eraser', 2)).toBe(0);
    expect(paintValue(simple, 'pen', 2)).toBe(2);
    expect(paintValue(simple, 'fill', NO_STITCH)).toBe(NO_STITCH);
    expect(paintValue(dk, 'shape', NO_STITCH)).toBe(1);
  });

  it('eyedropper (ED-03, NS-03)', () => {
    expect(eyedropperPick(simple, 0)).toEqual({ tool: 'eraser' });
    expect(eyedropperPick(simple, 2)).toEqual({ tool: 'pen', pen: 2 });
    expect(eyedropperPick(simple, NO_STITCH)).toEqual({ tool: 'pen', pen: NO_STITCH });
  });
});
