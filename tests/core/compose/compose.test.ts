import { describe, expect, it } from 'vitest';
import type { ChartContent } from '../../../src/core/chart/edits';
import type { OpResult } from '../../../src/core/chart/result';
import {
  baseName, besidePosition, deleteObject, duplicateObject, moveObject, moveObjectToIndex, nudgeObject, objectAt,
  objectPaintValue, renameObject, restackObject, setObjectCells, setObjectLocked, setObjectVisible,
  tileObject, transformObjectIn,
} from '../../../src/core/compose/arrange';
import { conflictCells, flatten, mergeDown, mergeObject, nextConflict } from '../../../src/core/compose/flatten';
import {
  addSourceColors, gaugeDifference, insertBlocker, insertChart, matchColors, needsGaugeWarning,
  type SourceChart, uniqueObjectName,
} from '../../../src/core/compose/insert';
import { MAX_OBJECTS, NO_STITCH, TRANSPARENT } from '../../../src/core/model/constants';
import type { PlacedChart } from '../../../src/core/model/types';
import { uid } from '../../fixtures/example';
import { cellsFrom, rowsOf } from '../chart/draw';
import { simple, valid } from '../chart/content';

const T = TRANSPARENT;
const content = (r: OpResult): ChartContent => { if (!r.ok) throw new Error(r.error); return r.content; };

/** A 3 × 2 source with background 0, colors 1 (#2F8FD8) and 2 (#D96C4F). */
function source(over: Partial<SourceChart> = {}): SourceChart {
  const c = simple(['120', '020']);
  return { id: uid(900), name: 'Heart', type: c.type, width: c.width, height: c.height, gauge: c.gauge, palette: c.palette, backgroundColorId: 0, cells: c.cells, ...over };
}

/** An object from digit rows where '.' is transparent. */
function obj(n: number, x: number, y: number, rows: string[], over: Partial<PlacedChart> = {}): PlacedChart {
  const cells = Uint8Array.from(rows.join('').split('').map((ch) => (ch === '.' ? T : Number(ch))));
  return { id: uid(n), name: `O${n}`, x, y, width: rows[0]!.length, height: rows.length, cells, visible: true, locked: false, ...over };
}

const objRows = (o: PlacedChart) => rowsOf(o, o.cells).map((r) => r.replaceAll('255', '.'));
const host = (rows: string[], objects: PlacedChart[] = []): ChartContent => ({ ...simple(rows), objects });

describe('insert chart (CMP-01, CMP-02, NS-07)', () => {
  const h = host(['00000', '00000', '00000', '00000']);
  const mapping = new Map([[1, 1], [2, 2]]);

  it('copies the source at the centre, background becomes transparent', () => {
    const r = content(insertChart(h, source(), { id: uid(1), centre: { x: 2.5, y: 2 }, mapping }));
    const o = r.objects[0]!;
    expect(o).toMatchObject({ id: uid(1), name: 'Heart', x: 1, y: 1, width: 3, height: 2, visible: true, locked: false, sourceChartId: uid(900) });
    expect(objRows(o)).toEqual(['12.', '.2.']);
    expect(valid(r)).toEqual([]);
  });

  it('the same chart can be inserted again; copies are numbered', () => {
    let r = h;
    for (let i = 1; i <= 3; i++) r = content(insertChart(r, source(), { id: uid(i), centre: { x: 2, y: 2 }, mapping }));
    expect(r.objects.map((o) => o.name)).toEqual(['Heart', 'Heart (1)', 'Heart (2)']);
    expect(uniqueObjectName('Heart', [{ name: 'Heart' }, { name: 'Heart (2)' }])).toBe('Heart (1)');
  });

  it('refuses charts with missing stitches (D-35) and more than 200 objects', () => {
    const missing = source({ cells: cellsFrom(['120', '020']).map((v, i) => (i === 2 ? NO_STITCH : v)) });
    expect(insertBlocker(h, missing)).toBe('hasMissingStitches');
    expect(insertChart(h, missing, { id: uid(1), centre: { x: 0, y: 0 }, mapping })).toEqual({ ok: false, error: 'hasMissingStitches' });
    const full = { ...h, objects: Array.from({ length: MAX_OBJECTS }, (_, i) => obj(i + 1, 0, 0, ['1'])) };
    expect(insertBlocker(full, source())).toBe('tooManyObjects');
    expect(insertBlocker(h, source())).toBeNull();
  });

  it('a host with missing cells can receive objects', () => {
    const shaped = { ...h, cells: h.cells.map((v, i) => (i === 0 ? NO_STITCH : v)) };
    expect(insertChart(shaped, source(), { id: uid(1), centre: { x: 2, y: 2 }, mapping }).ok).toBe(true);
  });

  it('needs a mapping for every used color, to host colors', () => {
    expect(insertChart(h, source(), { id: uid(1), centre: { x: 2, y: 2 }, mapping: new Map([[1, 1]]) }))
      .toEqual({ ok: false, error: 'invalidMapping' });
    expect(insertChart(h, source(), { id: uid(1), centre: { x: 2, y: 2 }, mapping: new Map([[1, 1], [2, 9]]) }))
      .toEqual({ ok: false, error: 'invalidMapping' });
  });

  it('keeps at least one cell inside when the centre is far outside', () => {
    const o = content(insertChart(h, source(), { id: uid(1), centre: { x: -50, y: 99 }, mapping })).objects[0]!;
    expect({ x: o.x, y: o.y }).toEqual({ x: -2, y: 3 });
  });
});

