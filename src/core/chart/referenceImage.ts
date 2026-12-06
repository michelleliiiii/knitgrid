// Reference image layer (REF-02, REF-03, owner decisions in CLAUDE.md).
// - While the image is selected ("Adjust image"), it can be moved, scaled,
//   rotated in quarter turns and flipped. These change ONLY the image, never
//   the chart's cells.
// - When the whole chart is rotated or flipped, the image turns with it and
//   stays over the same part of the design.
//
// Sizes are in cell units. One image pixel is `scale` cell widths wide; image
// pixels are square on screen, so in rows one pixel is scale × cellAspect tall
// (cellAspect = cell width / cell height, plan §5.3).

import type { ReferenceImage } from '../model/types';
import type { Transform } from './transform';

export type Rotation = 0 | 90 | 180 | 270;

/** Orientation as "mirror first, then rotate clockwise". */
export interface Orientation { rotation: Rotation; mirrored: boolean }

export function orientationOf(img: ReferenceImage): Orientation {
  return { rotation: img.rotation ?? 0, mirrored: img.mirrored ?? false };
}

const quarter = (r: Rotation) => r / 90;
const toRotation = (q: number): Rotation => ((((q % 4) + 4) % 4) * 90) as Rotation;

/**
 * The orientation after applying `t` on top of `o`.
 * A mirror changes the sense of rotation: flipH ∘ rot(r) = rot(−r) ∘ flipH,
 * and flipV = rot(180°) ∘ flipH.
 */
export function composeOrientation(o: Orientation, t: Transform): Orientation {
  const q = quarter(o.rotation);
  switch (t) {
    case 'rotateCW': return { rotation: toRotation(q + 1), mirrored: o.mirrored };
    case 'rotateCCW': return { rotation: toRotation(q - 1), mirrored: o.mirrored };
    case 'rotate180': return { rotation: toRotation(q + 2), mirrored: o.mirrored };
    case 'flipH': return { rotation: toRotation(-q), mirrored: !o.mirrored };
    case 'flipV': return { rotation: toRotation(2 - q), mirrored: !o.mirrored };
  }
}

/** The image's size as shown on the chart, in cells (width) and rows (height). */
export function footprint(img: ReferenceImage, cellAspect: number): { width: number; height: number } {
  const turned = (img.rotation ?? 0) === 90 || (img.rotation ?? 0) === 270;
  const pw = turned ? img.pixelHeight : img.pixelWidth;
  const ph = turned ? img.pixelWidth : img.pixelHeight;
  return { width: pw * img.scale, height: ph * img.scale * cellAspect };
}

export function centreOf(img: ReferenceImage, cellAspect: number): { x: number; y: number } {
  const f = footprint(img, cellAspect);
  return { x: img.x + f.width / 2, y: img.y + f.height / 2 };
}

/** Places the image so its centre is at (cx, cy). */
function withCentre(img: ReferenceImage, cx: number, cy: number, cellAspect: number): ReferenceImage {
  const f = footprint(img, cellAspect);
  return { ...img, x: cx - f.width / 2, y: cy - f.height / 2 };
}

function withOrientation(img: ReferenceImage, o: Orientation): ReferenceImage {
  return { ...img, rotation: o.rotation, mirrored: o.mirrored };
}

// ---------------------------------------------------------------- image only (REF-03)

export function moveImage(img: ReferenceImage, dx: number, dy: number): ReferenceImage {
  return { ...img, x: img.x + dx, y: img.y + dy };
}

/** New scale, keeping the image's centre in place. */
export function scaleImage(img: ReferenceImage, scale: number, cellAspect: number): ReferenceImage {
  if (!(scale > 0) || !Number.isFinite(scale)) return img;
  const c = centreOf(img, cellAspect);
  return withCentre({ ...img, scale }, c.x, c.y, cellAspect);
}

/** Rotates or flips the image around its own centre. */
export function transformImage(img: ReferenceImage, t: Transform, cellAspect: number): ReferenceImage {
  const c = centreOf(img, cellAspect);
  return withCentre(withOrientation(img, composeOrientation(orientationOf(img), t)), c.x, c.y, cellAspect);
}

export function setImageOpacity(img: ReferenceImage, opacity: number): ReferenceImage {
  return { ...img, opacity: Math.min(1, Math.max(0, opacity)) };
}

// ---------------------------------------------------------------- with the whole chart (ED-10)

