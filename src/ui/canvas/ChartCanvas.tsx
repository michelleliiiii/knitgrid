import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import {
  actualSize, cellSize, fitViewport, keepOnScreen, screenToCell, zoomAt, zoomPercent, ZOOM_100, type Viewport,
} from '../../core/view/viewport';
import type { ReferenceImage } from '../../core/model/types';
import { attachGestures } from './gestures';
import { cachedImage } from './imageCache';
import { ChartRenderer, LEFT_BAND, TOP_BAND, type RenderChart } from './renderer';

export interface CanvasControls {
  /** Shows cells that differ from the chart (live stroke or shape preview). */
  showCells(cells: Uint8Array, changed?: ArrayLike<number>): void;
  /** Shows the chart's own cells again (after a cancelled stroke). */
  restore(): void;
  fit(): void;
  actual(): void;
  zoomIn(): void;
  zoomOut(): void;
  /** Shows the reference image at another place while it is being adjusted; null = the chart's own. */
  previewImage(img: ReferenceImage | null): void;
  /** Width of one cell on screen, in CSS px. */
  cellPixels(): number;
  /** The cell at the middle of the visible chart area (CMP-01: inserted charts go there). */
  viewCentre(): ExactPoint;
  /** Shows the selected object's frame at another place while it is dragged; null = the prop's. */
  previewObjectFrame(rect: Rect | null): void;
  /** Centres the view on a cell and marks it (CMP-10 "Next conflict"). */
  focusCell(cell: { x: number; y: number }): void;
}

interface Rect { x: number; y: number; width: number; height: number }

interface Props {
  chart: RenderChart;
  aspect: number;
  guideThickness: number;
  /** The cell last touched (storage coordinates), or null. */
  onCell(cell: { x: number; y: number } | null): void;
  /** The active tool, in chart cells (may be outside the chart). Without it, a touch only selects a cell. */
  tool?: CellTool | undefined;
  onZoom(percent: number): void;
  label: string;
  selection?: { x: number; y: number; width: number; height: number } | null | undefined;
  mirror?: { x2: number | null; y2: number | null } | undefined;
  mirrorActive?: boolean | undefined;
  /** The reference image (REF-02), and whether "Adjust image" is on (REF-03). */
  image?: ReferenceImage | null | undefined;
  imageActive?: boolean | undefined;
  /** The inserted chart being worked on (Insert → Chart): its frame is drawn. */
  objectFrame?: Rect | null | undefined;
  /** Conflict cells to mark (CMP-10). */
  conflicts?: Uint32Array | null | undefined;
}

const STEP = 1.25;

/** A position in cell units, not rounded (x = 2.5 is the middle of the third column). */
export interface ExactPoint { x: number; y: number }

export interface CellTool {
  start(cell: { x: number; y: number }, exact: ExactPoint): void;
  move(cell: { x: number; y: number }, exact: ExactPoint): void;
  end(cell: { x: number; y: number }, exact: ExactPoint): void;
  cancel(): void;
}

/**
 * The zoomable chart (plan §4.5, §4.6; ED-16, ED-19). The viewport lives in a ref
 * and drawing is scheduled with requestAnimationFrame, so pinching never waits
 * for React. In step 2.4 one finger only selects a cell for the information bar;
 * drawing tools arrive in step 2.5.
 */
