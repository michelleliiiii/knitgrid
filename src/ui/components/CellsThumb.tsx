import { useEffect, useRef } from 'react';
import type { PaletteColor } from '../../core/model/types';

interface Props {
  width: number;
  height: number;
  cells: Uint8Array;
  palette: PaletteColor[];
  /** Longest side in CSS pixels. */
  size: number;
  /** Cell width ÷ cell height (true stitch shape, LIB-03); default square. */
  aspect?: number;
}

/**
 * A small picture of cells, one pixel per cell, scaled up (KNT-02 thumbnails).
 * Ids that are not palette colors (missing stitches, transparent) stay empty.
 */
export function CellsThumb({ width, height, cells, palette, size, aspect = 1 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    cv.width = width;
    cv.height = height;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(width, height);
    const colors = new Map(palette.map((p) => [p.id, parseInt(p.hex.slice(1), 16)]));
    cells.forEach((v, i) => {
      const n = colors.get(v);
      if (n !== undefined) img.data.set([(n >> 16) & 255, (n >> 8) & 255, n & 255, 255], i * 4);
    });
    ctx.putImageData(img, 0, 0);
  }, [width, height, cells, palette]);
  const scale = size / Math.max(width * aspect, height);
  return <canvas ref={ref} className="kg-cells-thumb" aria-hidden="true"
    style={{ width: Math.max(1, width * aspect * scale), height: Math.max(1, height * scale) }} />;
}