describe('color matching (CMP-02, D-28)', () => {
  it('matches by yarn link first, then by hex (any case); unused colors are ignored', () => {
    const s = source({ palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2f8fd8' }, { id: 2, hex: '#123456', yarnId: uid(50) }, { id: 3, hex: '#ABCDEF' }] });
    const h = { ...host(['00']), palette: [{ id: 0, hex: '#000000' }, { id: 5, hex: '#2F8FD8' }, { id: 7, hex: '#999999', yarnId: uid(50) }] };
    const m = matchColors(s, h);
    expect([...m.matched]).toEqual([[1, 5], [2, 7]]);
    expect(m.unmatched).toEqual([]);
  });

  it('Simple host adds unmatched colors (up to 64)', () => {
    const s = source({ palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8' }, { id: 2, hex: '#00FF00', name: 'Green' }] });
    const h = host(['000']);
    const m = matchColors(s, h);
    expect(m.unmatched.map((c) => c.hex)).toEqual(['#00FF00']);
    const r = addSourceColors(h, m);
    if (!r.ok) throw new Error(r.error);
    expect(r.content.palette.at(-1)).toEqual({ id: 4, hex: '#00FF00', name: 'Green' });
    expect([...r.mapping]).toEqual([[1, 1], [2, 4]]);
    const full = { ...h, palette: Array.from({ length: 64 }, (_, i) => ({ id: i, hex: `#0000${i.toString(16).padStart(2, '0')}` })) };
    expect(addSourceColors(full, m)).toEqual({ ok: false, error: 'paletteFull' });
  });

  it('Double-knitting host cannot add colors: the user maps them', () => {
    const dk = { ...host(['00']), type: 'double-knitting' as const, palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#000000' }] };
    const m = matchColors(source(), dk);
    expect(m.unmatched.length).toBe(2);
    expect(addSourceColors(dk, m)).toEqual({ ok: false, error: 'doubleKnittingFixedPalette' });
    const r = insertChart(dk, source(), { id: uid(1), centre: { x: 1, y: 0 }, mapping: new Map([[1, 1], [2, 0]]) });
    expect(objRows(content(r).objects[0]!)).toEqual(['10.', '.0.']);
  });
});

describe('gauge warning (CMP-03)', () => {
  const h = host(['0']);
  it('warns above 5 % difference only', () => {
    const g = (s: number, r: number) => source({ gauge: { stitchesPer10cm: s, rowsPer10cm: r } });
    const hg = { ...h, gauge: { stitchesPer10cm: 20, rowsPer10cm: 20 } };
    expect(gaugeDifference(g(20, 20), hg)).toBe(0);
    expect(needsGaugeWarning(g(20, 21), hg)).toBe(false); // exactly 5 %
    expect(needsGaugeWarning(g(20, 21.2), hg)).toBe(true);
    expect(needsGaugeWarning(g(20, 18.8), hg)).toBe(true);
  });
});

describe('moving and arranging (CMP-04 to CMP-07)', () => {
  const h = host(['0000', '0000', '0000'], [obj(1, 0, 0, ['12', '.2']), obj(2, 2, 1, ['3'])]);

  it('moves with at least one cell inside the chart', () => {
    expect(content(moveObject(h, uid(1), 3, 2)).objects[0]).toMatchObject({ x: 3, y: 2 });
    expect(content(moveObject(h, uid(1), 10, -10)).objects[0]).toMatchObject({ x: 3, y: -1 });
    expect(content(moveObject(h, uid(1), -10, 10)).objects[0]).toMatchObject({ x: -1, y: 2 });
    expect(content(nudgeObject(h, uid(1), 1, 1)).objects[0]).toMatchObject({ x: 1, y: 1 });
    expect(moveObject(h, uid(99), 0, 0)).toEqual({ ok: false, error: 'unknownObject' });
  });

  it('locked objects cannot move, transform or be painted, but can be unlocked and hidden', () => {
    const l = content(setObjectLocked(h, uid(1), true));
    expect(moveObject(l, uid(1), 1, 1)).toEqual({ ok: false, error: 'objectLocked' });
    expect(transformObjectIn(l, uid(1), 'rotateCW')).toEqual({ ok: false, error: 'objectLocked' });
    expect(setObjectCells(l, uid(1), new Uint8Array(4))).toEqual({ ok: false, error: 'objectLocked' });
    expect(content(setObjectVisible(l, uid(1), false)).objects[0]!.visible).toBe(false);
    expect(content(setObjectLocked(l, uid(1), false)).objects[0]!.locked).toBe(false);
  });

  it('rotates and flips around the centre (CMP-06)', () => {
    const r = content(transformObjectIn(h, uid(1), 'rotateCW')).objects[0]!;
    expect(objRows(r)).toEqual(['.1', '22']);
    const f = content(transformObjectIn(h, uid(1), 'flipH')).objects[0]!;
    expect(objRows(f)).toEqual(['21', '2.']);
  });

  it('restacks (CMP-07)', () => {
    const three = { ...h, objects: [...h.objects, obj(3, 0, 0, ['1'])] };
    const ids = (r: OpResult) => content(r).objects.map((o) => o.id);
    expect(ids(restackObject(three, uid(1), 'forward'))).toEqual([uid(2), uid(1), uid(3)]);
    expect(ids(restackObject(three, uid(1), 'front'))).toEqual([uid(2), uid(3), uid(1)]);
    expect(ids(restackObject(three, uid(3), 'backward'))).toEqual([uid(1), uid(3), uid(2)]);
    expect(ids(restackObject(three, uid(3), 'back'))).toEqual([uid(3), uid(1), uid(2)]);
    expect(ids(moveObjectToIndex(three, uid(1), 9))).toEqual([uid(2), uid(3), uid(1)]);
  });

  it('renames with unique names, duplicates above the original, deletes', () => {
    expect(content(renameObject(h, uid(2), 'O1')).objects[1]!.name).toBe('O1 (1)');
    expect(content(renameObject(h, uid(1), '  O1 ')).objects[0]!.name).toBe('O1');
    expect(renameObject(h, uid(1), ' ')).toEqual({ ok: false, error: 'notAllowed' });
    const d = content(duplicateObject(h, uid(1), uid(7)));
    expect(d.objects.map((o) => o.id)).toEqual([uid(1), uid(7), uid(2)]);
    expect(d.objects[1]).toMatchObject({ name: 'O1 (1)', x: 2, y: 0 }); // beside, to the right
    expect(d.objects[1]!.cells).not.toBe(d.objects[0]!.cells);
    expect(content(deleteObject(h, uid(1))).objects.map((o) => o.id)).toEqual([uid(2)]);
    expect(baseName('Heart (12)')).toBe('Heart');
  });

  it('duplicates go beside the original, never exactly on top (owner)', () => {
    const at = (o: PlacedChart, w: number, hgt: number) =>
      besidePosition(o, host(Array(hgt).fill('0'.repeat(w))));
    expect(at(obj(1, 0, 0, ['11', '11']), 6, 6)).toEqual({ x: 2, y: 0 }); // right
    expect(at(obj(1, 4, 0, ['11', '11']), 6, 6)).toEqual({ x: 4, y: 2 }); // right edge → below
    expect(at(obj(1, 4, 4, ['11', '11']), 6, 6)).toEqual({ x: 2, y: 4 }); // corner → left
    expect(at(obj(1, 0, 0, ['111', '111']), 4, 4)).toEqual({ x: 0, y: 2 }); // most cells inside: below (3 × 2) beats right (1 × 2)
    expect(at(obj(1, 0, 0, ['1111', '1111']), 4, 2)).not.toEqual({ x: 0, y: 0 }); // no room: overlaps, but moved
  });

  it('tap picks the topmost visible object with a colored cell there', () => {
    expect(objectAt(h, 2, 1)?.id).toBe(uid(2));
    expect(objectAt(h, 0, 0)?.id).toBe(uid(1));
    expect(objectAt(h, 0, 1)).toBeNull(); // transparent cell
    expect(objectAt(content(setObjectVisible(h, uid(2), false)), 2, 1)).toBeNull();
  });

  it('painting an object with the background makes it transparent (owner rule)', () => {
    expect(objectPaintValue(h, 0)).toBe(T);
    expect(objectPaintValue(h, 2)).toBe(2);
    expect(objectPaintValue(h, NO_STITCH)).toBeNull();
    expect(setObjectCells(h, uid(2), Uint8Array.of(NO_STITCH))).toEqual({ ok: false, error: 'notAllowed' });
    expect(content(setObjectCells(h, uid(2), Uint8Array.of(T))).objects[1]!.cells).toEqual(Uint8Array.of(T));
  });
});

describe('tile (CMP-09)', () => {
  const h = host(['00000000', '00000000', '00000000', '00000000'], [obj(1, 0, 0, ['1'], { name: 'Dot' })]);
  let n = 100;
  const newId = () => uid(++n);

  it('makes across × down copies with a gap, numbered, right above the original', () => {
    const r = content(tileObject(h, uid(1), { across: 3, down: 2, gapX: 1, gapY: 2 }, newId));
    expect(r.objects.map((o) => [o.name, o.x, o.y])).toEqual([
      ['Dot', 0, 0], ['Dot (1)', 2, 0], ['Dot (2)', 4, 0], ['Dot (3)', 0, 3], ['Dot (4)', 2, 3], ['Dot (5)', 4, 3],
    ]);
    expect(new Set(r.objects.map((o) => o.id)).size).toBe(6);
  });

  it('skips copies wholly outside, refuses more than 200 objects', () => {
    expect(content(tileObject(h, uid(1), { across: 20, down: 1, gapX: 0, gapY: 0 }, newId)).objects.length).toBe(8);
    expect(tileObject(h, uid(1), { across: 8, down: 4, gapX: 0, gapY: 0 }, newId).ok).toBe(true);
    const many = { ...host(Array(20).fill('0'.repeat(20))), objects: [obj(1, 0, 0, ['1'])] };
    expect(tileObject(many, uid(1), { across: 20, down: 11, gapX: 0, gapY: 0 }, newId)).toEqual({ ok: false, error: 'tooManyObjects' });
    expect(tileObject(h, uid(1), { across: 0, down: 1, gapX: 0, gapY: 0 }, newId)).toEqual({ ok: false, error: 'outOfRange' });
  });
});

describe('flatten, conflicts, merge (CMP-10 to CMP-12, A-18)', () => {
  const base = host(['000', '000', '000']);
  base.cells[8] = NO_STITCH; // bottom-right is missing
  const a = obj(1, 0, 0, ['11', '11']);
  const b = obj(2, 1, 1, ['22', '2.']);
  const hidden = obj(3, 0, 2, ['333'], { visible: false });
  const h = { ...base, objects: [a, b, hidden] };

  it('topmost visible wins, clipped, missing base cells stay missing', () => {
    expect(rowsOf(h, flatten(h)).map((r) => r.replace('254', 'x'))).toEqual(['110', '122', '02x']);
    expect(flatten(base)).toBe(base.cells);
  });

  it('conflicts only between objects with different colors; same color is fine', () => {
    expect([...conflictCells(h)]).toEqual([4]);
    const same = { ...h, objects: [a, obj(2, 1, 1, ['11'])] };
    expect([...conflictCells(same)]).toEqual([]);
    const overMissing = { ...base, objects: [obj(1, 2, 2, ['1']), obj(2, 2, 2, ['2'])] };
    expect([...conflictCells(overMissing)]).toEqual([]);
    expect(nextConflict(Uint32Array.of(2, 5, 9), null)).toBe(2);
    expect(nextConflict(Uint32Array.of(2, 5, 9), 5)).toBe(9);
    expect(nextConflict(Uint32Array.of(2, 5, 9), 9)).toBe(2);
    expect(nextConflict(new Uint32Array(0), 3)).toBeNull();
  });

  it('merge down bakes visible objects and keeps hidden ones (one state edit)', () => {
    const r = content(mergeDown(h));
    expect(r.cells).toEqual(flatten(h));
    expect(r.objects.map((o) => o.id)).toEqual([uid(3)]);
    expect(valid(r)).toEqual([]);
    expect(mergeDown(base)).toEqual({ ok: false, error: 'notAllowed' });
  });

  it('merge selected bakes only that object', () => {
    const r = content(mergeObject(h, uid(2)));
    expect(rowsOf(r, r.cells).map((x) => x.replace('254', 'x'))).toEqual(['000', '022', '02x']);
    expect(r.objects.map((o) => o.id)).toEqual([uid(1), uid(3)]);
  });
});
