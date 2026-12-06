// Moving and arranging objects (plan §6.6, CMP-04 to CMP-09).
// Objects are kept bottom → top in `objects`. A locked object cannot be moved,
// transformed or painted; it can still be shown/hidden, renamed, reordered,
// unlocked, duplicated and deleted from the layer list.

import { MAX_OBJECTS, NO_STITCH, TRANSPARENT } from '../model/constants';
import type { PlacedChart, UUID } from '../model/types';
import type { ChartContent } from '../chart/edits';
import { fail, ok, type OpResult } from '../chart/result';
import { transformObject, type Transform } from '../chart/transform';
import { clampPosition, uniqueObjectName } from './insert';

type Host = ChartContent;

function update(host: Host, id: UUID, change: (o: PlacedChart) => PlacedChart | OpResult, allowLocked = false): OpResult {
  const i = host.objects.findIndex((o) => o.id === id);
  if (i < 0) return fail('unknownObject');
  const o = host.objects[i]!;
  if (o.locked && !allowLocked) return fail('objectLocked');
  const next = change(o);
  if ('ok' in next) return next;
  const objects = host.objects.slice();
  objects[i] = next;
  return ok({ ...host, objects });
}

/** CMP-04: moves an object to (x, y); at least one cell stays inside the chart. */
export function moveObject(host: Host, id: UUID, x: number, y: number): OpResult {
  return update(host, id, (o) => ({ ...o, ...clampPosition(x, y, o, host) }));
}

/** CMP-05: moves an object by whole cells. */
export function nudgeObject(host: Host, id: UUID, dx: number, dy: number): OpResult {
  const o = host.objects.find((p) => p.id === id);
  return o ? moveObject(host, id, o.x + dx, o.y + dy) : fail('unknownObject');
}

/** CMP-06: rotates or flips an object around its centre. */
export function transformObjectIn(host: Host, id: UUID, t: Transform): OpResult {
  return update(host, id, (o) => {
    const r = transformObject(o, t);
    return { ...r, ...clampPosition(r.x, r.y, r, host) };
  });
}

export function setObjectVisible(host: Host, id: UUID, visible: boolean): OpResult {
  return update(host, id, (o) => ({ ...o, visible }), true);
}

export function setObjectLocked(host: Host, id: UUID, locked: boolean): OpResult {
  return update(host, id, (o) => ({ ...o, locked }), true);
}

/** CMP-07: renames an object; names stay unique (owner: " (1)", " (2)"…). */
export function renameObject(host: Host, id: UUID, name: string): OpResult {
  const trimmed = name.trim();
  if (trimmed === '') return fail('notAllowed');
  const others = host.objects.filter((o) => o.id !== id);
  return update(host, id, (o) => ({ ...o, name: uniqueObjectName(trimmed, others) }), true);
}

export type StackMove = 'forward' | 'backward' | 'front' | 'back';

/** CMP-07: Bring forward / Send backward / To front / To back. */
export function restackObject(host: Host, id: UUID, move: StackMove): OpResult {
  const i = host.objects.findIndex((o) => o.id === id);
  if (i < 0) return fail('unknownObject');
  const last = host.objects.length - 1;
  const to = move === 'forward' ? Math.min(last, i + 1) : move === 'backward' ? Math.max(0, i - 1) : move === 'front' ? last : 0;
  return moveObjectToIndex(host, id, to);
}

/** CMP-07: drag reordering; index 0 is the bottom. */
export function moveObjectToIndex(host: Host, id: UUID, index: number): OpResult {
  const i = host.objects.findIndex((o) => o.id === id);
  if (i < 0) return fail('unknownObject');
  const objects = host.objects.slice();
  const [o] = objects.splice(i, 1);
  objects.splice(Math.min(objects.length, Math.max(0, index)), 0, o!);
  return ok({ ...host, objects });
}

/** Cells of a w × h box at (x, y) that lie inside the chart. */
function cellsInside(x: number, y: number, w: number, h: number, host: Host): number {
  const iw = Math.min(host.width, x + w) - Math.max(0, x);
  const ih = Math.min(host.height, y + h) - Math.max(0, y);
  return iw > 0 && ih > 0 ? iw * ih : 0;
}

/**
 * Where a duplicate goes (owner): beside the original — right, below, left or
 * above, the first that keeps the most of it inside the chart — never exactly
 * on top of it. Overlap is allowed only when nothing else fits.
 */
