import { useTranslation } from 'react-i18next';
import { AUTO_BACKUP_KEEP } from '../../core/library/backupFolder';
import { useBackupFolder } from '../../state/backupFolder';
import { useToast } from '../components/Toast';
import { formatDateTime } from '../format';

/**
 * Settings → Backup → Backup folder (owner 2026-12-11). Only where the browser
 * can save into a folder (Chrome and Edge on a computer): choose a folder, then
 * "Back up everything" saves there, and automatic backups can be turned on.
 */
export function BackupFolderSection() {
  const { t, i18n } = useTranslation('library');
  const toast = useToast((s) => s.show);
  const f = useBackupFolder();
  if (!f.supported || !f.loaded) return null;

  const act = (action: () => Promise<unknown>) => () => {
    void action().catch((e: unknown) => { console.error(e); toast(t('backup.folder.failed'), 'error'); });
  };

  return (
    <div className="kg-subsection">
      <h3 className="kg-subsection__title">{t('backup.folder.title')}</h3>
      {f.name === null ? (
        <>
          <p className="kg-muted">{t('backup.folder.intro')}</p>
          <div className="kg-actions">
            <button type="button" className="kg-btn" onClick={act(() => f.choose())}>{t('backup.folder.choose')}</button>
          </div>
        </>
      ) : (
        <>
          <p><strong>{t('backup.folder.current', { name: f.name })}</strong></p>
          <p className="kg-muted">{t('backup.folder.remember')}</p>
          {f.access !== 'granted' && (
            <div className="kg-warning" role="status">
              <p>{t('backup.folder.needsOk')}</p>
              <button type="button" className="kg-btn kg-btn--primary" onClick={act(() => f.allow())}>{t('backup.folder.allow')}</button>
            </div>
          )}
          <label className="kg-check kg-check--plain">
            <input type="checkbox" checked={f.auto} onChange={(e) => { const on = e.target.checked; act(() => f.setAuto(on))(); }} />
            <span>{t('backup.folder.auto')}</span>
          </label>
          <p className="kg-muted">{t('backup.folder.autoHelp', { count: AUTO_BACKUP_KEEP })}</p>
          {f.auto && f.lastAutoAt && (
            <p className="kg-muted">{t('backup.folder.lastAuto', { date: formatDateTime(f.lastAutoAt, i18n.language) })}</p>
          )}
          {f.auto && f.autoFailed && <p className="kg-field__error" role="alert">{t('backup.folder.autoFailed')}</p>}
          <div className="kg-actions kg-actions--row">
            <button type="button" className="kg-btn" onClick={act(() => f.choose())}>{t('backup.folder.change')}</button>
            <button type="button" className="kg-btn kg-btn--danger-plain" onClick={act(() => f.forget())}>{t('backup.folder.forget')}</button>
          </div>
        </>
      )}
    </div>
  );
}
