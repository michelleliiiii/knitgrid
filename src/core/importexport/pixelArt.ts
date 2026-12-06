// Pixel-art import (plan §6.5, IMP-01 to IMP-07). Pure functions on raw RGBA
// pixels; the UI decodes the image and calls these. Colors are 0xRRGGBB numbers.

export interface RgbaImage {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel, row by row. */
  data: Uint8ClampedArray | Uint8Array;
}

/** The part of the image that holds the artwork (IMP-01), in image pixels. */
export interface Region { x: number; y: number; width: number; height: number }

export type SampleMode = 'center' | 'common';

/** Pixels with less alpha than this count as transparent (IMP-07: they become the background). */
export const ALPHA_CUTOFF = 128;

export const hexToRgb = (hex: string): number => Number.parseInt(hex.slice(1), 16);
export const rgbToHex = (rgb: number): string => `#${rgb.toString(16).padStart(6, '0').toUpperCase()}`;

/** The region kept inside the image, at least 1 × 1, whole pixels. */
export function clampRegion(img: Pick<RgbaImage, 'width' | 'height'>, r: Region): Region {
  const x = Math.min(img.width - 1, Math.max(0, Math.round(r.x)));
  const y = Math.min(img.height - 1, Math.max(0, Math.round(r.y)));
  const width = Math.min(img.width - x, Math.max(1, Math.round(r.width)));
  const height = Math.min(img.height - y, Math.max(1, Math.round(r.height)));
  return { x, y, width, height };
}

function pixel(img: RgbaImage, x: number, y: number, background: number): number {
  const i = (y * img.width + x) * 4;
  if (img.data[i + 3]! < ALPHA_CUTOFF) return background;
  return (img.data[i]! << 16) | (img.data[i + 1]! << 8) | img.data[i + 2]!;
}

/**
 * IMP-03: splits the region into cols × rows blocks and takes each block's
 * centre pixel ('center', the default) or its most common color ('common').
 * Transparent pixels count as `background` (IMP-07). Result row by row, top first.
 */
export function sampleBlocks(img: RgbaImage, region: Region, cols: number, rows: number, mode: SampleMode, background: number): Uint32Array {
  const r = clampRegion(img, region);
  const out = new Uint32Array(cols * rows);
  const bw = r.width / cols, bh = r.height / rows;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const x0 = r.x + cx * bw, y0 = r.y + cy * bh;
      if (mode === 'center') {
        const px = Math.min(r.x + r.width - 1, Math.floor(x0 + bw / 2));
        const py = Math.min(r.y + r.height - 1, Math.floor(y0 + bh / 2));
        out[cy * cols + cx] = pixel(img, px, py, background);
        continue;
      }
      const counts = new Map<number, number>();
      const xs = Math.floor(x0), xe = Math.max(xs + 1, Math.min(r.x + r.width, Math.ceil(x0 + bw)));
      const ys = Math.floor(y0), ye = Math.max(ys + 1, Math.min(r.y + r.height, Math.ceil(y0 + bh)));
      let best = background, bestN = 0;
      for (let y = ys; y < ye; y++) {
        for (let x = xs; x < xe; x++) {
          const c = pixel(img, x, y, background);
          const n = (counts.get(c) ?? 0) + 1;
          counts.set(c, n);
          if (n > bestN) { bestN = n; best = c; }
        }
      }
      out[cy * cols + cx] = best;
    }
  }
  return out;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * IMP-02 (optional): guesses the art's pixel size from runs of equal color.
 * Returns the chart size in cells, or null when no clear grid is found
 * (photos, smoothed images, or one image pixel per cell).
 */
export function suggestSize(img: RgbaImage, region: Region): { cols: number; rows: number } | null {
  const r = clampRegion(img, region);
  const runGcd = (horizontal: boolean): number => {
    let g = 0;
    const outer = horizontal ? r.height : r.width, inner = horizontal ? r.width : r.height;
    const step = Math.max(1, Math.floor(outer / 64));
    for (let o = 0; o < outer; o += step) {
      let run = 1;
      let prev = -1;
      for (let i = 0; i < inner; i++) {
        const c = horizontal ? pixel(img, r.x + i, r.y + o, 0xffffff) : pixel(img, r.x + o, r.y + i, 0xffffff);
        if (i > 0 && c === prev) run++;
        else {
          if (i > 0) g = gcd(g, run);
          run = 1;
        }
        prev = c;
        if (g === 1) return 1;
      }
      g = gcd(g, run);
    }
    return g;
  };
  const bx = runGcd(true), by = runGcd(false);
  const block = gcd(bx, by);
  if (block < 2) return null;
  const cols = Math.round(r.width / block), rows = Math.round(r.height / block);
  return cols >= 1 && rows >= 1 ? { cols, rows } : null;
}

export interface Reduced {
  /** 0xRRGGBB, most used first. */
  palette: number[];
  /** Index into `palette` per cell. */
  indexes: Uint8Array;
}

/**
 * IMP-04: at most `maxColors` colors by median cut (weighted by how often each
 * color is used). With few enough colors the exact colors are kept.
 */