export const ChartCanvas = forwardRef<CanvasControls, Props>(function ChartCanvas(
  { chart, aspect, guideThickness, onCell, onZoom, label, tool, selection, mirror, mirrorActive, image, imageActive, objectFrame, conflicts }, ref,
) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef(new ChartRenderer());
  const view = useRef<Viewport | null>(null);
  const size = useRef({ w: 0, h: 0 });
  const highlight = useRef<{ x: number; y: number } | null>(null);
  const frame = useRef(0);
  const space = useRef(false);
  /** Lets draw() ask for another frame when an image finishes loading. */
  const requestDrawRef = useRef<() => void>(() => {});
  const imagePreview = useRef<ReferenceImage | null>(null);
  const framePreview = useRef<Rect | null>(null);
  const latest = useRef({ chart, aspect, guideThickness, onCell, onZoom, tool, selection, mirror, mirrorActive, image, imageActive, objectFrame, conflicts });
  latest.current = { chart, aspect, guideThickness, onCell, onZoom, tool, selection, mirror, mirrorActive, image, imageActive, objectFrame, conflicts };

  const draw = useCallback(() => {
    frame.current = 0;
    const cv = canvas.current;
    const v = view.current;
    if (!cv || !v || size.current.w === 0) return;
    const { chart: c, aspect: a, guideThickness: t, selection: sel, mirror: m, mirrorActive: ma, imageActive: ia } = latest.current;
    const of = framePreview.current ?? latest.current.objectFrame ?? null;
    const img = imagePreview.current ?? latest.current.image ?? null;
    const imageEl = img ? cachedImage(img.assetId, () => requestDrawRef.current()) : null;
    renderer.current.draw(cv, c, v, a, size.current.w, size.current.h, {
      guideThickness: t, highlight: sel || ma || ia || of ? null : highlight.current, objectFrame: of, conflicts: latest.current.conflicts ?? null, selection: sel ?? null, mirror: m, mirrorActive: ma,
      image: img, imageEl, imageActive: ia,
    });
  }, []);

  const requestDraw = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [draw]);
  requestDrawRef.current = requestDraw;

  const fitView = useCallback((): Viewport => {
    const { chart: c, aspect: a } = latest.current;
    const f = fitViewport(c.width, c.height, a, size.current.w - LEFT_BAND, size.current.h - TOP_BAND, 12);
    return { ...f, offsetX: f.offsetX + LEFT_BAND, offsetY: f.offsetY + TOP_BAND };
  }, []);

  const setView = useCallback((v: Viewport) => {
    const { chart: c, aspect: a, onZoom: z } = latest.current;
    const before = view.current?.zoom;
    view.current = keepOnScreen(v, a, c.width, c.height, size.current.w, size.current.h);
    if (before !== view.current.zoom) z(zoomPercent(view.current));
    requestDraw();
  }, [requestDraw]);

  useImperativeHandle(ref, () => {
    const centre = () => ({ x: size.current.w / 2, y: size.current.h / 2 });
    return {
      showCells: (cells, changed) => { renderer.current.showCells(latest.current.chart, cells, changed); requestDraw(); },
      restore: () => { renderer.current.showCells(latest.current.chart, latest.current.chart.cells); requestDraw(); },
      fit: () => setView(fitView()),
      actual: () => view.current && setView(actualSize(view.current, size.current.w, size.current.h)),
      zoomIn: () => view.current && setView(zoomAt(view.current, STEP, centre().x, centre().y)),
      zoomOut: () => view.current && setView(zoomAt(view.current, 1 / STEP, centre().x, centre().y)),
      previewImage: (img) => { imagePreview.current = img; requestDraw(); },
      cellPixels: () => (view.current ? cellSize(view.current, latest.current.aspect).w : 24),
      viewCentre: () => {
        const v = view.current;
        if (!v) return { x: latest.current.chart.width / 2, y: latest.current.chart.height / 2 };
        const { w, h } = cellSize(v, latest.current.aspect);
        const sx = LEFT_BAND + (size.current.w - LEFT_BAND) / 2, sy = TOP_BAND + (size.current.h - TOP_BAND) / 2;
        return { x: (sx - v.offsetX) / w, y: (sy - v.offsetY) / h };
      },
      previewObjectFrame: (rect) => { framePreview.current = rect; requestDraw(); },
      focusCell: (cell) => {
        if (!view.current) return;
        // Close enough to see the cell: at least "100 %" (a 24 px tall cell).
        const v = { ...view.current, zoom: Math.max(view.current.zoom, ZOOM_100) };
        const { w, h } = cellSize(v, latest.current.aspect);
        const sx = LEFT_BAND + (size.current.w - LEFT_BAND) / 2, sy = TOP_BAND + (size.current.h - TOP_BAND) / 2;
        framePreview.current = null;
        highlight.current = cell;
        latest.current.onCell(cell);
        setView({ ...v, offsetX: sx - (cell.x + 0.5) * w, offsetY: sy - (cell.y + 0.5) * h });
      },
    };
  }, [setView, fitView, requestDraw]);

  // Size and pixel density; the first size fits the chart to the screen.
  useEffect(() => {
    const el = wrap.current, cv = canvas.current;
    if (!el || !cv) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry!.contentRect.width, h = entry!.contentRect.height;
      if (w === 0 || h === 0) return;
      const dpr = window.devicePixelRatio || 1;
      size.current = { w, h };
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      setView(view.current ?? fitView());
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [setView, fitView]);

  // New cells or colors: rebuild the bitmap and redraw.
  useEffect(() => {
    renderer.current.setChart(chart);
    requestDraw();
  }, [chart, requestDraw]);
  useEffect(() => { requestDraw(); }, [aspect, guideThickness, selection, mirror, mirrorActive, image, imageActive, objectFrame, conflicts, requestDraw]);

  // Touch and mouse.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    /** The cell under (x, y), and whether it is on the chart. */
    const pick = (x: number, y: number) => {
      const v = view.current;
      if (!v) return null;
      const cell = screenToCell(v, latest.current.aspect, x, y);
      const c = latest.current.chart;
      const inside = cell.x >= 0 && cell.y >= 0 && cell.x < c.width && cell.y < c.height && x > LEFT_BAND && y > TOP_BAND;
      highlight.current = inside ? cell : null;
      latest.current.onCell(highlight.current);
      requestDraw();
      const { w, h } = cellSize(v, latest.current.aspect);
      return { cell, exact: { x: (x - v.offsetX) / w, y: (y - v.offsetY) / h } };
    };
    return attachGestures(el, {
      getViewport: () => view.current!,
      setViewport: setView,
      spaceDown: () => space.current,
      tool: {
        start: (x, y) => { const p = pick(x, y); if (p) latest.current.tool?.start(p.cell, p.exact); },
        move: (x, y) => { const p = pick(x, y); if (p) latest.current.tool?.move(p.cell, p.exact); },
        end: (x, y) => { const p = pick(x, y); if (p) latest.current.tool?.end(p.cell, p.exact); },
        cancel: () => latest.current.tool?.cancel(),
      },
    });
  }, [setView, requestDraw]);

  // Keyboard (plan §7.3): + / − zoom, 0 fit, 1 = 100 %, Space + drag pans.
  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    const onDown = (e: KeyboardEvent) => {
      if (typing(e) || document.querySelector('dialog[open]')) return;
      const v = view.current;
      if (!v) return;
      const cx = size.current.w / 2, cy = size.current.h / 2;
      if (e.key === ' ') { space.current = true; e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') setView(zoomAt(v, STEP, cx, cy));
      else if (e.key === '-' || e.key === '_') setView(zoomAt(v, 1 / STEP, cx, cy));
      else if (e.key === '0') setView(fitView());
      else if (e.key === '1') setView(actualSize(v, size.current.w, size.current.h));
    };
    const onUp = (e: KeyboardEvent) => { if (e.key === ' ') space.current = false; };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onDown); window.removeEventListener('keyup', onUp); };
  }, [setView, fitView]);

  useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; }, []);

  return (
    <div ref={wrap} className="kg-canvas">
      <canvas ref={canvas} className="kg-canvas__el" role="img" aria-label={label} />
    </div>
  );
});
