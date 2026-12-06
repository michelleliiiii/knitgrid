// Turns touches on the canvas (in chart cells) into chart edits for the active
// tool (ED-01 to ED-08, NS-03). The Mirror tool drags the mirror axes; Insert →
// Image moves and scales the reference image (REF-03); Insert → Chart picks and
// drags inserted charts (CMP-04). One stroke, fill, shape or drag = one undo step.
// Strokes and shape previews are shown live without touching the chart; a
// stroke cancelled by a second finger is dropped (plan §7.4).

import { applyDiff, contentOf, diffFromWrites, isEmptyDiff, stateEdit } from '../../core/chart/edits';
import { grabImage, moveImage, scaleByDrag, type ImageGrab } from '../../core/chart/referenceImage';
import type { Chart, PlacedChart, ReferenceImage } from '../../core/model/types';
import { clipRect, moveSelectionDiff, type Rect } from '../../core/chart/selection';
import { boxFrom } from '../../core/chart/shapes';
import { useSelection } from '../../state/selectionStore';
import { moveObject, objectAt, objectPaintValue, setObjectCells } from '../../core/compose/arrange';
import type { Size } from '../../core/chart/geometry';
import { NO_STITCH, TRANSPARENT } from '../../core/model/constants';
import { flatten } from '../../core/compose/flatten';
import { fillIndices } from '../../core/chart/fill';
import type { Point } from '../../core/chart/geometry';
import { NO_MIRROR, draggedAxis, expanderFor, nearestAxis, type MirrorAxes } from '../../core/chart/mirror';
import { pointsToIndices, shapeCells } from '../../core/chart/shapes';
import { StrokeBuilder } from '../../core/chart/stroke';
import { eyedropperPick, paintValue } from '../../core/chart/tools';
import { cellAspect } from '../../core/gauge/aspect';
import { useEditor } from '../../state/editorStore';
import { editTargetObject, useTools } from '../../state/toolStore';
import type { CanvasControls, CellTool, ExactPoint } from '../canvas/ChartCanvas';

