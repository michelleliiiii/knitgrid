// Turns touches on the canvas (in chart cells) into chart edits for the active
// tool (ED-01 to ED-05, NS-03). One stroke, fill or shape = one undo step.
// Strokes and shape previews are shown live without touching the chart; a
// stroke cancelled by a second finger is dropped (plan §7.4).

import { applyDiff, diffFromWrites, isEmptyDiff } from '../../core/chart/edits';
import { clipRect, moveSelectionDiff, type Rect } from '../../core/chart/selection';
import { boxFrom } from '../../core/chart/shapes';
import { useSelection } from '../../state/selectionStore';
import { fillIndices } from '../../core/chart/fill';
import type { Point } from '../../core/chart/geometry';
import { NO_MIRROR, expanderFor, type MirrorAxes } from '../../core/chart/mirror';
import { pointsToIndices, shapeCells, squareFrom } from '../../core/chart/shapes';
import { StrokeBuilder } from '../../core/chart/stroke';
import { eyedropperPick, paintValue } from '../../core/chart/tools';
import { useEditor } from '../../state/editorStore';
import { useTools } from '../../state/toolStore';
import type { CanvasControls, CellTool } from '../canvas/ChartCanvas';

export function createCellTool(controls: () => CanvasControls | null, mirror: () => MirrorAxes = () => NO_MIRROR): CellTool {
  let stroke: StrokeBuilder | null = null;
  let shapeStart: Point | null = null;
  let shapeIdx: number[] = [];
  let picked: number | null = null;
  // Select tool (ED-07): drawing a new rectangle, or moving the selected cells.
  let selStart: Point | null = null;
  let moveFrom: { cell: Point; rect: Rect } | null = null;
  let moveDiff: ReturnType<typeof moveSelectionDiff> | null = null;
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
    const end = t.shapeSquare ? squareFrom(shapeStart, to) : to;
    shapeIdx = pointsToIndices(c, shapeCells(t.shape, t.shapeFilled, shapeStart, end), expand());
    const preview = c.cells.slice();
    const v = paintValue(c, 'shape', t.pen);
    for (const i of shapeIdx) preview[i] = v;
    controls()?.showCells(preview);
  };

  return {
    start(cell) {
      const c = chart();
      if (!c) return;
      const t = useTools.getState();
      if (t.tool === 'select') {
        const rect = useSelection.getState().rect;
        if (rect && inside(rect, cell)) { moveFrom = { cell, rect }; moveDiff = null; }
        else { selStart = cell; useSelection.getState().setRect(clipRect(c, boxFrom(cell, cell))); }
        return;
      }
      if (t.tool === 'pen' || t.tool === 'eraser') {
        stroke = new StrokeBuilder(c, c.cells, paintValue(c, t.tool, t.pen), t.brush, expand());
        controls()?.showCells(stroke.cells, stroke.moveTo(cell));
      } else if (t.tool === 'shape') {
        shapeStart = cell;
        shapePreview(cell);
      } else if (t.tool === 'eyedropper') {
        picked = cell.x >= 0 && cell.y >= 0 && cell.x < c.width && cell.y < c.height ? c.cells[cell.y * c.width + cell.x]! : null;
      }
    },

    move(cell) {
      const c = chart();
      if (!c) return;
      const t = useTools.getState();
      if (selStart) { useSelection.getState().setRect(clipRect(c, boxFrom(selStart, cell))); return; }
      if (moveFrom) { moveTo(cell); return; }
      if (stroke) controls()?.showCells(stroke.cells, stroke.moveTo(cell));
      else if (shapeStart) shapePreview(cell);
      else if (t.tool === 'eyedropper') {
        picked = cell.x >= 0 && cell.y >= 0 && cell.x < c.width && cell.y < c.height ? c.cells[cell.y * c.width + cell.x]! : null;
      }
    },

    end(cell) {
      const c = chart();
      if (!c) return;
      const t = useTools.getState();
      const editor = useEditor.getState();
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
        const diff = diffFromWrites(c.cells, shapeIdx, paintValue(c, 'shape', t.pen));
        if (isEmptyDiff(diff)) controls()?.restore();
        else editor.perform({ kind: 'cells', diff });
      } else if (t.tool === 'fill') {
        const v = paintValue(c, 'fill', t.pen);
        const idx = fillIndices(c, c.cells, cell, v, expand());
        if (idx.length) editor.perform({ kind: 'cells', diff: diffFromWrites(c.cells, idx, v) });
      } else if (t.tool === 'eyedropper' && picked !== null) {
        const r = eyedropperPick(c, picked);
        useTools.setState({ tool: r.tool, ...(r.pen !== undefined ? { pen: r.pen } : {}) });
        picked = null;
      }
    },

    cancel() {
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
export const editorCellTool: CellTool = createCellTool(() => editorCanvas.current, () => useTools.getState().mirror);
