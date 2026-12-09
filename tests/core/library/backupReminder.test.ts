import { describe, expect, it } from 'vitest';
import { daysSinceBackup, hasUnbackedChanges, shouldRemindBackup } from '../../../src/core/library/backupReminder';

const day = (d: number) => new Date(Date.UTC(2026, 11, 1 + d, 12)).toISOString();
const base = { backupReminderDays: 7, firstRunAt: day(0) };

describe('backup reminder (BKP-04)', () => {
  it('stays quiet without changes, or when off', () => {
    expect(shouldRemindBackup(base, day(30))).toBe(false);
    expect(shouldRemindBackup({ ...base, backupReminderDays: 0, lastChangeAt: day(1) }, day(30))).toBe(false);
  });

  it('never backed up: reminds once the interval has passed since first run', () => {
    expect(shouldRemindBackup({ ...base, lastChangeAt: day(1) }, day(6))).toBe(false);
    expect(shouldRemindBackup({ ...base, lastChangeAt: day(1) }, day(7))).toBe(true);
  });

  it('backed up: reminds only if data changed after the backup and the interval passed', () => {
    const s = { ...base, lastBackupAt: day(10) };
    expect(shouldRemindBackup({ ...s, lastChangeAt: day(9) }, day(30))).toBe(false);
    expect(shouldRemindBackup({ ...s, lastChangeAt: day(11) }, day(16))).toBe(false);
    expect(shouldRemindBackup({ ...s, lastChangeAt: day(11) }, day(17))).toBe(true);
  });

  it('"Later" waits another interval', () => {
    const s = { ...base, lastChangeAt: day(1), backupReminderDismissedAt: day(8) };
    expect(shouldRemindBackup(s, day(14))).toBe(false);
    expect(shouldRemindBackup(s, day(15))).toBe(true);
  });

  it('counts days since the last backup', () => {
    expect(daysSinceBackup(undefined, day(3))).toBeNull();
    expect(daysSinceBackup(day(1), day(9))).toBe(8);
  });
});

describe('hasUnbackedChanges (ask on closing the page, owner 2026-12-09)', () => {
  const base = { backupReminderDays: 7 };
  it('is false with no changes at all', () => {
    expect(hasUnbackedChanges({ ...base })).toBe(false);
  });
  it('is true when changed and never backed up', () => {
    expect(hasUnbackedChanges({ ...base, lastChangeAt: '2026-12-09T10:00:00Z' })).toBe(true);
  });
  it('is true when changed after the last backup, false when not', () => {
    expect(hasUnbackedChanges({ ...base, lastBackupAt: '2026-12-09T09:00:00Z', lastChangeAt: '2026-12-09T10:00:00Z' })).toBe(true);
    expect(hasUnbackedChanges({ ...base, lastBackupAt: '2026-12-09T10:00:00Z', lastChangeAt: '2026-12-09T10:00:00Z' })).toBe(false);
  });
  it('is false when the reminder is off', () => {
    expect(hasUnbackedChanges({ backupReminderDays: 0, lastChangeAt: '2026-12-09T10:00:00Z' })).toBe(false);
  });
});
