// Chart renderer (plan §4.5). The chart is kept as an offscreen bitmap with one
// pixel per cell and drawn scaled with smoothing off, so even 500 × 2000 charts
// stay fast when zoomed out. Only the visible part is drawn (culling).
// Draw order: cells, missing-stitch hatching, reference image, grid, guide
// lines, highlight, mirror axes, selection, margin numbers.

import { columnNumber, rowNumber } from '../../core/knit/coords';
import { guideLines } from '../../core/knit/guides';
import { NO_STITCH } from '../../core/model/constants';
import { footprint } from '../../core/chart/referenceImage';
import type { Chart, ReferenceImage } from '../../core/model/types';
import { cellSize, visibleCells, visibleGuideInterval, type Viewport } from '../../core/view/viewport';
import { guideColorFor } from '../../core/view/chartColors';

export type RenderChart = Pick<Chart, 'width' | 'height' | 'cells' | 'palette' | 'startSide' | 'guideInterval'>;

/** Margin bands for row and column numbers (CSS px). */
export const TOP_BAND = 20;
export const LEFT_BAND = 30;

const MISSING_FILL: [number, number, number] = [217, 217, 217]; // NS-02: light gray (#D9D9D9), hatched when large enough
const GRID_MIN_PX = 8;
const HATCH_MIN_PX = 6;

export interface DrawOptions {
  guideThickness: number;
  /** A cell to outline (the cell last tapped), or null. */
  highlight: { x: number; y: number } | null;
  /** The selection rectangle (ED-07), in cells. */
  selection?: { x: number; y: number; width: number; height: number } | null | undefined;
  /** Mirror axes in half-cell units (ED-08). */
  mirror?: { x2: number | null; y2: number | null } | undefined;
  /** The Mirror tool is active: axes are drawn solid with drag handles. */
  mirrorActive?: boolean | undefined;
  /** Reference image (REF-02) and its decoded picture (null while loading). */
  image?: ReferenceImage | null | undefined;
  imageEl?: HTMLImageElement | null | undefined;
  /** "Adjust image" is on: frame and corner handles (REF-03). */
  imageActive?: boolean | undefined;
  /** Frame of the inserted chart being worked on (CMP-04), in cells; may reach outside the chart. */
  objectFrame?: { x: number; y: number; width: number; height: number } | null | undefined;
  /** Cells where inserted charts disagree (CMP-10): crossed and outlined in black and white. */
  conflicts?: Uint32Array | null | undefined;
}

interface Theme { backdrop: string; band: string; bandText: string; border: string; accent: string }

