// Decoded reference images, by asset id, for the chart canvas (REF-02).

import { loadAsset } from '../../state/assets';

type Entry = { img: HTMLImageElement | null; waiting: Set<() => void> };
const cache = new Map<string, Entry>();

/**
 * The decoded image, or null while it loads (or if it is missing). `onReady`
 * is called once when a loading image becomes available.
 */
export function cachedImage(assetId: string, onReady: () => void): HTMLImageElement | null {
  const hit = cache.get(assetId);
  if (hit) {
    if (!hit.img) hit.waiting.add(onReady);
    return hit.img;
  }
  const entry: Entry = { img: null, waiting: new Set([onReady]) };
  cache.set(assetId, entry);
  void (async () => {
    const asset = await loadAsset(assetId).catch(() => undefined);
    if (!asset) { cache.delete(assetId); return; }
    const url = URL.createObjectURL(new Blob([asset.bytes as Uint8Array<ArrayBuffer>], { type: asset.mimeType }));
    const img = new Image();
    img.onload = () => { entry.img = img; for (const f of entry.waiting) f(); entry.waiting.clear(); };
    img.onerror = () => cache.delete(assetId);
    img.src = url; // kept for the session: images are few and reused
  })();
  return null;
}
