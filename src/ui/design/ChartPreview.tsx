import { useEffect, useRef, useState } from 'react';
import { cellAspect } from '../../core/gauge/aspect';
import { NO_STITCH } from '../../core/model/constants';
import type { Chart } from '../../core/model/types';
import { guideLines } from '../../core/knit/guides';

interface Props {
  chart: Pick<Chart, 'width' | 'height' | 'cells' | 'palette' | 'gauge' | 'guideInterval' | 'startSide'>;
  /** Guide-line thickness in CSS pixels (Settings, SET-04). */
  guideThickness?: number;
  /** Largest height in CSS pixels. */
  maxHeight?: number;
  label: string;
}

/**
 * A still picture of a chart with true cell proportions (D-08). Missing stitches
 * are hatched gray (NS-02). The interactive canvas comes in step 2.4.
 */
export function ChartPreview({ chart, maxHeight = 360, label, guideThickness = 2 }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e!.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || width <= 0) return;
    const aspect = cellAspect(chart.gauge);
    // Cell height h, width h * aspect; fit both the width and maxHeight.
    const h = Math.min(width / (chart.width * aspect), maxHeight / chart.height);
    const w = h * aspect;
    const cssW = w * chart.width;
    const cssH = h * chart.height;
    const dpr = window.devicePixelRatio || 1;
    cv.style.width = `${cssW}px`;
    cv.style.height = `${cssH}px`;
    cv.width = Math.max(1, Math.round(cssW * dpr));
    cv.height = Math.max(1, Math.round(cssH * dpr));
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = new Map(chart.palette.map((p) => [p.id, p.hex]));
    for (let y = 0; y < chart.height; y++) {
      for (let x = 0; x < chart.width; x++) {
        const v = chart.cells[y * chart.width + x]!;
        const px = x * w, py = y * h;
        if (v === NO_STITCH) {
          ctx.fillStyle = '#d9d9d9';
          ctx.fillRect(px, py, w, h);
          ctx.strokeStyle = '#9a9a9a';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px, py + h);
          ctx.lineTo(px + w, py);
          ctx.stroke();
        } else {
          ctx.fillStyle = colors.get(v) ?? '#ff00ff';
          ctx.fillRect(px, py, w + 0.5, h + 0.5);
        }
      }
    }
    if (h >= 6) {
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1 / dpr;
      ctx.beginPath();
      for (let x = 0; x <= chart.width; x++) { ctx.moveTo(x * w, 0); ctx.lineTo(x * w, cssH); }
      for (let y = 0; y <= chart.height; y++) { ctx.moveTo(0, y * h); ctx.lineTo(cssW, y * h); }
      ctx.stroke();
    }
    // Guide lines every N stitches and rows, from column 1 and row 1 (D-20, ED-19):
    // a light line with a dark edge, so it stays visible over any color.
    const g = guideLines(chart.width, chart.height, chart.guideInterval, chart.startSide);
    if (g.xs.length || g.ys.length) {
      const path = () => {
        ctx.beginPath();
        for (const x of g.xs) { ctx.moveTo(x * w, 0); ctx.lineTo(x * w, cssH); }
        for (const y of g.ys) { ctx.moveTo(0, y * h); ctx.lineTo(cssW, y * h); }
      };
      ctx.lineCap = 'butt';
      path();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.lineWidth = guideThickness + 2;
      ctx.stroke();
      path();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = guideThickness;
      ctx.stroke();
    }
  }, [chart, width, maxHeight, guideThickness]);

  return (
    <div ref={wrap} className="kg-preview-chart">
      <canvas ref={canvas} role="img" aria-label={label} />
    </div>
  );
}
