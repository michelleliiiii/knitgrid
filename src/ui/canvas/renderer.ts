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

/** Number bands on each side of the canvas, in CSS px. */
export interface Bands { top: number; bottom: number; left: number; right: number }
/** Editor (ED-19): numbers on the top and left. */
export const EDITOR_BANDS: Bands = { top: TOP_BAND, bottom: 0, left: LEFT_BAND, right: 0 };
/** Tracker (KNT-06): row numbers on both sides, column numbers top and bottom. */
export const TRACKER_BANDS: Bands = { top: 20, bottom: 20, left: 38, right: 38 };

/** The current row and its units in the tracker (KNT-04, KNT-07, KNT-08). */
export interface TrackerMarks {
  /** Storage y of the current row; null when the project is finished. */
  row: number | null;
  /** Rows already knitted (below the current one) are dimmed. */
  dimFinished: boolean;
  /** Eye button: every row except the current one is hidden (owner 2026-12-06). */
  hideOthers: boolean;
  /** Storage x of stitches in done units of the current row. */
  done: readonly number[];
  /** Storage x of the stitches of the first unit not done. */
  current: readonly number[];
  /** Where the current row starts (the arrow points from there along the row). */
  startsAt: 'left' | 'right';
  /** Row tags as bars at both chart sides (KNT-14): storage rows y0 (top) … y1, color or null = accent. */
  tags?: readonly { y0: number; y1: number; color: string | null }[] | undefined;
}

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
  /** Number bands; default EDITOR_BANDS. */
  bands?: Bands | undefined;
  /** Tracker overlays. */
  tracker?: TrackerMarks | undefined;
}

interface Theme { backdrop: string; band: string; bandText: string; border: string; accent: string; accentText: string; text: string }

function readTheme(el: Element): Theme {
  const s = getComputedStyle(el);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    backdrop: v('--kg-backdrop', '#e3ded6'),
    band: v('--kg-surface', '#ffffff'),
    bandText: v('--kg-text-muted', '#5c574f'),
    border: v('--kg-border', '#d6d0c7'),
    accent: v('--kg-accent', '#2f5d62'),
    accentText: v('--kg-accent-contrast', '#ffffff'),
    text: v('--kg-text', '#1f1d1a'),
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

      if (opts.tracker) drawTrackerMarks(ctx, opts.tracker, c, v, w, h, vis, theme);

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

    this.drawMargins(ctx, c, v, w, h, viewW, viewH, theme, vis, opts.bands ?? EDITOR_BANDS, opts.tracker);
  }

  /**
   * Row and column numbers at each guide line and at the edges, in fixed bands
   * (ED-19; tracker KNT-06: rows on both sides, columns top and bottom). In the
   * tracker the current row's number is shown in an accent tag with an arrow on
   * the side where the row starts (KNT-07).
   */
  private drawMargins(
    ctx: CanvasRenderingContext2D, c: RenderChart, v: Viewport, w: number, h: number, viewW: number, viewH: number,
    theme: Theme, vis: ReturnType<typeof visibleCells>, b: Bands, tracker: TrackerMarks | undefined,
  ) {
    ctx.fillStyle = theme.band;
    if (b.top) ctx.fillRect(0, 0, viewW, b.top);
    if (b.bottom) ctx.fillRect(0, viewH - b.bottom, viewW, b.bottom);
    if (b.left) ctx.fillRect(0, 0, b.left, viewH);
    if (b.right) ctx.fillRect(viewW - b.right, 0, b.right, viewH);
    ctx.fillStyle = theme.border;
    if (b.top) ctx.fillRect(0, b.top - 1, viewW, 1);
    if (b.bottom) ctx.fillRect(0, viewH - b.bottom, viewW, 1);
    if (b.left) ctx.fillRect(b.left - 1, 0, 1, viewH);
    if (b.right) ctx.fillRect(viewW - b.right, 0, 1, viewH);
    if (!vis) return;

    // KNT-14: tags as colored bars at the outer edge of the row bands, side by side when they overlap.
    if (tracker?.tags?.length && (b.left || b.right)) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, b.top, viewW, viewH - b.top - b.bottom); ctx.clip();
      tracker.tags.slice(0, 3).forEach((tag, i) => {
        const top = v.offsetY + tag.y0 * h, height = (tag.y1 - tag.y0 + 1) * h;
        ctx.fillStyle = tag.color ?? theme.accent;
        if (b.left) ctx.fillRect(2 + i * 5, top, 4, height);
        if (b.right) ctx.fillRect(viewW - 6 - i * 5, top, 4, height);
      });
      ctx.restore();
    }

    ctx.font = '11px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = theme.bandText;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    // Columns: numbered from column 1 on the start side.
    const n = visibleGuideInterval(c.guideInterval, Math.min(w, h));
    const wanted = (k: number, total: number) => k === 1 || k === total || k % n === 0;
    let lastRight = b.left;
    for (let x = vis.x0; x <= vis.x1; x++) {
      const k = columnNumber(x, c.width, c.startSide);
      if (!wanted(k, c.width)) continue;
      const cx = v.offsetX + (x + 0.5) * w;
      const label = String(k);
      const half = ctx.measureText(label).width / 2 + 2;
      if (cx - half < lastRight || cx + half > viewW - b.right) continue;
      if (b.top) ctx.fillText(label, cx, b.top / 2);
      if (b.bottom) ctx.fillText(label, cx, viewH - b.bottom / 2);
      lastRight = cx + half;
    }

    // Rows: row 1 is the bottom row. The current row (tracker) always wins its space.
    const current = tracker?.row ?? null;
    const curCy = current !== null ? v.offsetY + (current + 0.5) * h : null;
    const tagH = Math.max(16, Math.min(22, h));
    let lastBottom = b.top;
    for (let y = vis.y0; y <= vis.y1; y++) {
      const k = rowNumber(y, c.height);
      if (y === current || !wanted(k, c.height)) continue;
      const cy = v.offsetY + (y + 0.5) * h;
      if (cy - 6 < lastBottom || cy + 6 > viewH - b.bottom) continue;
      if (curCy !== null && Math.abs(cy - curCy) < tagH / 2 + 7) continue;
      if (b.left) { ctx.textAlign = 'right'; ctx.fillText(String(k), b.left - 4, cy); }
      if (b.right) { ctx.textAlign = 'left'; ctx.fillText(String(k), viewW - b.right + 4, cy); }
      lastBottom = cy + 6;
    }

    if (tracker && current !== null && curCy !== null && curCy > b.top && curCy < viewH - b.bottom) {
      const label = String(rowNumber(current, c.height));
      ctx.font = 'bold 12px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      for (const side of ['left', 'right'] as const) {
        const bw = side === 'left' ? b.left : b.right;
        if (!bw) continue;
        const x0 = side === 'left' ? 0 : viewW - bw;
        const start = side === tracker.startsAt;
        const top = curCy - tagH / 2;
        if (start) {
          // An accent tag pointing into the chart: the row starts here and runs this way.
          const tip = 7;
          ctx.fillStyle = theme.accent;
          ctx.beginPath();
          if (side === 'left') {
            ctx.moveTo(x0 + 1, top); ctx.lineTo(x0 + bw - tip, top); ctx.lineTo(x0 + bw, curCy);
            ctx.lineTo(x0 + bw - tip, top + tagH); ctx.lineTo(x0 + 1, top + tagH);
          } else {
            ctx.moveTo(x0 + bw - 1, top); ctx.lineTo(x0 + tip, top); ctx.lineTo(x0, curCy);
            ctx.lineTo(x0 + tip, top + tagH); ctx.lineTo(x0 + bw - 1, top + tagH);
          }
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = theme.accentText;
          ctx.textAlign = 'center';
          ctx.fillText(label, side === 'left' ? x0 + (bw - tip) / 2 : x0 + tip + (bw - tip) / 2, curCy);
        } else {
          ctx.fillStyle = theme.text;
          ctx.textAlign = 'center';
          ctx.fillText(label, x0 + bw / 2, curCy);
        }
      }
    }
  }
}

