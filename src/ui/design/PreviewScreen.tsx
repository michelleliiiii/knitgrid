import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { flatten } from '../../core/compose/flatten';
import { hasPhysicalSize } from '../../core/gauge/choice';
import { cellAspect } from '../../core/gauge/aspect';
import { NO_STITCH } from '../../core/model/constants';
import type { Chart } from '../../core/model/types';
import {
  outlineColor, PREVIEW_V_MIN_PX, rowOrder, scaleBar, sourceCell, stitchLegs, type PreviewFlip,
} from '../../core/view/stitchPreview';
import { fitViewport, keepOnScreen, pan, visibleCells, type Viewport } from '../../core/view/viewport';
import { useSettings } from '../../state/settingsStore';
import { attachGestures } from '../canvas/gestures';

interface Props {
  chart: Chart;
  onClose: () => void;
}

const MISSING_DOT = 'rgba(128, 128, 128, 0.55)';

/**
 * Stockinette preview (PRV-01 to PRV-04, NS-08, D-17): the flattened chart with
 * every cell drawn as a V-shaped knit stitch in true gauge proportion. "Stitches
 * upside down" turns every V upside down and keeps the cells in place (owner
 * 2026-12-06); flip horizontal mirrors left to right. One finger pans, two fingers pinch; small
 * cells are drawn as flat rectangles. Only visible cells are drawn (170 × 800).
 */
export function PreviewScreen({ chart, onClose }: Props) {
  const { t } = useTranslation('design');
  const unit = useSettings((s) => s.settings?.lengthUnit ?? 'cm');
  const [flip, setFlip] = useState<PreviewFlip>({ horizontal: false, vertical: false });
  const [bar, setBar] = useState<{ length: number; px: number } | null>(null);
  const cells = useMemo(() => flatten(chart), [chart]);
  const colors = useMemo(() => {
    const m = new Map<number, { fill: string; line: string }>();
    for (const p of chart.palette) m.set(p.id, { fill: p.hex, line: outlineColor(p.hex) });
    return m;
  }, [chart.palette]);
  const aspect = cellAspect(chart.gauge);
  const physical = hasPhysicalSize(chart.gauge);

  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<Viewport | null>(null);
  const size = useRef({ w: 0, h: 0 });
  const frame = useRef(0);
  const latest = useRef({ flip, cells, colors });
  useLayoutEffect(() => { latest.current = { flip, cells, colors }; });

  const draw = useCallback(() => {
    frame.current = 0;
    const cv = canvas.current, v = view.current;
    if (!cv || !v || size.current.w === 0) return;
    const { flip: f, cells: c, colors: col } = latest.current;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const { w: viewW, h: viewH } = size.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = getComputedStyle(cv).getPropertyValue('--kg-backdrop').trim() || '#e3ded6';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);
    const w = v.zoom * aspect, h = v.zoom;
    const seen = visibleCells(v, aspect, viewW, viewH, chart.width, chart.height);
    if (!seen) return;
    // One more row each way: the V points reach into the neighbouring row.
    const vis = { ...seen, y0: Math.max(0, seen.y0 - 1), y1: Math.min(chart.height - 1, seen.y1 + 1) };
    const W = chart.width, H = chart.height;
    const asV = w >= PREVIEW_V_MIN_PX;
    const up = f.vertical;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(0.5, Math.min(1.25, w / 14));
    for (const dy of rowOrder(vis.y0, vis.y1, up)) {
      const top = v.offsetY + dy * h;
      for (let dx = vis.x0; dx <= vis.x1; dx++) {
        const s = sourceCell(dx, dy, W, H, f);
        const value = c[s.y * W + s.x]!;
        const left = v.offsetX + dx * w;
        if (value === NO_STITCH) {
          // NS-08: a faint dotted outline, no stitch.
          if (asV) {
            ctx.save();
            ctx.setLineDash([2, 3]);
            ctx.strokeStyle = MISSING_DOT;
            ctx.strokeRect(left + 1, top + 1, w - 2, h - 2);
            ctx.restore();
          }
          continue;
        }
        const color = col.get(value);
        if (!color) continue;
        if (!asV) {
          ctx.fillStyle = color.fill;
          ctx.fillRect(left, top, Math.ceil(w), Math.ceil(h));
          continue;
        }
        for (const leg of stitchLegs(left, top, w, h, up)) {
          ctx.beginPath();
          ctx.moveTo(leg[0]!.x, leg[0]!.y);
          for (let i = 1; i < leg.length; i++) ctx.lineTo(leg[i]!.x, leg[i]!.y);
          ctx.closePath();
          ctx.fillStyle = color.fill;
          ctx.fill();
          ctx.strokeStyle = color.line;
          ctx.stroke();
        }
      }
    }
  }, [aspect, chart.width, chart.height]);
  const requestDraw = useCallback(() => { if (!frame.current) frame.current = requestAnimationFrame(draw); }, [draw]);

  const setView = useCallback((next: Viewport) => {
    const v = keepOnScreen(next, aspect, chart.width, chart.height, size.current.w, size.current.h, 48);
    view.current = v;
    if (physical) setBar(scaleBar(v.zoom * aspect, chart.gauge.stitchesPer10cm, unit));
    requestDraw();
  }, [aspect, chart.width, chart.height, chart.gauge.stitchesPer10cm, physical, unit, requestDraw]);

  const fit = useCallback(() => {
    if (size.current.w === 0) return;
    setView(fitViewport(chart.width, chart.height, aspect, size.current.w, size.current.h, 24));
  }, [aspect, chart.width, chart.height, setView]);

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
      if (first || !view.current) fit();
      else setView(view.current);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit, setView]);

  useEffect(() => { requestDraw(); }, [flip, cells, colors, requestDraw]);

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [onClose]);

  const toggle = (key: keyof PreviewFlip) => setFlip((f) => ({ ...f, [key]: !f[key] }));

  return (
    <section className="kg-stitchview" role="dialog" aria-modal="true" aria-label={t('preview.title', { name: chart.name })}>
      <header className="kg-editor__top">
        <button type="button" className="kg-btn kg-btn--plain" onClick={onClose}>{t('preview.close')}</button>
        <h1 className="kg-editor__title">{t('preview.title', { name: chart.name })}</h1>
      </header>
      <div className="kg-stitchview__tools">
        <button type="button" className="kg-btn kg-btn--toggle" aria-pressed={flip.vertical} onClick={() => toggle('vertical')}>
          ↕ {t('preview.flipVertical')}
        </button>
        <button type="button" className="kg-btn kg-btn--toggle" aria-pressed={flip.horizontal} onClick={() => toggle('horizontal')}>
          ↔ {t('preview.flipHorizontal')}
        </button>
        <button type="button" className="kg-btn" onClick={fit}>{t('preview.fit')}</button>
      </div>
      <div ref={wrap} className="kg-canvas kg-stitchview__stage">
        <canvas ref={canvas} className="kg-canvas__el" role="img" aria-label={t('preview.label', { name: chart.name })} />
        {bar && (
          <div className="kg-stitchview__scale" aria-label={t('preview.scale', { length: bar.length, unit })}>
            <span className="kg-stitchview__scalebar" style={{ width: `${Math.round(bar.px)}px` }} />
            <span>{bar.length} {unit}</span>
          </div>
        )}
      </div>
    </section>
  );
}
