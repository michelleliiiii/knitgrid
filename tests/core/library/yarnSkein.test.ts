import { describe, expect, it } from 'vitest';
import { validateYarn } from '../../../src/core/model/validate';
import { at, uid } from '../../fixtures/example';

describe('yarn validation: skein fields', () => {
  const y = { id: uid(1), createdAt: at(0), updatedAt: at(0), name: 'A', weight: 'sport', colors: [{ id: uid(1), hex: '#000000' }] };
  it('accepts none or all three', () => {
    expect(validateYarn(y)).toEqual([]);
    expect(validateYarn({ ...y, skeinLength: 380, skeinLengthUnit: 'm', skeinGrams: 100 })).toEqual([]);
  });
  it('rejects partial or bad values', () => {
    expect(validateYarn({ ...y, skeinLength: 380 })).toEqual([{ path: 'skeinLength', code: 'incomplete' }]);
    expect(validateYarn({ ...y, skeinLength: 0, skeinLengthUnit: 'ft', skeinGrams: 100 }).map((i) => i.code)).toEqual(['range', 'enum']);
  });
});
