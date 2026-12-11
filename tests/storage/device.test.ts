import { describe, expect, it } from 'vitest';
import { deleteDeviceValue, getDeviceValue, setDeviceValue } from '../../src/storage/device';
import { deleteAllData } from '../../src/storage/maintenance';
import { exportBackup } from '../../src/storage/backup';
import { freshDb } from './helpers';

describe('device values (backup folder, owner 2026-12-11)', () => {
  it('stores, reads and deletes a value', async () => {
    const db = freshDb();
    expect(await getDeviceValue(db, 'backupFolder')).toBeUndefined();
    await setDeviceValue(db, 'backupFolder', { name: 'Backups', auto: true });
    expect(await getDeviceValue(db, 'backupFolder')).toEqual({ name: 'Backups', auto: true });
    await deleteDeviceValue(db, 'backupFolder');
    expect(await getDeviceValue(db, 'backupFolder')).toBeUndefined();
  });

  it('is kept by "Delete all data" and not written into backups', async () => {
    const db = freshDb();
    await setDeviceValue(db, 'backupFolder', { name: 'Backups', auto: false });
    await deleteAllData(db);
    expect(await getDeviceValue(db, 'backupFolder')).toEqual({ name: 'Backups', auto: false });
    const backup = await exportBackup(db, { now: new Date(2026, 11, 11), appVersion: 'test' });
    expect(new TextDecoder().decode(backup.bytes)).not.toContain('Backups');
  });
});
