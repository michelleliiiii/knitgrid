import { describe, expect, it } from 'vitest';
import { buttonFor, defaultPen, eyedropperPick, isValidPen, keepValidPen, paintsWithPen, paintValue } from '../../../src/core/chart/tools';
import { NO_STITCH } from '../../../src/core/model/constants';

const simple = { type: 'simple' as const, backgroundColorId: 0, palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#000000' }, { id: 2, hex: '#FF0000' }] };
const dk = { ...simple, type: 'double-knitting' as const, palette: simple.palette.slice(0, 2) };

describe('tool rules (D-05, NS-03)', () => {
  it('the background is a pen color (the eraser); Missing only in Simple charts', () => {
    expect(isValidPen(simple, 0)).toBe(true);
    expect(isValidPen(simple, 2)).toBe(true);
    expect(isValidPen(simple, NO_STITCH)).toBe(true);
    expect(isValidPen(dk, NO_STITCH)).toBe(false);
    expect(isValidPen(simple, 9)).toBe(false);
  });

  it('default and fallback pen', () => {
    expect(defaultPen(simple)).toBe(1);
    expect(keepValidPen(dk, NO_STITCH)).toBe(1);
    expect(keepValidPen(simple, 2)).toBe(2);
    expect(keepValidPen(simple, 0)).toBe(0);
  });

  it('every painting tool paints the pen value', () => {
    expect(paintValue(simple, 0)).toBe(0);
    expect(paintValue(simple, 2)).toBe(2);
    expect(paintValue(simple, NO_STITCH)).toBe(NO_STITCH);
    expect(paintValue(dk, NO_STITCH)).toBe(1);
  });

  it('eyedropper (ED-03, NS-03)', () => {
    expect(eyedropperPick(simple, 0)).toBe(0);
    expect(eyedropperPick(simple, 2)).toBe(2);
    expect(eyedropperPick(simple, NO_STITCH)).toBe(NO_STITCH);
    expect(eyedropperPick(dk, NO_STITCH)).toBeNull();
  });

  it('Fill and Pick share a tool bar button', () => {
    expect(buttonFor('eyedropper')).toBe('fill');
    expect(buttonFor('mirror')).toBe('mirror');
    expect(paintsWithPen('insert')).toBe(true);
    expect(paintsWithPen('transform')).toBe(false);
  });
});
