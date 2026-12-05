import { describe, expect, it } from 'vitest';
import { weightFromSkein, yardsPer100g } from '../../../src/core/library/yarnWeight';
import { validateYarn } from '../../../src/core/model/validate';
import { at, uid } from '../../fixtures/example';

describe('yarn weight from the label (owner table)', () => {
  it('converts metres to yards per 100 g', () => {
    expect(yardsPer100g(380, 'm', 100)).toBeCloseTo(415.6, 1);
    expect(yardsPer100g(200, 'yd', 50)).toBe(400);
  });

  // Middle of each range in the table, in yards per 100 g.
  it.each([
    [760, 'lace'],
    [505, 'fingering'],
    [380, 'sport'],
    [295, 'dk'],
    [240, 'worsted'],
    [205, 'aran'],
    [131, 'bulky'],
    [115, 'super-bulky'],
  ] as const)('%i yd / 100 g -> %s', (yd, code) => {
    expect(weightFromSkein(yd, 'yd', 100)).toBe(code);
  });

  it('handles gaps and edges of the table', () => {
    expect(weightFromSkein(900, 'yd', 100)).toBe('lace');
    expect(weightFromSkein(600, 'yd', 100)).toBe('fingering'); // gap 574-656, nearer fingering
    expect(weightFromSkein(437, 'yd', 100)).toBe('fingering');
    expect(weightFromSkein(436, 'yd', 100)).toBe('sport');
    expect(weightFromSkein(160, 'yd', 100)).toBe('bulky'); // gap 142-200, nearer bulky
    expect(weightFromSkein(50, 'yd', 100)).toBe('super-bulky');
  });

  it('works with metres and other ball sizes', () => {
    expect(weightFromSkein(380, 'm', 100)).toBe('sport');
    expect(weightFromSkein(210, 'm', 50)).toBe('fingering'); // 459 yd / 100 g
    expect(weightFromSkein(110, 'm', 50)).toBe('worsted'); // 220 m / 100 g = 241 yd
    expect(weightFromSkein(100, 'm', 50)).toBe('aran'); // 200 m / 100 g = 219 yd
  });

  it('returns null for unusable numbers', () => {
    expect(weightFromSkein(0, 'm', 100)).toBeNull();
    expect(weightFromSkein(380, 'm', 0)).toBeNull();
    expect(weightFromSkein(NaN, 'm', 100)).toBeNull();
  });
});

describe('yarn validation: skein fields', () => {
  const y = { id: uid(1), createdAt: at(0), updatedAt: at(0), name: 'A', weight: 'sport', colorHex: '#000000' };
  it('accepts none or all three', () => {
    expect(validateYarn(y)).toEqual([]);
    expect(validateYarn({ ...y, skeinLength: 380, skeinLengthUnit: 'm', skeinGrams: 100 })).toEqual([]);
  });
  it('rejects partial or bad values', () => {
    expect(validateYarn({ ...y, skeinLength: 380 })).toEqual([{ path: 'skeinLength', code: 'incomplete' }]);
    expect(validateYarn({ ...y, skeinLength: 0, skeinLengthUnit: 'ft', skeinGrams: 100 }).map((i) => i.code)).toEqual(['range', 'enum']);
  });
});