/** Where a point of a width × height chart (continuous cell units) goes. */
function mapContinuous(t: Transform, w: number, h: number, x: number, y: number) {
  switch (t) {
    case 'rotateCW': return { x: h - y, y: x };
    case 'rotateCCW': return { x: y, y: w - x };
    case 'rotate180': return { x: w - x, y: h - y };
    case 'flipH': return { x: w - x, y };
    case 'flipV': return { x, y: h - y };
  }
}

/**
 * The image when the whole chart (hostW × hostH cells) is rotated or flipped:
 * it turns the same way and its centre goes to the matching place.
 */
export function transformImageWithChart(
  img: ReferenceImage, t: Transform, hostW: number, hostH: number, cellAspect: number,
): ReferenceImage {
  const c = centreOf(img, cellAspect);
  const n = mapContinuous(t, hostW, hostH, c.x, c.y);
  return withCentre(withOrientation(img, composeOrientation(orientationOf(img), t)), n.x, n.y, cellAspect);
}

// ---------------------------------------------------------------- adding and adjusting (REF-01 to REF-04)

/** Longest side of a stored reference image (REF-01). */
export const MAX_IMAGE_SIDE = 2048;
/** Default opacity (REF-02, assumption A-03). */
export const DEFAULT_IMAGE_OPACITY = 0.4;

/** The stored size of a w × h picture: the longest side at most `max` px. */
export function downscaledSize(w: number, h: number, max = MAX_IMAGE_SIDE): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/**
 * A new reference image fitted inside the chart (chartW × chartH cells) and
 * centred on it, at the default opacity.
 */
export function placeNewImage(
  assetId: string, pixelWidth: number, pixelHeight: number, chartW: number, chartH: number, cellAspect: number,
): ReferenceImage {
  const scale = Math.min(chartW / pixelWidth, chartH / (pixelHeight * cellAspect));
  const width = pixelWidth * scale, height = pixelHeight * scale * cellAspect;
  return {
    assetId, pixelWidth, pixelHeight, scale,
    x: (chartW - width) / 2, y: (chartH - height) / 2,
    opacity: DEFAULT_IMAGE_OPACITY, visible: true,
  };
}

/**
 * The scale kept within sensible limits: the image is at least 1 cell and at
 * most 4000 cells on its longest side.
 */
export function clampScale(img: ReferenceImage, scale: number): number {
  const longest = Math.max(img.pixelWidth, img.pixelHeight);
  return Math.min(4000 / longest, Math.max(1 / longest, scale));
}

/** Scales by a factor around the centre, within the limits. */
export function scaleImageBy(img: ReferenceImage, factor: number, cellAspect: number): ReferenceImage {
  return scaleImage(img, clampScale(img, img.scale * factor), cellAspect);
}

export type ImageGrab = 'move' | 'scale';

/**
 * What a touch at `p` (cell units) grabs in "Adjust image": a corner handle
 * (within `handle` cell widths) scales, inside the image moves, outside nothing.
 */
export function grabImage(img: ReferenceImage, p: { x: number; y: number }, cellAspect: number, handle: number): ImageGrab | null {
  const f = footprint(img, cellAspect);
  const corners = [[img.x, img.y], [img.x + f.width, img.y], [img.x, img.y + f.height], [img.x + f.width, img.y + f.height]];
  // Distances on screen: one row is 1 / cellAspect cell widths tall.
  if (corners.some(([cx, cy]) => Math.hypot(p.x - cx!, (p.y - cy!) / cellAspect) <= handle)) return 'scale';
  if (p.x >= img.x && p.x <= img.x + f.width && p.y >= img.y && p.y <= img.y + f.height) return 'move';
  return null;
}

/**
 * Dragging a corner handle from `from` to `to` (cell units): the image grows or
 * shrinks around its centre by the change in distance from the centre.
 */
export function scaleByDrag(
  start: ReferenceImage, from: { x: number; y: number }, to: { x: number; y: number }, cellAspect: number,
): ReferenceImage {
  const c = centreOf(start, cellAspect);
  const d = (p: { x: number; y: number }) => Math.hypot(p.x - c.x, (p.y - c.y) / cellAspect);
  const d0 = d(from);
  if (d0 < 1e-6) return start;
  return scaleImageBy(start, d(to) / d0, cellAspect);
}

/** Asset ids that no chart (or saved previous version of one) uses any more (REF-04). */
export function unusedAssetIds(assetIds: readonly string[], charts: readonly { referenceImage: ReferenceImage | null }[]): string[] {
  const used = new Set(charts.map((c) => c.referenceImage?.assetId).filter((id): id is string => !!id));
  return assetIds.filter((id) => !used.has(id));
}
