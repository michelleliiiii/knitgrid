import { describe, expect, it } from 'vitest';
import {
  addColor, changeBackground, editColor, isColorUsed, missingToBackgroundDiff, nextColorId, removeColor,
  replaceColorDiff, swapDoubleKnittingColors, usedColorIds,
} from '../../../src/core/chart/palette';
import { needsDoubleKnittingMapping, suggestDoubleKnittingPlan, toDoubleKnitting, toSimple } from '../../../src/core/chart/chartType';
import { applyDiff, type ChartContent } from '../../../src/core/chart/edits';
import type { OpResult } from '../../../src/core/chart/result';
import { NO_STITCH, TRANSPARENT } from '../../../src/core/model/constants';
import { uid } from '../../fixtures/example';
import { rowsOf } from './draw';
import { simple, valid } from './content';

const ok = (r: OpResult): ChartContent => {
  if (!r.ok) throw new Error(r.error);
  return r.content;
};
const rows = (c: ChartContent) => rowsOf(c, c.cells);
const c = simple(['0110', '0220', '0000']); // colors 1 and 2 used, 3 unused

describe('palette rules (§5.4, ED-14)', () => {
  it('adds colors with the next free id; refuses duplicates (any case) and bad hex', () => {
    const r = ok(addColor(c, '#00ff00'));
    expect(r.palette.at(-1)).toEqual({ id: 4, hex: '#00FF00' });
    expect(addColor(c, '#2f8fd8')).toEqual({ ok: false, error: 'duplicateHex' });
    expect(addColor(c, 'green')).toEqual({ ok: false, error: 'invalidHex' });
    expect(nextColorId([{ id: 0, hex: '#000000' }, { id: 2, hex: '#111111' }])).toBe(1);
  });

  it('refuses more than 64 colors', () => {
    let x = c;
    for (let i = 4; i < 64; i++) x = ok(addColor(x, `#0000${i.toString(16).padStart(2, '0')}`));
    expect(x.palette).toHaveLength(64);
    expect(addColor(x, '#123456')).toEqual({ ok: false, error: 'paletteFull' });
  });

  it('removing: unused colors go; used colors need a replacement; never the background', () => {
    expect(ok(removeColor(c, 3)).palette.map((p) => p.id)).toEqual([0, 1, 2]);
    expect(removeColor(c, 2)).toEqual({ ok: false, error: 'needsReplacement' });
    const r = ok(removeColor(c, 2, 1));
    expect(rows(r)).toEqual(['0110', '0110', '0000']);
    expect(removeColor(c, 0, 1)).toEqual({ ok: false, error: 'isBackground' });
    expect(valid(r)).toEqual([]);
  });

  it('removing also maps object cells, keeping transparency', () => {
    const withObj = {
      ...c,
      objects: [{ id: uid(1), name: 'o', x: 0, y: 0, width: 2, height: 1, cells: Uint8Array.from([2, TRANSPARENT]), visible: true, locked: false }],
    };
    expect(Array.from(ok(removeColor(withObj, 2, 3)).objects[0]!.cells)).toEqual([3, TRANSPARENT]);
  });

  it('editing a hex keeps its cells; collisions refused', () => {
    const r = ok(editColor(c, 1, '#abcdef'));
    expect(r.palette[1]).toEqual({ id: 1, hex: '#ABCDEF' });
    expect(r.cells).toEqual(c.cells);
    expect(editColor(c, 1, '#d96c4f')).toEqual({ ok: false, error: 'duplicateHex' });
  });

  it('background changes only to an unused color; old background cells convert', () => {
    expect(changeBackground(c, 1)).toEqual({ ok: false, error: 'backgroundInUse' });
    const r = ok(changeBackground(c, 3));
    expect(r.backgroundColorId).toBe(3);
    expect(rows(r)).toEqual(['3113', '3223', '3333']);
    expect(valid(r)).toEqual([]);
  });

  it('used colors', () => {
    expect(usedColorIds(c)).toEqual([0, 1, 2]);
    expect(isColorUsed(c, 3)).toBe(false);
  });
});

