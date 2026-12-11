import { describe, expect, it } from 'vitest';
import { autoBackupFileName, backupFileName } from '../../../src/core/importexport/backupFormat';
import { AUTO_BACKUP_KEEP, autoBackupsToRemove, isAutoBackupName } from '../../../src/core/library/backupFolder';

describe('backup folder (owner 2026-12-11)', () => {
  it('names automatic backups apart from the ones saved by hand', () => {
    const d = new Date(2026, 11, 5, 9, 7);
    expect(autoBackupFileName(d)).toBe('knitgrid-auto-20261205-0907.zip');
    expect(backupFileName(d)).toBe('knitgrid-backup-20261205-0907.zip');
    expect(isAutoBackupName(autoBackupFileName(d))).toBe(true);
    expect(isAutoBackupName(backupFileName(d))).toBe(false);
  });

  it('keeps the newest automatic backups and never touches other files', () => {
    const names = [
      'knitgrid-auto-20261201-1000.zip', 'knitgrid-auto-20261203-0800.zip', 'knitgrid-auto-20261202-2359.zip',
      'knitgrid-backup-20261101-0900.zip', 'notes.txt', 'knitgrid-auto-20261204-1200.zip.part',
    ];
    expect(autoBackupsToRemove(names, 2)).toEqual(['knitgrid-auto-20261201-1000.zip']);
    expect(autoBackupsToRemove(names, 3)).toEqual([]);
    expect(autoBackupsToRemove(names, 0)).toEqual([
      'knitgrid-auto-20261203-0800.zip', 'knitgrid-auto-20261202-2359.zip', 'knitgrid-auto-20261201-1000.zip',
    ]);
  });

  it('keeps 10 by default', () => {
    expect(AUTO_BACKUP_KEEP).toBe(10);
    const names = Array.from({ length: 12 }, (_, i) => `knitgrid-auto-202612${String(i + 1).padStart(2, '0')}-0000.zip`);
    expect(autoBackupsToRemove(names)).toEqual(['knitgrid-auto-20261202-0000.zip', 'knitgrid-auto-20261201-0000.zip']);
  });
});
