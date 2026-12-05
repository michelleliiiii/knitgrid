import { describe, expect, it } from 'vitest';
import { daysSinceBackup, shouldRemindBackup } from '../../../src/core/library/backupReminder';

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