export function createCellTool(
  controls: () => CanvasControls | null,
  mirror: () => MirrorAxes = () => NO_MIRROR,
  aspect: () => number = () => 1,
): CellTool {
  let stroke: StrokeBuilder | null = null;
  let shapeStart: Point | null = null;
  let shapeIdx: number[] = [];
  let picked: number | null = null;
  // Select tool (ED-07): drawing a new rectangle, or moving the selected cells.
  let selStart: Point | null = null;
  let moveFrom: { cell: Point; rect: Rect } | null = null;
  let moveDiff: ReturnType<typeof moveSelectionDiff> | null = null;
  // Mirror tool: the axis being dragged, where it started and where the finger started.
  // Insert → Image: what was grabbed, the image as it was, where the finger started, the image now.
  let imageDrag: { grab: ImageGrab; start: ReferenceImage; at: ExactPoint; now: ReferenceImage } | null = null;
  const dragImage = (p: ExactPoint) => {
    if (!imageDrag) return;
    const { grab, start, at } = imageDrag;
    imageDrag.now = grab === 'move' ? moveImage(start, p.x - at.x, p.y - at.y) : scaleByDrag(start, at, p, aspect());
    controls()?.previewImage(imageDrag.now);
  };
  let axisDrag: { axis: 'x2' | 'y2'; from: number; at: ExactPoint } | null = null;
  const dragAxis = (p: ExactPoint) => {
    const c = chart();
    if (!c || !axisDrag) return;
    const t = useTools.getState();
    const v = axisDrag.axis === 'x2'
      ? draggedAxis(axisDrag.from, p.x - axisDrag.at.x, c.width)
      : draggedAxis(axisDrag.from, p.y - axisDrag.at.y, c.height);
    if (t.mirror[axisDrag.axis] !== v) t.setMirror({ ...t.mirror, [axisDrag.axis]: v });
  };
  const inside = (r: Rect, p: Point) => p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;
  const moveTo = (cell: Point) => {
    const c = chart();
    if (!c || !moveFrom) return;
    const dx = cell.x - moveFrom.cell.x, dy = cell.y - moveFrom.cell.y;
    const sel = useSelection.getState();
    moveDiff = moveSelectionDiff(c, c.cells, moveFrom.rect, dx, dy, { background: c.backgroundColorId, transparentBackground: sel.transparent });
    show(c, applyDiff(c.cells, moveDiff, 'redo'));
    sel.setRect({ ...moveFrom.rect, x: moveFrom.rect.x + dx, y: moveFrom.rect.y + dy });
  };

  const chart = () => useEditor.getState().chart;
  /** Eyedropper: the target's cell (a see-through object cell picks the background). */
  const pickAt = (c: Chart, cell: Point): number | null => {
    const tg = target(c);
    if (!tg) return null;
    const p = local(tg, cell);
    if (p.x < 0 || p.y < 0 || p.x >= tg.size.width || p.y >= tg.size.height) return null;
    const v = tg.cells[p.y * tg.size.width + p.x]!;
    return v === TRANSPARENT ? c.backgroundColorId : v;
  };
  /** Shows base cells being edited, with the inserted charts still on top (CMP-13). */
  const show = (c: Chart, cells: Uint8Array, changed?: ArrayLike<number>) => {
    if (!c.objects.some((o) => o.visible)) { controls()?.showCells(cells, changed); return; }
    if (!changed) { controls()?.showCells(flatten({ ...c, cells })); return; }
    // Fast path for strokes (170 × 800 with many objects): only the changed cells,
    // each shown as the object on top of it, or the new base value.
    const cover = coverOf(c);
    const out = displayed(c);
    for (let k = 0; k < changed.length; k++) {
      const i = changed[k]!;
      out[i] = cells[i] === NO_STITCH || cover[i] === TRANSPARENT ? cells[i]! : cover[i]!;
    }
    controls()?.showCells(out, changed);
  };
  /** Per chart: what the visible objects paint at each cell (TRANSPARENT = nothing), and a display buffer. */
  let coverCache: { chart: Chart; cover: Uint8Array; out: Uint8Array } | null = null;
  const ensureCover = (c: Chart) => {
    if (coverCache?.chart !== c) {
      const cover = flatten({ ...c, cells: new Uint8Array(c.cells.length).fill(TRANSPARENT) });
      coverCache = { chart: c, cover, out: flatten(c).slice() };
    }
    return coverCache;
  };
  const coverOf = (c: Chart) => ensureCover(c).cover;
  const displayed = (c: Chart) => ensureCover(c).out;
  /**
   * What painting acts on (CMP-08): the chart's own cells, or the chosen inserted
   * chart's cells (painting the background color there makes cells see-through;
   * no mirror drawing on objects).
   */
  interface Target { size: Size; cells: Uint8Array; ox: number; oy: number; value: number | null; expand: (p: Point) => Point[]; object: PlacedChart | null }
  const target = (c: Chart): Target | null => {
    const t = useTools.getState();
    const o = editTargetObject(c.objects, t);
    const pen = paintValue(c, t.pen);
    if (!o) return { size: c, cells: c.cells, ox: 0, oy: 0, value: pen, expand: expand(), object: null };
    if (o.locked) return null;
    return { size: o, cells: o.cells, ox: o.x, oy: o.y, value: objectPaintValue(c, pen), expand: (q) => [q], object: o };
  };
  let tgt: Target | null = null;
  const local = (tg: Target, p: Point): Point => ({ x: p.x - tg.ox, y: p.y - tg.oy });
  /** Shows the target's cells being edited, the rest of the chart as it is. */
  const showTarget = (c: Chart, tg: Target, cells: Uint8Array, changed?: ArrayLike<number>) => {
    if (!tg.object) { show(c, cells, changed); return; }
    const id = tg.object.id;
    controls()?.showCells(flatten({ ...c, objects: c.objects.map((o) => (o.id === id ? { ...o, cells, visible: true } : o)) }));
  };
  /** Commits a change of the target's cells as one undo step. */
  const commitTarget = (c: Chart, tg: Target, diff: ReturnType<typeof diffFromWrites>, after?: Uint8Array) => {
    const editor = useEditor.getState();
    if (isEmptyDiff(diff)) { controls()?.restore(); return; }
    if (!tg.object) {
      if (after) editor.commit({ kind: 'cells', diff }, { ...c, cells: after });
      else editor.perform({ kind: 'cells', diff });
      return;
    }
    const r = setObjectCells(c, tg.object.id, after ?? applyDiff(tg.cells, diff, 'redo'));
    if (r.ok) editor.perform(stateEdit(c, r.content));
    else controls()?.restore();
  };
  // Insert → Chart: the object being dragged, where the finger started, where it is now.
  let objectDrag: { object: PlacedChart; at: Point; x: number; y: number } | null = null;
  const dragObject = (cell: Point) => {
    const c = chart();
    if (!c || !objectDrag) return;
    const r = moveObject(c, objectDrag.object.id, objectDrag.object.x + cell.x - objectDrag.at.x, objectDrag.object.y + cell.y - objectDrag.at.y);
    if (!r.ok) return;
    const moved = r.content.objects.find((o) => o.id === objectDrag!.object.id)!;
    if (moved.x === objectDrag.x && moved.y === objectDrag.y) return;
    objectDrag.x = moved.x; objectDrag.y = moved.y;
    controls()?.showCells(flatten(r.content));
    controls()?.previewObjectFrame(moved);
  };
  const expand = () => expanderFor(mirror());

  const shapePreview = (to: Point) => {
    const c = chart();
    if (!c || !shapeStart) return;
    const t = useTools.getState();
    if (t.insert === 'image' || t.insert === 'chart') return;
    if (!tgt || tgt.value === null) return;
    shapeIdx = pointsToIndices(tgt.size, shapeCells(t.insert, false, local(tgt, shapeStart), local(tgt, to)), tgt.expand);
    const preview = tgt.cells.slice();
    for (const i of shapeIdx) preview[i] = tgt.value;
    showTarget(c, tgt, preview);
  };

  return {
    start(cell, exact) {
      const c = chart();
      if (!c) return;
      const t = useTools.getState();
      if (t.tool === 'mirror') {
        const axis = nearestAxis(t.mirror, exact, aspect());
        const from = axis ? t.mirror[axis] : null;
        axisDrag = axis && from !== null ? { axis, from, at: exact } : null;
        return;
      }
      if (t.tool === 'select') {
        const rect = useSelection.getState().rect;
        if (rect && inside(rect, cell)) { moveFrom = { cell, rect }; moveDiff = null; }
        else { selStart = cell; useSelection.getState().setRect(clipRect(c, boxFrom(cell, cell))); }
        return;
      }
      tgt = target(c);
      // Insert → Chart → Modify: one finger paints the chosen inserted chart (owner).
      if (t.tool === 'pen' || (t.tool === 'insert' && t.insert === 'chart' && tgt?.object)) {
        if (!tgt || tgt.value === null) return;
        stroke = new StrokeBuilder(tgt.size, tgt.cells, tgt.value, t.brush, tgt.expand);
        showTarget(c, tgt, stroke.cells, stroke.moveTo(local(tgt, cell)));
      } else if (t.tool === 'insert' && t.insert === 'chart') {
        // Tap picks the topmost inserted chart there (CMP-04); a tap inside the
        // chosen one's frame keeps it (its see-through cells too).
        const active = c.objects.find((o) => o.id === t.activeObjectId);
        const inFrame = active && cell.x >= active.x && cell.y >= active.y && cell.x < active.x + active.width && cell.y < active.y + active.height;
        const hit = objectAt(c, cell.x, cell.y) ?? (inFrame ? active : null);
        if (hit && hit.id !== t.activeObjectId) t.setActiveObject(hit.id);
        objectDrag = hit && !hit.locked ? { object: hit, at: cell, x: hit.x, y: hit.y } : null;
      } else if (t.tool === 'insert' && t.insert === 'image') {
        const img = c.referenceImage;
        // Handles: about 22 px on screen whatever the zoom.
        const grab = img && img.visible ? grabImage(img, exact, aspect(), 22 / (controls()?.cellPixels() ?? 24)) : null;
        imageDrag = img && grab ? { grab, start: img, at: exact, now: img } : null;
      } else if (t.tool === 'insert') {
        if (!tgt || tgt.value === null) return;
        shapeStart = cell;
        shapePreview(cell);
      } else if (t.tool === 'eyedropper') {
        picked = pickAt(c, cell);
      }
    },

    move(cell, exact) {
      const c = chart();
      if (!c) return;
      const t = useTools.getState();
      if (axisDrag) { dragAxis(exact); return; }
      if (imageDrag) { dragImage(exact); return; }
      if (objectDrag) { dragObject(cell); return; }
      if (selStart) { useSelection.getState().setRect(clipRect(c, boxFrom(selStart, cell))); return; }
      if (moveFrom) { moveTo(cell); return; }
      if (stroke && tgt) showTarget(c, tgt, stroke.cells, stroke.moveTo(local(tgt, cell)));
      else if (shapeStart) shapePreview(cell);
      else if (t.tool === 'eyedropper') {
        picked = pickAt(c, cell);
      }
    },

    end(cell, exact) {
      const c = chart();
      if (!c) return;
      const t = useTools.getState();
      const editor = useEditor.getState();
      if (axisDrag) { dragAxis(exact); axisDrag = null; return; }
      if (imageDrag) {
        dragImage(exact);
        const { start, now } = imageDrag;
        imageDrag = null;
        // One drag = one undo step (REF-03); the cells are not touched.
        if (now !== start && c.referenceImage === start) editor.perform(stateEdit(c, { ...contentOf(c), referenceImage: now }));
        controls()?.previewImage(null);
        return;
      }
      if (objectDrag) {
        dragObject(cell);
        const { object, x, y } = objectDrag;
        objectDrag = null;
        controls()?.previewObjectFrame(null);
        const r = moveObject(c, object.id, x, y);
        if (r.ok && (x !== object.x || y !== object.y)) editor.perform(stateEdit(c, r.content));
        else controls()?.restore();
        return;
      }
      if (selStart) { useSelection.getState().setRect(clipRect(c, boxFrom(selStart, cell))); selStart = null; return; }
      if (moveFrom) {
        moveTo(cell);
        const diff = moveDiff;
        moveFrom = null;
        moveDiff = null;
        const moved = useSelection.getState().rect;
        useSelection.getState().setRect(moved ? clipRect(c, moved) : null);
        if (diff && !isEmptyDiff(diff)) editor.perform({ kind: 'cells', diff });
        else controls()?.restore();
        return;
      }
      if (stroke && tgt) {
        const diff = stroke.finish();
        const cells = stroke.cells;
        stroke = null;
        commitTarget(c, tgt, diff, cells);
      } else if (shapeStart && tgt && tgt.value !== null) {
        shapePreview(cell);
        shapeStart = null;
        commitTarget(c, tgt, diffFromWrites(tgt.cells, shapeIdx, tgt.value));
      } else if (t.tool === 'fill') {
        const tg = target(c);
        if (!tg || tg.value === null) return;
        const idx = fillIndices(tg.size, tg.cells, local(tg, cell), tg.value, tg.expand);
        if (idx.length) commitTarget(c, tg, diffFromWrites(tg.cells, idx, tg.value));
      } else if (t.tool === 'eyedropper' && picked !== null) {
        const pen = eyedropperPick(c, picked);
        useTools.setState({ tool: 'pen', ...(pen !== null ? { pen } : {}) });
        picked = null;
      }
    },

    cancel() {
      if (objectDrag) { objectDrag = null; controls()?.previewObjectFrame(null); controls()?.restore(); }
      if (imageDrag) { imageDrag = null; controls()?.previewImage(null); }
      if (axisDrag) { useTools.getState().setMirror({ ...useTools.getState().mirror, [axisDrag.axis]: axisDrag.from }); axisDrag = null; }
      if (moveFrom) { useSelection.getState().setRect(moveFrom.rect); controls()?.restore(); }
      selStart = null;
      moveFrom = null;
      moveDiff = null;
      if (stroke || shapeStart) controls()?.restore();
      stroke = null;
      shapeStart = null;
      picked = null;
      tgt = null;
    },
  };
}

/** The open editor's canvas (only one editor is open at a time). */
export const editorCanvas: { current: CanvasControls | null } = { current: null };

/** The tool controller for the open editor. */
export const editorCellTool: CellTool = createCellTool(
  () => editorCanvas.current,
  () => useTools.getState().mirror,
  () => { const c = useEditor.getState().chart; return c ? cellAspect(c.gauge) : 1; },
);
