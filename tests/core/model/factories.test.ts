import { describe, expect, it } from 'vitest';
import { NO_STITCH, SCHEMA_VERSION } from '../../../src/core/model/constants';
import { createChart, createCounterProject, InvalidEntityError } from '../../../src/core/model/factories';
import { validateKnitProject } from '../../../src/core/model/validate';
import { ID, NOW } from '../../fixtures/example';

const base = {
  name: 'Scarf', type: 'double-knitting' as const, width: 170, height: 800,
  gauge: { stitchesPer10cm: 22, rowsPer10cm: 30 },
  palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8' }],
  backgroundColorId: 1,
};

describe('createChart (CR-03)', () => {
  it('fills every cell with the background color and applies defaults', () => {
    const c = createChart({ id: ID.a, now: NOW }, base);
    expect(c.cells.length).toBe(170 * 800);
    expect(c.cells.every((v) => v === 1)).toBe(true);
    expect(c).toMatchObject({
      id: ID.a, createdAt: NOW, updatedAt: NOW, schemaVersion: SCHEMA_VERSION, folderId: null,
      startSide: 'right', guideInterval: 5, referenceImage: null, objects: [],
    });
    expect(c.cells.includes(NO_STITCH)).toBe(false);
  });

  it('copies the palette so later edits do not leak back', () => {
    const palette = base.palette.map((p) => ({ ...p }));
    const c = createChart({ id: ID.a, now: NOW }, { ...base, palette });
    palette[0]!.hex = '#000000';
    expect(c.palette[0]!.hex).toBe('#FFFFFF');
  });

  it('throws on invalid input', () => {
    expect(() => createChart({ id: ID.a, now: NOW }, { ...base, width: 501 })).toThrow(InvalidEntityError);
    expect(() => createChart({ id: ID.a, now: NOW }, { ...base, backgroundColorId: 3 })).toThrow(/backgroundNotInPalette/);
  });
});

describe('createCounterProject (D-23)', () => {
  it('starts at row 1 with no chart', () => {
    const p = createCounterProject({ id: ID.a, now: NOW }, { name: 'Hat', totalRows: 120 });
    expect(p).toMatchObject({ chart: null, currentRow: 1, completedUnits: [], unitSize: 5, totalRows: 120, viewMode: 'working' });
    expect(validateKnitProject(p)).toEqual([]);
    expect('totalRows' in createCounterProject({ id: ID.a, now: NOW }, { name: 'x' })).toBe(false);
  });
});