/** Tracker overlays (KNT-04, KNT-08): finished rows dimmed, done units faded, current unit and row outlined. */
function drawTrackerMarks(
  ctx: CanvasRenderingContext2D, t: TrackerMarks, c: RenderChart, v: Viewport, w: number, h: number,
  vis: NonNullable<ReturnType<typeof visibleCells>>, theme: Theme,
) {
  if (t.row === null) return;
  const left = v.offsetX + vis.x0 * w, width = (vis.x1 - vis.x0 + 1) * w;
  ctx.save();
  ctx.fillStyle = theme.backdrop;
  if (t.hideOthers) {
    // Cover every other visible row completely.
    if (t.row > vis.y0) ctx.fillRect(left, v.offsetY + vis.y0 * h, width, (Math.min(t.row, vis.y1 + 1) - vis.y0) * h);
    if (t.row < vis.y1) { const y0 = Math.max(t.row + 1, vis.y0); ctx.fillRect(left, v.offsetY + y0 * h, width, (vis.y1 - y0 + 1) * h); }
  } else if (t.dimFinished && t.row + 1 <= vis.y1) {
    const y0 = Math.max(t.row + 1, vis.y0);
    ctx.globalAlpha = 0.6;
    ctx.fillRect(left, v.offsetY + y0 * h, width, (vis.y1 - y0 + 1) * h);
  }
  const rowTop = v.offsetY + t.row * h;
  if (t.done.length) {
    ctx.globalAlpha = 0.55;
    for (const x of t.done) ctx.fillRect(v.offsetX + x * w, rowTop, w, h);
  }
  ctx.globalAlpha = 1;
  // The current row: black and white so it shows over any color.
  ctx.lineWidth = 3; ctx.strokeStyle = '#000000';
  ctx.strokeRect(v.offsetX, rowTop, c.width * w, h);
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(v.offsetX, rowTop, c.width * w, h);
  if (t.current.length) {
    const x0 = Math.min(...t.current), x1 = Math.max(...t.current);
    ctx.lineWidth = 3; ctx.strokeStyle = theme.accent;
    ctx.strokeRect(v.offsetX + x0 * w - 1.5, rowTop - 1.5, (x1 - x0 + 1) * w + 3, h + 3);
  }
  ctx.restore();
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
