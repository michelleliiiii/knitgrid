// Backup folder on a computer (owner 2026-12-11, BKP-01 addition): Chrome and
// Edge can save backups straight into a folder the user picked. Automatic
// backups are written a short quiet time after a change; only the newest
// AUTO_BACKUP_KEEP automatic files are kept. Files the user saved by hand
// ("knitgrid-backup-…") are never deleted.

/** Automatic backups kept in the folder. */
export const AUTO_BACKUP_KEEP = 10;
/** Wait this long after the last change before writing an automatic backup. */
export const AUTO_BACKUP_QUIET_MS = 60_000;

const AUTO_NAME = /^knitgrid-auto-(\d{8}-\d{4})\.zip$/;

export function isAutoBackupName(name: string): boolean {
  return AUTO_NAME.test(name);
}

/** The automatic backup files to delete so that only the newest `keep` stay. */
export function autoBackupsToRemove(names: readonly string[], keep: number = AUTO_BACKUP_KEEP): string[] {
  const auto = names.filter(isAutoBackupName).sort().reverse(); // the date in the name sorts newest first
  return auto.slice(Math.max(0, keep));
}
