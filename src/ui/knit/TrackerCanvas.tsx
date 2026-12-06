import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { fitWidthZoom, followRow, workingZoom, type Area } from '../../core/view/trackerView';
import { keepOnScreen, pan, type Viewport } from '../../core/view/viewport';
import type { ViewMode } from '../../core/model/types';
import { attachGestures } from '../canvas/gestures';
import { ChartRenderer, TRACKER_BANDS, type RenderChart, type TrackerMarks } from '../canvas/renderer';

interface Props {
  /** The snapshot, with the project's start side and unit size as guide interval (KNT-06). */
  chart: RenderChart;
  aspect: number;
  guideThickness: number;
  viewMode: ViewMode;
  marks: TrackerMarks;
  label: string;
}

const KEEP_PX = 48;

/**
 * The tracker's chart (KNT-04 to KNT-07, NS-09). One finger pans, two fingers
 * pan and pinch. The view follows the current row and keeps the current unit in
 * sight (KNT-05); switching Working / Whole or the cell shape starts afresh.
 */
export function TrackerCanvas({ chart, aspect, guideThickness, viewMode, marks, label }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef(new ChartRenderer());
  const view = useRef<Viewport | null>(null);
  const size = useRef({ w: 0, h: 0 });
  const frame = useRef(0);
  const latest = useRef({ chart, aspect, guideThickness, viewMode, marks });
  // Before the effects below run, so they see this render's values.
  useLayoutEffect(() => { latest.current = { chart, aspect, guideThickness, viewMode, marks }; });

  const area = (): Area => {
    const b = TRACKER_BANDS;
    return { left: b.left, top: b.top, right: size.current.w - b.right, bottom: size.current.h - b.bottom };
  };

  const draw = useCallback(() => {
    frame.current = 0;
    const cv = canvas.current, v = view.current;
    if (!cv || !v || size.current.w === 0) return;
    const l = latest.current;
    renderer.current.draw(cv, l.chart, v, l.aspect, size.current.w, size.current.h, {
      guideThickness: l.guideThickness, highlight: null, bands: TRACKER_BANDS,
      tracker: { ...l.marks, dimFinished: l.marks.dimFinished && l.viewMode === 'working' },
    });
  }, []);
  const requestDraw = useCallback(() => { if (!frame.current) frame.current = requestAnimationFrame(draw); }, [draw]);

  const setView = useCallback((v: Viewport) => {
    const { chart: c, aspect: a } = latest.current;
    const ar = area();
    // Keep part of the chart inside the area between the bands.
    const inner = keepOnScreen({ ...v, offsetX: v.offsetX - ar.left, offsetY: v.offsetY - ar.top }, a, c.width, c.height,
      ar.right - ar.left, ar.bottom - ar.top, KEEP_PX);
    view.current = { ...inner, offsetX: inner.offsetX + ar.left, offsetY: inner.offsetY + ar.top };
    requestDraw();
  }, [requestDraw]);

  const unitRange = () => {
    const cur = latest.current.marks.current;
    return cur.length ? { x0: Math.min(...cur), x1: Math.max(...cur) } : null;
  };
  const rowY = () => latest.current.marks.row ?? 0;

  /** A fresh view for the mode: working = readable cells, whole = the width fits. */
  const reset = useCallback(() => {
    if (size.current.w === 0) return;
    const { chart: c, aspect: a, viewMode: m } = latest.current;
    const zoom = m === 'working' ? workingZoom(c.width, a, area()) : fitWidthZoom(c.width, a, area());
    setView(followRow({ zoom, offsetX: area().left, offsetY: 0 }, a, c, area(), rowY(), unitRange()));
  }, [setView]);

  // Size and pixel density.
  useEffect(() => {
    const el = wrap.current, cv = canvas.current;
    if (!el || !cv) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry!.contentRect.width, h = entry!.contentRect.height;
      if (w === 0 || h === 0) return;
      const dpr = window.devicePixelRatio || 1;
      const first = size.current.w === 0;
      size.current = { w, h };
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      // A new size (rotation, window): same zoom, follow the current row again.
      if (first || !view.current) reset();
      else setView(followRow(view.current, latest.current.aspect, latest.current.chart, area(), rowY(), unitRange()));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [reset, setView]);

  useEffect(() => { renderer.current.setChart(chart); requestDraw(); }, [chart, requestDraw]);

  // Mode or cell shape changed: start afresh.
  useEffect(() => { reset(); }, [viewMode, aspect, reset]);

  // Row or current unit changed: follow (keeping the zoom the knitter chose).
  const unitKey = marks.current.join();
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    setView(followRow(v, latest.current.aspect, latest.current.chart, area(), rowY(), unitRange()));
  }, [marks.row, unitKey, setView]);

  useEffect(() => { requestDraw(); }, [marks, guideThickness, requestDraw]);

  // One finger pans; two fingers pan and pinch (gestures.ts).
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let last: { x: number; y: number } | null = null;
    return attachGestures(el, {
      getViewport: () => view.current!,
      setViewport: setView,
      spaceDown: () => false,
      tool: {
        start: (x, y) => { last = { x, y }; },
        move: (x, y) => {
          if (last && view.current) setView(pan(view.current, x - last.x, y - last.y));
          last = { x, y };
        },
        end: () => { last = null; },
        cancel: () => { last = null; },
      },
    });
  }, [setView]);

  useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; }, []);

  return (
    <div ref={wrap} className="kg-canvas">
      <canvas ref={canvas} className="kg-canvas__el" role="img" aria-label={label} />
    </div>
  );
}
