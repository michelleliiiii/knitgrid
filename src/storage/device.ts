// Device-only values (owner 2026-12-11), e.g. the backup folder of a computer.
// IndexedDB can store a folder handle as it is; these values never go into a
// backup file.

import type { KnitGridDb } from './db';

export async function getDeviceValue<T>(db: KnitGridDb, key: string): Promise<T | undefined> {
  return (await db.device.get(key))?.value as T | undefined;
}

export async function setDeviceValue(db: KnitGridDb, key: string, value: unknown): Promise<void> {
  await db.device.put({ key, value });
}

export async function deleteDeviceValue(db: KnitGridDb, key: string): Promise<void> {
  await db.device.delete(key);
}
