// Turns touches on the canvas (in chart cells) into chart edits for the active
// tool (ED-01 to ED-08, NS-03). The Mirror tool drags the mirror axes. One stroke, fill or shape = one undo step.
// Strokes and shape previews are shown live without touching the chart; a
// stroke cancelled by a second finger is dropped (plan §7.4).

import { applyDiff, diffFromWrites, isEmptyDiff } from '../../core/chart/edits';
import { clipRect, moveSelectionDiff, type Rect } from '../../core/chart/selection';
import { boxFrom } from '../../core/chart/shapes';
import { useSelection } from '../../state/selectionStore';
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
    controls()?.showCells(applyDiff(c.cells, moveDiff, 'redo'));
    sel.setRect({ ...moveFrom.rect, x: moveFrom.rect.x + dx, y: moveFrom.rect.y + dy });
  };

  const chart = () => useEditor.getState().chart;
  const expand = () => expanderFor(mirror());

  const shapePreview = (to: Point) => {
    const c = chart();
    if (!c || !shapeStart) return;
    const t = useTools.getState();
    shapeIdx = pointsToIndices(c, shapeCells(t.shape, false, shapeStart, to), expand());
    const preview = c.cells.slice();
    const v = paintValue(c, t.pen);
    for (const i of shapeIdx) preview[i] = v;
    controls()?.showCells(preview);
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
        controls()?.showCells(stroke.cells, stroke.moveTo(cell));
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
      if (selStart) { useSelection.getState().setRect(clipRect(c, boxFrom(selStart, cell))); return; }
      if (moveFrom) { moveTo(cell); return; }
      if (stroke) controls()?.showCells(stroke.cells, stroke.moveTo(cell));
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