export function reduceColors(pixels: Uint32Array, maxColors: number): Reduced {
  const max = Math.max(1, Math.min(64, Math.floor(maxColors)));
  const counts = new Map<number, number>();
  for (const p of pixels) counts.set(p, (counts.get(p) ?? 0) + 1);
  let palette: number[];
  if (counts.size <= max) palette = [...counts.keys()];
  else {
    type Box = { colors: [number, number][] };
    const ch = (c: number, k: number) => (c >> (16 - 8 * k)) & 255;
    const range = (b: Box) => {
      let best = { k: 0, span: -1 };
      for (let k = 0; k < 3; k++) {
        let lo = 255, hi = 0;
        for (const [c] of b.colors) { const v = ch(c, k); if (v < lo) lo = v; if (v > hi) hi = v; }
        if (hi - lo > best.span) best = { k, span: hi - lo };
      }
      return best;
    };
    const weight = (b: Box) => b.colors.reduce((s, [, n]) => s + n, 0);
    let boxes: Box[] = [{ colors: [...counts] }];
    while (boxes.length < max) {
      // Split the box with the widest channel range (ties: the heavier one).
      let pick = -1, pickScore = -1;
      boxes.forEach((b, i) => {
        if (b.colors.length < 2) return;
        const score = range(b).span * 1e9 + weight(b);
        if (score > pickScore) { pickScore = score; pick = i; }
      });
      if (pick < 0) break;
      const b = boxes[pick]!;
      const { k } = range(b);
      const sorted = [...b.colors].sort((x, y) => ch(x[0], k) - ch(y[0], k) || x[0] - y[0]);
      const half = weight(b) / 2;
      let acc = 0, cut = 1;
      for (let i = 0; i < sorted.length - 1; i++) { acc += sorted[i]![1]; if (acc >= half) { cut = i + 1; break; } cut = i + 1; }
      boxes = [...boxes.slice(0, pick), { colors: sorted.slice(0, cut) }, { colors: sorted.slice(cut) }, ...boxes.slice(pick + 1)];
    }
    palette = boxes.map((b) => {
      const w = weight(b);
      const avg = [0, 1, 2].map((k) => Math.round(b.colors.reduce((s, [c, n]) => s + ch(c, k) * n, 0) / w));
      return (avg[0]! << 16) | (avg[1]! << 8) | avg[2]!;
    });
    palette = [...new Set(palette)];
  }
  return assign(pixels, palette);
}

const dist2 = (a: number, b: number) => {
  const dr = ((a >> 16) & 255) - ((b >> 16) & 255), dg = ((a >> 8) & 255) - ((b >> 8) & 255), db = (a & 255) - (b & 255);
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
};

/** Nearest palette color for every pixel, then the palette ordered by use (most first). */
function assign(pixels: Uint32Array, palette: number[]): Reduced {
  const cache = new Map<number, number>();
  const raw = new Uint8Array(pixels.length);
  const uses = new Array<number>(palette.length).fill(0);
  pixels.forEach((p, i) => {
    let k = cache.get(p);
    if (k === undefined) {
      k = 0;
      for (let j = 1; j < palette.length; j++) if (dist2(p, palette[j]!) < dist2(p, palette[k]!)) k = j;
      cache.set(p, k);
    }
    raw[i] = k;
    uses[k]!++;
  });
  const order = palette.map((_, i) => i).filter((i) => uses[i]! > 0).sort((a, b) => uses[b]! - uses[a]! || palette[a]! - palette[b]!);
  const remap = new Uint8Array(palette.length);
  order.forEach((old, i) => { remap[old] = i; });
  return { palette: order.map((i) => palette[i]!), indexes: raw.map((k) => remap[k]!) };
}

/** IMP-05: every cell of color `from` takes color `into`; `from` leaves the palette. */
export function mergeColors(r: Reduced, from: number, into: number): Reduced {
  if (from === into || from < 0 || into < 0 || from >= r.palette.length || into >= r.palette.length) return r;
  const palette = r.palette.filter((_, i) => i !== from);
  const target = into > from ? into - 1 : into;
  const indexes = r.indexes.map((k) => (k === from ? target : k > from ? k - 1 : k));
  return { palette, indexes };
}

/** IMP-05: change one palette color (e.g. to a yarn's color). Two equal colors are merged. */
export function setPaletteColor(r: Reduced, index: number, rgb: number): Reduced {
  if (index < 0 || index >= r.palette.length) return r;
  const same = r.palette.findIndex((c, i) => i !== index && c === rgb);
  if (same >= 0) return mergeColors(r, index, same);
  const palette = [...r.palette];
  palette[index] = rgb;
  return { ...r, palette };
}

/** Index of the color closest to `rgb` (to pick the background, IMP-05 / CR-04). */
export function nearestIndex(palette: readonly number[], rgb: number): number {
  let k = 0;
  for (let j = 1; j < palette.length; j++) if (dist2(rgb, palette[j]!) < dist2(rgb, palette[k]!)) k = j;
  return k;
}