describe('replace color (ED-09)', () => {
  it('replaces every cell of A with B, also to and from the background', () => {
    expect(rows({ ...c, cells: applyDiff(c.cells, replaceColorDiff(c, 1, 2)!, 'redo') })).toEqual(['0220', '0220', '0000']);
    expect(rows({ ...c, cells: applyDiff(c.cells, replaceColorDiff(c, 0, 3)!, 'redo') })).toEqual(['3113', '3223', '3333']);
    expect(replaceColorDiff(c, 1, 1)!.indices.length).toBe(0);
    expect(replaceColorDiff(c, 1, 9)).toBeNull();
  });
  it('uses Missing only in Simple charts (NS-04)', () => {
    expect(replaceColorDiff(c, 2, NO_STITCH)!.indices.length).toBe(2);
    expect(replaceColorDiff({ ...c, type: 'double-knitting' }, 2, NO_STITCH)).toBeNull();
  });
  it('converts missing stitches to background', () => {
    const m = { ...c, cells: c.cells.slice() };
    m.cells[0] = NO_STITCH;
    expect(applyDiff(m.cells, missingToBackgroundDiff(m), 'redo')[0]).toBe(0);
  });
});

describe('double knitting switch (D-06, ED-15, NS-05)', () => {
  it('two-color charts switch directly; Simple always allowed', () => {
    const two = { ...simple(['01']), palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#000000' }] };
    expect(ok(toDoubleKnitting(two)).type).toBe('double-knitting');
    expect(toSimple(ok(toDoubleKnitting(two))).type).toBe('simple');
    expect(needsDoubleKnittingMapping(two)).toBe(false);
  });

  it('more colors: keep two (with the background) and map the others', () => {
    expect(needsDoubleKnittingMapping(c)).toBe(true);
    expect(toDoubleKnitting(c)).toEqual({ ok: false, error: 'invalidMapping' });
    const r = ok(toDoubleKnitting(c, { keep: [0, 1], map: { 2: 1 }, convertMissing: false }));
    expect(r.palette.map((p) => p.id)).toEqual([0, 1]);
    expect(rows(r)).toEqual(['0110', '0110', '0000']);
    expect(valid({ ...r })).toEqual([]);
  });

  it('refuses plans that drop the background or leave a used color unmapped', () => {
    expect(toDoubleKnitting(c, { keep: [1, 2], map: {}, convertMissing: false })).toEqual({ ok: false, error: 'invalidMapping' });
    expect(toDoubleKnitting(c, { keep: [0, 1], map: {}, convertMissing: false })).toEqual({ ok: false, error: 'invalidMapping' });
    expect(toDoubleKnitting(c, { keep: [0, 1], map: { 2: 3 }, convertMissing: false })).toEqual({ ok: false, error: 'invalidMapping' });
  });

  it('missing stitches: refused unless converted to background (A-19)', () => {
    const m = { ...c, cells: c.cells.slice() };
    m.cells[11] = NO_STITCH;
    const plan = { keep: [0, 1] as [number, number], map: { 2: 1 }, convertMissing: false };
    expect(toDoubleKnitting(m, plan)).toEqual({ ok: false, error: 'missingInDoubleKnitting' });
    const r = ok(toDoubleKnitting(m, { ...plan, convertMissing: true }));
    expect(r.cells.includes(NO_STITCH)).toBe(false);
  });

  it('suggests keeping the background and the most used other color', () => {
    expect(suggestDoubleKnittingPlan(simple(['0122', '0200']))).toEqual({ keep: [0, 2], map: { 1: 2, 3: 2 }, convertMissing: false });
  });

  it('swap colors inverts a double-knitting chart', () => {
    const dk = { ...simple(['01', '10']), type: 'double-knitting' as const, palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#000000' }] };
    const swapped = ok(swapDoubleKnittingColors(dk));
    expect(rows(swapped)).toEqual(['10', '01']);
    // The background moves to the other color as well (owner 2026-12-11).
    expect(dk.backgroundColorId).toBe(0);
    expect(swapped.backgroundColorId).toBe(1);
    expect(ok(swapDoubleKnittingColors(swapped)).backgroundColorId).toBe(0);
    expect(swapDoubleKnittingColors(c)).toEqual({ ok: false, error: 'notAllowed' });
  });
});
