// Reads a picked picture for the reference image (REF-01): decoded by the
// browser (which also applies the photo's rotation), downscaled so the longest
// side is at most 2048 px, and stored as PNG or JPEG of at most about 5 MB.

import { downscaledSize } from '../../core/chart/referenceImage';
import type { Asset } from '../../core/model/types';

export interface PickedImage { bytes: Uint8Array; mimeType: Asset['mimeType']; width: number; height: number }

export type ImageFileError = 'notImage' | 'tooLarge';

const MAX_BYTES = 5 * 1024 * 1024;

function decode(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('notImage')); };
    img.src = url;
  });
}

function encode(canvas: HTMLCanvasElement, type: Asset['mimeType']): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.9));
}

export async function readImageFile(file: File): Promise<PickedImage | ImageFileError> {
  if (file.type !== 'image/png' && file.type !== 'image/jpeg') return 'notImage';
  let img: HTMLImageElement;
  try { img = await decode(file); } catch { return 'notImage'; }
  if (!img.naturalWidth || !img.naturalHeight) return 'notImage';
  const { width, height } = downscaledSize(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'notImage';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  let type: Asset['mimeType'] = file.type;
  let blob = await encode(canvas, type);
  if (blob && blob.size > MAX_BYTES && type === 'image/png') {
    type = 'image/jpeg';
    blob = await encode(canvas, type);
  }
  if (!blob) return 'notImage';
  if (blob.size > MAX_BYTES) return 'tooLarge';
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mimeType: type, width, height };
}

/** Largest side decoded for pixel-art import (IMP-01); bigger pictures are scaled down without smoothing. */
const IMPORT_MAX_SIDE = 2048;

export interface DecodedImage { width: number; height: number; data: Uint8ClampedArray }

/** Decodes a picture to raw RGBA pixels for the pixel-art import (PNG, JPEG, GIF, WebP). */
export async function decodeForImport(file: File): Promise<DecodedImage | 'notImage'> {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) return 'notImage';
  let img: HTMLImageElement;
  try { img = await decode(file); } catch { return 'notImage'; }
  if (!img.naturalWidth || !img.naturalHeight) return 'notImage';
  const { width, height } = downscaledSize(img.naturalWidth, img.naturalHeight, IMPORT_MAX_SIDE);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 'notImage';
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, width, height);
  return { width, height, data: ctx.getImageData(0, 0, width, height).data };
}
