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
import { moveObject, objectAt } from '../../core/compose/arrange';
import { flatten } from '../../core/compose/flatten';
import { fillIndices } from '../../core/chart/fill';
import type { Point } from '../../core/chart/geometry';
import { NO_MIRROR, draggedAxis, expanderFor, nearestAxis, type MirrorAxes } from '../../core/chart/mirror';
import { pointsToIndices, shapeCells } from '../../core/chart/shapes';
import { StrokeBuilder } from '../../core/chart/stroke';
import { eyedropperPick, paintValue } from '../../core/chart/tools';
import { cellAspect } from '../../core/gauge/aspect';
import { useEditor } from '../../state/editorStore';
import { useTools } from '../../state/toolStore';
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
  /** Shows base cells being edited, with the inserted charts still on top (CMP-13). */
  const show = (c: Chart, cells: Uint8Array, changed?: ArrayLike<number>) => {
    if (c.objects.some((o) => o.visible)) controls()?.showCells(flatten({ ...c, cells }));
    else controls()?.showCells(cells, changed);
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
    shapeIdx = pointsToIndices(c, shapeCells(t.insert, false, shapeStart, to), expand());
    const preview = c.cells.slice();
    const v = paintValue(c, t.pen);
    for (const i of shapeIdx) preview[i] = v;
    show(c, preview);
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
      if (t.tool === 'pen') {
        stroke = new StrokeBuilder(c, c.cells, paintValue(c, t.pen), t.brush, expand());
        show(c, stroke.cells, stroke.moveTo(cell));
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
        shapeStart = cell;
        shapePreview(cell);
      } else if (t.tool === 'eyedropper') {
        picked = cell.x >= 0 && cell.y >= 0 && cell.x < c.width && cell.y < c.height ? c.cells[cell.y * c.width + cell.x]! : null;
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
      if (stroke) show(c, stroke.cells, stroke.moveTo(cell));
      else if (shapeStart) shapePreview(cell);
      else if (t.tool === 'eyedropper') {
        picked = cell.x >= 0 && cell.y >= 0 && cell.x < c.width && cell.y < c.height ? c.cells[cell.y * c.width + cell.x]! : null;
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
      if (stroke) {
        const diff = stroke.finish();
        const cells = stroke.cells;
        stroke = null;
        if (isEmptyDiff(diff)) controls()?.restore();
        else editor.commit({ kind: 'cells', diff }, { ...c, cells });
      } else if (shapeStart) {
        shapePreview(cell);
        shapeStart = null;
        const diff = diffFromWrites(c.cells, shapeIdx, paintValue(c, t.pen));
        if (isEmptyDiff(diff)) controls()?.restore();
        else editor.perform({ kind: 'cells', diff });
      } else if (t.tool === 'fill') {
        const v = paintValue(c, t.pen);
        const idx = fillIndices(c, c.cells, cell, v, expand());
        if (idx.length) editor.perform({ kind: 'cells', diff: diffFromWrites(c.cells, idx, v) });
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
