// Draws the PNG export (ED-22) with the layout from core/view/pngLayout.ts.
// The flattened chart in true cell proportions, with optional grid, guide lines,
// row/column numbers (knitting numbers) and a color key with stitch counts.

import { chartStats, roundedPercents } from '../../core/chart/stats';
import { flatten } from '../../core/compose/flatten';
import { cellAspect } from '../../core/gauge/aspect';
import { guideLines } from '../../core/knit/guides';
import { columnNumber, rowNumber } from '../../core/knit/coords';
import { NO_STITCH } from '../../core/model/constants';
import type { Chart } from '../../core/model/types';
import { guideColorFor } from '../../core/view/chartColors';
import { pngLayout, type PngOptions } from '../../core/view/pngLayout';

const FONT = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

/** Label of a palette color in the key: its name, else the hex value. */
export function colorLabel(chart: Chart, id: number, yarnName: (yarnId: string, colorId?: string) => string | undefined): string {
  const p = chart.palette.find((c) => c.id === id);
  if (!p) return '?';
  return p.name ?? (p.yarnId ? yarnName(p.yarnId, p.yarnColorId) : undefined) ?? p.hex;
}

export function renderChartPng(
  chart: Chart, o: PngOptions, guideThickness: number, yarnName: (yarnId: string, colorId?: string) => string | undefined,
  text: { stitches: (n: number) => string },
): HTMLCanvasElement {
  const cells = flatten(chart);
  const stats = chartStats(cells);
  const pct = roundedPercents(stats.colors);
  const aspect = cellAspect(chart.gauge);
  const L = pngLayout(chart.width, chart.height, aspect, o, stats.colors.length);
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(L.width);
  cv.height = Math.ceil(L.height);
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, cv.width, cv.height);
  const { cellW: w, cellH: h, left, top } = L;
  const W = chart.width, H = chart.height;
  const colors = new Map(chart.palette.map((p) => [p.id, p.hex]));

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = cells[y * W + x]!;
      const px = left + x * w, py = top + y * h;
      if (v === NO_STITCH) {
        ctx.fillStyle = '#D9D9D9';
        ctx.fillRect(px, py, w + 0.5, h + 0.5);
        if (h >= 6) {
          ctx.strokeStyle = '#9A9A9A';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(px, py + h); ctx.lineTo(px + w, py); ctx.stroke();
        }
        continue;
      }
      ctx.fillStyle = colors.get(v) ?? '#FF00FF';
      ctx.fillRect(px, py, w + 0.5, h + 0.5);
    }
  }
  const right = left + W * w, bottom = top + H * h;
  if (o.grid && h >= 4) {
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= W; x++) { ctx.moveTo(left + x * w, top); ctx.lineTo(left + x * w, bottom); }
    for (let y = 0; y <= H; y++) { ctx.moveTo(left, top + y * h); ctx.lineTo(right, top + y * h); }
    ctx.stroke();
  }
  if (o.guides) {
    const g = guideLines(W, H, chart.guideInterval, chart.startSide);
    ctx.strokeStyle = guideColorFor(chart.palette, cells);
    ctx.lineWidth = Math.max(1, guideThickness * (h / 24) * 1.5);
    ctx.beginPath();
    for (const x of g.xs) { ctx.moveTo(left + x * w, top); ctx.lineTo(left + x * w, bottom); }
    for (const y of g.ys) { ctx.moveTo(left, top + y * h); ctx.lineTo(right, top + y * h); }
    ctx.stroke();
  }
  ctx.strokeStyle = '#555555';
  ctx.lineWidth = 1;
  ctx.strokeRect(left, top, W * w, H * h);

  if (o.numbers && L.band) {
    ctx.fillStyle = '#444444';
    ctx.font = `12px ${FONT}`;
    ctx.textBaseline = 'middle';
    const every = Math.max(1, chart.guideInterval > 1 ? chart.guideInterval : 5);
    const show = (k: number, total: number) => k === 1 || k === total || k % every === 0;
    ctx.textAlign = 'center';
    let lastX = -Infinity;
    const xs = [...Array(W).keys()].sort((a, b) => a - b);
    for (const x of xs) {
      const k = columnNumber(x, W, chart.startSide);
      const cx = left + (x + 0.5) * w;
      if (!show(k, W) || cx - lastX < 24) continue;
      ctx.fillText(String(k), cx, top - L.band / 2);
      ctx.fillText(String(k), cx, bottom + L.band / 2);
      lastX = cx;
    }
    let lastY = -Infinity;
    for (let y = 0; y < H; y++) {
      const k = rowNumber(y, H);
      const cy = top + (y + 0.5) * h;
      if (!show(k, H) || cy - lastY < 14) continue;
      ctx.textAlign = 'right'; ctx.fillText(String(k), left - 4, cy);
      ctx.textAlign = 'left'; ctx.fillText(String(k), right + 4, cy);
      lastY = cy;
    }
  }

  if (L.key) {
    ctx.font = `13px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    stats.colors.forEach((c, i) => {
      const col = i % L.key!.columns, row = Math.floor(i / L.key!.columns);
      const x = 16 + col * L.key!.colW, y = L.key!.top + row * L.key!.rowH;
      ctx.fillStyle = colors.get(c.colorId) ?? '#FF00FF';
      ctx.fillRect(x, y + 5, 18, 18);
      ctx.strokeStyle = '#888888';
      ctx.strokeRect(x + 0.5, y + 5.5, 17, 17);
      ctx.fillStyle = '#222222';
      const label = `${colorLabel(chart, c.colorId, yarnName)} · ${text.stitches(c.count)} · ${pct[i]} %`;
      ctx.fillText(label.length > 30 ? `${label.slice(0, 29)}…` : label, x + 26, y + 14, L.key!.colW - 34);
    });
  }
  return cv;
}

/** iPhone: the Share sheet when it can take files; otherwise a download. */
export async function shareOrDownload(canvas: HTMLCanvasElement, fileName: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG encoding failed');
  const file = new File([blob], fileName, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Fall through to a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