function readTheme(el: Element): Theme {
  const s = getComputedStyle(el);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    backdrop: v('--kg-backdrop', '#e3ded6'),
    band: v('--kg-surface', '#ffffff'),
    bandText: v('--kg-text-muted', '#5c574f'),
    border: v('--kg-border', '#d6d0c7'),
    accent: v('--kg-accent', '#2f5d62'),
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export class ChartRenderer {
  private bitmap: HTMLCanvasElement | null = null;
  private image: ImageData | null = null;
  private key = '';
  /** One solid guide color that stands out from the chart's colors (owner decision). */
  private guideColor = '#000000';

  /** Rebuilds the one-pixel-per-cell bitmap when the chart changed. */
  setChart(c: RenderChart): void {
    const key = `${c.width}x${c.height}|${c.palette.map((p) => `${p.id}${p.hex}`).join()}`;
    if (!this.bitmap || key !== this.key) {
      this.bitmap = document.createElement('canvas');
      this.bitmap.width = c.width;
      this.bitmap.height = c.height;
      this.image = new ImageData(c.width, c.height);
      this.key = key;
    }
    const colors = new Map<number, [number, number, number]>(c.palette.map((p) => [p.id, hexToRgb(p.hex)]));
    this.colors = colors;
    const d = this.image!.data;
    for (let i = 0; i < c.cells.length; i++) {
      const v = c.cells[i]!;
      const rgb = v === NO_STITCH ? MISSING_FILL : colors.get(v) ?? [255, 0, 255];
      const o = i * 4;
      d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255;
    }
    this.bitmap.getContext('2d')!.putImageData(this.image!, 0, 0);
    this.guideColor = guideColorFor(c.palette, c.cells);
  }

  private colors = new Map<number, [number, number, number]>();

  /**
   * Live drawing: shows other cells (a stroke or shape preview in progress)
   * without a full rebuild. With `changed`, only those cells are updated.
   */
  showCells(c: RenderChart, cells: Uint8Array, changed?: ArrayLike<number>): void {
    if (!this.bitmap || !this.image) return;
    const d = this.image.data;
    const write = (i: number) => {
      const v = cells[i]!;
      const rgb = v === NO_STITCH ? MISSING_FILL : this.colors.get(v) ?? [255, 0, 255];
      const o = i * 4;
      d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255;
    };
    const ctx = this.bitmap.getContext('2d')!;
    if (!changed) {
      for (let i = 0; i < cells.length; i++) write(i);
      ctx.putImageData(this.image, 0, 0);
      return;
    }
    if (changed.length === 0) return;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let k = 0; k < changed.length; k++) {
      const i = changed[k]!;
      write(i);
      const x = i % c.width, y = (i - x) / c.width;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    ctx.putImageData(this.image, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  }

  draw(
    canvas: HTMLCanvasElement, c: RenderChart, v: Viewport, aspect: number, viewW: number, viewH: number, opts: DrawOptions,
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx || !this.bitmap) return;
    const dpr = canvas.width / Math.max(1, viewW);
    const theme = readTheme(canvas);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = theme.backdrop;
    ctx.fillRect(0, 0, viewW, viewH);

    const { w, h } = cellSize(v, aspect);
    const vis = visibleCells(v, aspect, viewW, viewH, c.width, c.height);
    if (vis) {
      // Cells: the visible part of the bitmap, scaled up with crisp edges.
      ctx.imageSmoothingEnabled = false;
      const cols = vis.x1 - vis.x0 + 1;
      const rows = vis.y1 - vis.y0 + 1;
      ctx.drawImage(this.bitmap, vis.x0, vis.y0, cols, rows, v.offsetX + vis.x0 * w, v.offsetY + vis.y0 * h, cols * w, rows * h);

      // Missing stitches: diagonal hatching and a border (NS-02).
      if (Math.min(w, h) >= HATCH_MIN_PX) {
        ctx.beginPath();
        for (let y = vis.y0; y <= vis.y1; y++) {
          for (let x = vis.x0; x <= vis.x1; x++) {
            if (c.cells[y * c.width + x] !== NO_STITCH) continue;
            const px = v.offsetX + x * w, py = v.offsetY + y * h;
            ctx.moveTo(px, py + h); ctx.lineTo(px + w, py);
            ctx.moveTo(px, py + h / 2); ctx.lineTo(px + w / 2, py);
            ctx.moveTo(px + w / 2, py + h); ctx.lineTo(px + w, py + h / 2);
            ctx.rect(px + 0.5, py + 0.5, w - 1, h - 1);
          }
        }
        ctx.strokeStyle = '#8c8c8c';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Reference image above the cells, see-through (REF-02).
      if (opts.image && opts.imageEl && (opts.image.visible || opts.imageActive)) drawImage(ctx, opts.image, opts.imageEl, v, w, aspect);

      // Thin cell grid when cells are big enough (plan §4.5: about 8 px).
      if (Math.min(w, h) >= GRID_MIN_PX) {
        ctx.beginPath();
        for (let x = vis.x0; x <= vis.x1 + 1; x++) {
          const sx = Math.round((v.offsetX + x * w) * dpr) / dpr + 0.5 / dpr;
          ctx.moveTo(sx, v.offsetY + vis.y0 * h); ctx.lineTo(sx, v.offsetY + (vis.y1 + 1) * h);
        }
        for (let y = vis.y0; y <= vis.y1 + 1; y++) {
          const sy = Math.round((v.offsetY + y * h) * dpr) / dpr + 0.5 / dpr;
          ctx.moveTo(v.offsetX + vis.x0 * w, sy); ctx.lineTo(v.offsetX + (vis.x1 + 1) * w, sy);
        }
        ctx.strokeStyle = 'rgba(110, 110, 110, 0.45)';
        ctx.lineWidth = 1 / dpr;
        ctx.stroke();
      }

      // Guide lines: one solid color chosen to stand out from the chart (D-20, owner decision).
      const g = guideLines(c.width, c.height, visibleGuideInterval(c.guideInterval, Math.min(w, h)), c.startSide);
      const xs = g.xs.filter((x) => x >= vis.x0 && x <= vis.x1 + 1);
      const ys = g.ys.filter((y) => y >= vis.y0 && y <= vis.y1 + 1);
      if (xs.length || ys.length) {
        const top = v.offsetY + vis.y0 * h, bottom = v.offsetY + (vis.y1 + 1) * h;
        const left = v.offsetX + vis.x0 * w, right = v.offsetX + (vis.x1 + 1) * w;
        const path = () => {
          ctx.beginPath();
          for (const x of xs) { const sx = v.offsetX + x * w; ctx.moveTo(sx, top); ctx.lineTo(sx, bottom); }
          for (const y of ys) { const sy = v.offsetY + y * h; ctx.moveTo(left, sy); ctx.lineTo(right, sy); }
        };
        path();
        ctx.strokeStyle = this.guideColor;
        ctx.lineWidth = Math.max(1, Math.min(opts.guideThickness, Math.min(w, h) / 2));
        ctx.stroke();
      }

      // Conflicts (CMP-10): an X and a frame in black under white, visible on any color.
      if (opts.conflicts && opts.conflicts.length) {
        ctx.beginPath();
        const inset = Math.min(w, h) >= 6 ? 1.5 : 0;
        for (const i of opts.conflicts) {
          const x = i % c.width, y = (i - x) / c.width;
          if (x < vis.x0 || x > vis.x1 || y < vis.y0 || y > vis.y1) continue;
          const px = v.offsetX + x * w + inset, py = v.offsetY + y * h + inset, cw = w - 2 * inset, ch = h - 2 * inset;
          ctx.rect(px, py, cw, ch);
          ctx.moveTo(px, py); ctx.lineTo(px + cw, py + ch);
          ctx.moveTo(px + cw, py); ctx.lineTo(px, py + ch);
        }
        ctx.save();
        ctx.strokeStyle = '#000000'; ctx.lineWidth = 3; ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.25; ctx.stroke();
        ctx.restore();
      }

      // Chart outline.
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(v.offsetX - 0.5, v.offsetY - 0.5, c.width * w + 1, c.height * h + 1);

      // Mirror axes (ED-08): dashed accent lines.
      if (opts.mirror && (opts.mirror.x2 !== null || opts.mirror.y2 !== null)) {
        ctx.save();
        const active = !!opts.mirrorActive;
        if (!active) ctx.setLineDash([6, 4]);
        ctx.lineWidth = active ? 3 : 2;
        ctx.strokeStyle = theme.accent;
        ctx.fillStyle = theme.accent;
        const ends: [number, number][] = [];
        ctx.beginPath();
        if (opts.mirror.x2 !== null) {
          const sx = v.offsetX + (opts.mirror.x2 / 2) * w;
          ctx.moveTo(sx, v.offsetY - 8); ctx.lineTo(sx, v.offsetY + c.height * h + 8);
          ends.push([sx, v.offsetY - 8], [sx, v.offsetY + c.height * h + 8]);
        }
        if (opts.mirror.y2 !== null) {
          const sy = v.offsetY + (opts.mirror.y2 / 2) * h;
          ctx.moveTo(v.offsetX - 8, sy); ctx.lineTo(v.offsetX + c.width * w + 8, sy);
          ends.push([v.offsetX - 8, sy], [v.offsetX + c.width * w + 8, sy]);
        }
        ctx.stroke();
        // Drag handles at both ends of each axis (Mirror tool).
        if (active) for (const [hx, hy] of ends) { ctx.beginPath(); ctx.arc(hx, hy, 7, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }

      if (opts.image && opts.imageActive) drawImageFrame(ctx, opts.image, v, w, aspect, theme.accent);

      // Selection rectangle (ED-07) or the inserted chart's frame (CMP-04):
      // black and white dashes, visible on any color.
      for (const s of [opts.selection, opts.objectFrame]) {
        if (!s) continue;
        const px = v.offsetX + s.x * w, py = v.offsetY + s.y * h;
        ctx.save();
        ctx.lineWidth = 2;
        ctx.setLineDash([]);
        ctx.strokeStyle = '#ffffff';
        ctx.strokeRect(px, py, s.width * w, s.height * h);
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = '#000000';
        ctx.strokeRect(px, py, s.width * w, s.height * h);
        ctx.restore();
      }

      // The tapped cell (ED-20 information).
      if (opts.highlight && opts.highlight.x >= 0 && opts.highlight.y >= 0 && opts.highlight.x < c.width && opts.highlight.y < c.height) {
        const px = v.offsetX + opts.highlight.x * w, py = v.offsetY + opts.highlight.y * h;
        ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeRect(px, py, w, h);
        ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.strokeRect(px, py, w, h);
      }
    }

    this.drawMargins(ctx, c, v, w, h, viewW, viewH, theme, vis);
  }

  /** Row and column numbers at each guide line and at the edges, in fixed bands (ED-19). */
  private drawMargins(
    ctx: CanvasRenderingContext2D, c: RenderChart, v: Viewport, w: number, h: number, viewW: number, viewH: number,
    theme: Theme, vis: ReturnType<typeof visibleCells>,
  ) {
    ctx.fillStyle = theme.band;
    ctx.fillRect(0, 0, viewW, TOP_BAND);
    ctx.fillRect(0, 0, LEFT_BAND, viewH);
    ctx.fillStyle = theme.border;
    ctx.fillRect(0, TOP_BAND - 1, viewW, 1);
    ctx.fillRect(LEFT_BAND - 1, 0, 1, viewH);
    if (!vis) return;

    ctx.font = '11px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = theme.bandText;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    // Columns: numbered from column 1 on the start side.
    const n = visibleGuideInterval(c.guideInterval, Math.min(w, h));
    const wanted = (k: number, total: number) => k === 1 || k === total || k % n === 0;
    let lastRight = LEFT_BAND;
    const colOrder: number[] = [];
    for (let x = vis.x0; x <= vis.x1; x++) colOrder.push(x);
    for (const x of colOrder) {
      const k = columnNumber(x, c.width, c.startSide);
      if (!wanted(k, c.width)) continue;
      const cx = v.offsetX + (x + 0.5) * w;
      const label = String(k);
      const half = ctx.measureText(label).width / 2 + 2;
      if (cx - half < lastRight || cx + half > viewW) continue;
      ctx.fillText(label, cx, TOP_BAND / 2);
      lastRight = cx + half;
    }

    // Rows: row 1 is the bottom row.
    ctx.textAlign = 'right';
    let lastBottom = TOP_BAND;
    for (let y = vis.y0; y <= vis.y1; y++) {
      const k = rowNumber(y, c.height);
      if (!wanted(k, c.height)) continue;
      const cy = v.offsetY + (y + 0.5) * h;
      if (cy - 6 < lastBottom || cy + 6 > viewH) continue;
      ctx.fillText(String(k), LEFT_BAND - 4, cy);
      lastBottom = cy + 6;
    }
  }
}

/** Draws the reference image: mirrored first, then turned clockwise, at its opacity. */
function drawImage(ctx: CanvasRenderingContext2D, img: ReferenceImage, el: HTMLImageElement, v: Viewport, w: number, aspect: number) {
  const f = footprint(img, aspect);
  const h = w / aspect;
  const cx = v.offsetX + (img.x + f.width / 2) * w, cy = v.offsetY + (img.y + f.height / 2) * h;
  const px = img.scale * w; // one image pixel, in CSS px, square on screen
  ctx.save();
  ctx.globalAlpha = img.visible ? img.opacity : Math.min(img.opacity, 0.15);
  ctx.imageSmoothingEnabled = true;
  ctx.translate(cx, cy);
  ctx.rotate(((img.rotation ?? 0) * Math.PI) / 180);
  if (img.mirrored) ctx.scale(-1, 1);
  ctx.drawImage(el, (-img.pixelWidth * px) / 2, (-img.pixelHeight * px) / 2, img.pixelWidth * px, img.pixelHeight * px);
  ctx.restore();
}

/** Frame and corner handles of the image in "Adjust image" (REF-03). */
export function drawImageFrame(ctx: CanvasRenderingContext2D, img: ReferenceImage, v: Viewport, w: number, aspect: number, accent: string) {
  const f = footprint(img, aspect);
  const h = w / aspect;
  const x0 = v.offsetX + img.x * w, y0 = v.offsetY + img.y * h, x1 = x0 + f.width * w, y1 = y0 + f.height * h;
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  ctx.setLineDash([]);
  ctx.fillStyle = accent;
  for (const [hx, hy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]] as const) {
    ctx.beginPath(); ctx.arc(hx, hy, 8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
