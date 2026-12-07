// "Delete all data" (SET-05): removes every yarn, gauge, folder, chart, image,
// project, previous version and the Recently deleted bin in one transaction. Settings (language, theme,
// units...) are kept, but the backup bookkeeping is reset.

import { allTables, SETTINGS_ID, type KnitGridDb } from './db';

export async function deleteAllData(db: KnitGridDb): Promise<void> {
  await db.transaction('rw', allTables(db), async () => {
    await Promise.all([
      db.yarns.clear(), db.gauges.clear(), db.folders.clear(), db.charts.clear(),
      db.assets.clear(), db.projects.clear(), db.previousVersions.clear(), db.trash.clear(),
    ]);
    const s = await db.settings.get(SETTINGS_ID);
    if (s) {
      const { lastBackupAt: _b, lastChangeAt: _c, ...rest } = s;
      await db.settings.put(rest);
    }
  });
}
