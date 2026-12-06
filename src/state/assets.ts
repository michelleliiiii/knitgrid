// Reference image assets for the editor (REF-01, REF-04).

import { sha256Hex } from '../core/importexport/sha256';
import type { Asset } from '../core/model/types';
import { deleteUnusedAssets, getAsset, putAsset } from '../storage/assets';
import { getDb } from './db';
import { nowIso } from './ids';
import { useSettings } from './settingsStore';

async function hashHex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const d = new Uint8Array(await subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
    return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return sha256Hex(bytes);
}

/** Stores image bytes as an asset and returns its id (the content hash). */
export async function addImageAsset(bytes: Uint8Array, mimeType: Asset['mimeType']): Promise<string> {
  const id = await hashHex(bytes);
  await putAsset(getDb(), { id, mimeType, bytes, createdAt: nowIso() });
  await useSettings.getState().markChanged();
  return id;
}

export async function loadAsset(id: string): Promise<Asset | undefined> {
  return getAsset(getDb(), id);
}

/** Removes images no chart uses any more; failures are harmless (tried again later). */
export async function cleanUpAssets(): Promise<void> {
  try { await deleteUnusedAssets(getDb()); } catch { /* next time */ }
}
