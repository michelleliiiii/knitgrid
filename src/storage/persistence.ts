// Persistent storage request and status (BKP-05, plan §9).
// Takes the StorageManager as a parameter so it can be tested; in the app pass
// `navigator.storage` (which is undefined on very old browsers).

type StorageLike = Pick<StorageManager, 'persist' | 'persisted' | 'estimate'>;

export interface StorageStatus {
  /** null = the browser cannot tell / does not support it. */
  persisted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
}

/** Asks the browser to protect stored data from eviction. Resolves null if unsupported. */
export async function requestPersistentStorage(storage: Partial<StorageLike> | undefined): Promise<boolean | null> {
  if (!storage?.persist) return null;
  try {
    if (storage.persisted && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return null;
  }
}

export async function getStorageStatus(storage: Partial<StorageLike> | undefined): Promise<StorageStatus> {
  const status: StorageStatus = { persisted: null, usageBytes: null, quotaBytes: null };
  try {
    if (storage?.persisted) status.persisted = await storage.persisted();
  } catch { /* leave null */ }
  try {
    if (storage?.estimate) {
      const e = await storage.estimate();
      status.usageBytes = e.usage ?? null;
      status.quotaBytes = e.quota ?? null;
    }
  } catch { /* leave null */ }
  return status;
}
