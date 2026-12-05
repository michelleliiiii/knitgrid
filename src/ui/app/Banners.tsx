import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { shouldRemindBackup } from '../../core/library/backupReminder';
import { nowIso } from '../../state/ids';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { useBackupExport } from '../backup/useBackupExport';

const INSTALL_DISMISSED_KEY = 'knitgrid.installHintDismissed';

/** iPhone or iPad Safari, not yet opened from the Home Screen (BKP-06, plan §9). */
function needsInstallHint(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  let dismissed = false;
  try { dismissed = localStorage.getItem(INSTALL_DISMISSED_KEY) === '1'; } catch { /* private mode */ }
  return ios && !standalone && !dismissed;
}

/** Start-up banners: install hint (BKP-06) and backup reminder (BKP-04). */
export function Banners() {
  const { t } = useTranslation('settings');
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  const hasData = useLibrary((s) => s.yarns.length + s.gauges.length + s.charts.length + s.projects.length > 0);
  const [install, setInstall] = useState(needsInstallHint);
  const [reminderHidden, setReminderHidden] = useState(false);
  const { exportNow, busy, prompt } = useBackupExport(() => setReminderHidden(true));

  const remind = !reminderHidden && hasData && settings !== null && shouldRemindBackup(settings, nowIso());

  const dismissInstall = () => {
    setInstall(false);
    try { localStorage.setItem(INSTALL_DISMISSED_KEY, '1'); } catch { /* ignore */ }
  };

  const later = () => {
    setReminderHidden(true);
    void update({ backupReminderDismissedAt: nowIso() }).catch((e: unknown) => console.error(e));
  };

  if (!install && !remind) return prompt;
  return (
    <>
      <div className="kg-banners">
        {install && (
          <div className="kg-banner kg-banner--inline" role="status">
            <span className="kg-banner__text">{t('install.banner')}</span>
            <button type="button" className="kg-btn" onClick={() => { window.location.hash = '#/settings'; dismissInstall(); }}>
              {t('install.how')}
            </button>
            <button type="button" className="kg-btn kg-btn--plain" onClick={dismissInstall}>{t('install.notNow')}</button>
          </div>
        )}
        {remind && (
          <div className="kg-banner kg-banner--inline" role="status">
            <span className="kg-banner__text">
              {settings?.lastBackupAt ? t('backup.reminder.text') : t('backup.reminder.never')}
            </span>
            <button type="button" className="kg-btn kg-btn--primary" disabled={busy} onClick={() => void exportNow()}>
              {t('backup.reminder.now')}
            </button>
            <button type="button" className="kg-btn kg-btn--plain" onClick={later}>{t('backup.reminder.later')}</button>
          </div>
        )}
      </div>
      {prompt}
    </>
  );
}