export function besidePosition(o: PlacedChart, host: Host): { x: number; y: number } {
  const candidates = [
    { x: o.x + o.width, y: o.y }, { x: o.x, y: o.y + o.height },
    { x: o.x - o.width, y: o.y }, { x: o.x, y: o.y - o.height },
    { x: o.x + 1, y: o.y }, { x: o.x, y: o.y + 1 }, { x: o.x - 1, y: o.y }, { x: o.x, y: o.y - 1 },
  ].map((p) => clampPosition(p.x, p.y, o, host)).filter((p) => p.x !== o.x || p.y !== o.y);
  let best: { x: number; y: number } | null = null, bestScore = -1;
  for (const p of candidates) {
    const overlap = Math.max(0, o.width - Math.abs(p.x - o.x)) * Math.max(0, o.height - Math.abs(p.y - o.y));
    // Most cells inside first, then least overlap with the original.
    const score = cellsInside(p.x, p.y, o.width, o.height, host) * (o.width * o.height + 1) - overlap;
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return best ?? { x: o.x, y: o.y };
}

/** CMP-07: a copy beside the original (owner), just above it in the stack. */
export function duplicateObject(host: Host, id: UUID, newId: UUID): OpResult {
  const i = host.objects.findIndex((o) => o.id === id);
  if (i < 0) return fail('unknownObject');
  if (host.objects.length >= MAX_OBJECTS) return fail('tooManyObjects');
  const o = host.objects[i]!;
  const copy: PlacedChart = {
    ...o, ...besidePosition(o, host), id: newId, name: uniqueObjectName(baseName(o.name), host.objects), cells: o.cells.slice(), locked: false,
  };
  const objects = host.objects.slice();
  objects.splice(i + 1, 0, copy);
  return ok({ ...host, objects });
}

export function deleteObject(host: Host, id: UUID): OpResult {
  if (!host.objects.some((o) => o.id === id)) return fail('unknownObject');
  return ok({ ...host, objects: host.objects.filter((o) => o.id !== id) });
}

/** "Heart (2)" → "Heart", so copies of copies are numbered from the same name. */
export function baseName(name: string): string {
  return name.replace(/ \(\d+\)$/, '');
}

export interface TileOptions {
  across: number;
  down: number;
  /** Empty cells between copies. */
  gapX: number;
  gapY: number;
}

/**
 * CMP-09: repeats an object `across` × `down` times (the original is the first);
 * copies are independent objects named with a number. Copies with no cell inside
 * the chart are skipped. `newId` is called once per copy.
 */
export function tileObject(host: Host, id: UUID, t: TileOptions, newId: () => UUID): OpResult {
  const i = host.objects.findIndex((o) => o.id === id);
  if (i < 0) return fail('unknownObject');
  const o = host.objects[i]!;
  if (!(t.across >= 1 && t.down >= 1 && t.gapX >= 0 && t.gapY >= 0)) return fail('outOfRange');
  const positions: { x: number; y: number }[] = [];
  for (let r = 0; r < t.down; r++) {
    for (let c = 0; c < t.across; c++) {
      if (r === 0 && c === 0) continue;
      const x = o.x + c * (o.width + t.gapX), y = o.y + r * (o.height + t.gapY);
      if (x + o.width <= 0 || y + o.height <= 0 || x >= host.width || y >= host.height) continue;
      positions.push({ x, y });
    }
  }
  if (host.objects.length + positions.length > MAX_OBJECTS) return fail('tooManyObjects');
  const copies: PlacedChart[] = [];
  const name = baseName(o.name);
  for (const p of positions) {
    copies.push({ ...o, ...p, id: newId(), name: uniqueObjectName(name, [...host.objects, ...copies]), cells: o.cells.slice(), locked: false });
  }
  const objects = host.objects.slice();
  objects.splice(i + 1, 0, ...copies);
  return ok({ ...host, objects });
}

/** CMP-04: the topmost visible object with a non-transparent cell at host cell (x, y). */
export function objectAt(host: Pick<Host, 'objects'>, x: number, y: number): PlacedChart | null {
  for (let k = host.objects.length - 1; k >= 0; k--) {
    const o = host.objects[k]!;
    if (!o.visible) continue;
    const ox = x - o.x, oy = y - o.y;
    if (ox < 0 || oy < 0 || ox >= o.width || oy >= o.height) continue;
    if (o.cells[oy * o.width + ox] !== TRANSPARENT) return o;
  }
  return null;
}

/**
 * The value an object cell gets from the pen (CMP-08, owner's rule): the host
 * background makes the cell transparent; missing stitches are never allowed in objects.
 */
export function objectPaintValue(host: Pick<Host, 'backgroundColorId'>, pen: number): number | null {
  if (pen === NO_STITCH) return null;
  return pen === host.backgroundColorId ? TRANSPARENT : pen;
}

/** CMP-08: replaces an object's cells (painting with the object as edit target). */
export function setObjectCells(host: Host, id: UUID, cells: Uint8Array): OpResult {
  return update(host, id, (o) => (cells.length === o.cells.length && !cells.includes(NO_STITCH) ? { ...o, cells } : fail('notAllowed')));
}
