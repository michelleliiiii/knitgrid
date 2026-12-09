// Backup reminder (BKP-04): show a banner when data has changed since the last
// export and the configured number of days has passed.

import type { AppSettings, IsoDate } from '../model/types';

const DAY_MS = 24 * 60 * 60 * 1000;

type ReminderFields = Pick<
  AppSettings,
  'backupReminderDays' | 'lastBackupAt' | 'lastChangeAt' | 'firstRunAt' | 'backupReminderDismissedAt'
>;

/**
 * True when the reminder should show. The waiting period starts at the latest
 * of: last backup, "Later" on the banner, first run of the app.
 */
export function shouldRemindBackup(s: ReminderFields, now: IsoDate): boolean {
  if (s.backupReminderDays <= 0 || !s.lastChangeAt) return false;
  const changed = Date.parse(s.lastChangeAt);
  if (s.lastBackupAt && changed <= Date.parse(s.lastBackupAt)) return false;
  const starts = [s.lastBackupAt, s.backupReminderDismissedAt, s.firstRunAt]
    .filter((d): d is string => d !== undefined)
    .map(Date.parse);
  const since = starts.length ? Math.max(...starts) : changed;
  return Date.parse(now) - since >= s.backupReminderDays * DAY_MS;
}

/** Whole days since the last backup, or null if there has never been one. */
export function daysSinceBackup(lastBackupAt: IsoDate | undefined, now: IsoDate): number | null {
  if (!lastBackupAt) return null;
  return Math.floor((Date.parse(now) - Date.parse(lastBackupAt)) / DAY_MS);
}

/**
 * True when something changed after the last backup (or there never was one):
 * then closing the browser page asks first (owner 2026-12-09, BKP-04). Off when
 * the reminder is off.
 */
export function hasUnbackedChanges(s: Pick<ReminderFields, 'backupReminderDays' | 'lastBackupAt' | 'lastChangeAt'>): boolean {
  if (s.backupReminderDays <= 0 || !s.lastChangeAt) return false;
  return !s.lastBackupAt || Date.parse(s.lastChangeAt) > Date.parse(s.lastBackupAt);
}
