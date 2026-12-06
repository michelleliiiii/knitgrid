import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, type AppLanguage, type LengthUnit } from '../../core/model/types';
import { deleteAllData } from '../../storage/maintenance';
import { getDb } from '../../state/db';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { isStandalone } from '../app/display';
import { BackupView } from '../backup/BackupView';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Page } from '../components/Page';
import { Segmented, SelectField, Toggle } from '../components/fields';
import { useToast } from '../components/Toast';
import { formatNumber } from '../format';

const REMINDER_DAYS = ['0', '3', '7', '14', '30'] as const;
const THICKNESS = ['1', '2', '3', '4', '6'] as const;

/** Settings (SET-01, SET-03 to SET-05; storage status BKP-05; install help BKP-06). */
export function SettingsPage() {
  const { t, i18n } = useTranslation('settings');
  const { t: tc } = useTranslation('common');
  const toast = useToast((s) => s.show);
  const { settings, storage, update, refreshStorageStatus } = useSettings();
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [installed] = useState(isStandalone);

  useEffect(() => { void refreshStorageStatus(); }, [refreshStorageStatus]);

  if (!settings) return null;

  const save = (patch: Parameters<typeof update>[0]) =>
    update(patch).catch((e: unknown) => { console.error(e); toast(tc('errors.saveFailed'), 'error'); });

  const setLanguage = (language: AppLanguage) => {
    void i18n.changeLanguage(language); // SET-01: applies at once, no reload
    void save({ language });
  };

  const deleteEverything = async () => {
    setDeleteStep(0);
    try {
      await deleteAllData(getDb());
      await useLibrary.getState().load();
      await useSettings.getState().load();
      toast(t('danger.done'));
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    }
  };

  const mb = (bytes: number) => formatNumber(bytes / 1_000_000, i18n.language, bytes < 10_000_000 ? 1 : 0);

  return (
    <Page title={t('page.title')}>
      <div className="kg-stack kg-settings">
        <section className="kg-card">
          <h2 className="kg-card__title">{t('general.title')}</h2>
          <SelectField
            label={t('general.language')} value={settings.language} onChange={setLanguage}
            options={LANGUAGES.map((l) => ({ value: l, label: t(`general.languages.${l}`) }))}
          />
          <Segmented
            label={t('general.lengthUnit')} value={settings.lengthUnit}
            onChange={(lengthUnit: LengthUnit) => void save({ lengthUnit })}
            options={[{ value: 'cm', label: t('general.cm') }, { value: 'in', label: t('general.in') }]}
          />
          <SelectField
            label={t('general.guideThickness')} value={String(settings.guideThickness)}
            onChange={(v) => void save({ guideThickness: Number(v) })}
            hint={t('general.guideThicknessHint')}
            options={THICKNESS.map((n) => ({ value: n, label: t('general.px', { count: Number(n) }) }))}
          />
          <Toggle
            label={t('general.keepAwake')} checked={settings.keepAwake} hint={t('general.keepAwakeHint')}
            onChange={(keepAwake) => void save({ keepAwake })}
          />
        </section>

        <section className="kg-card">
          <h2 className="kg-card__title">{t('storage.title')}</h2>
          {installed ? (
            <>
              <p>{t('storage.app.where')}</p>
              <p>{t('storage.app.keep')}</p>
              <p>{t('storage.app.backup')}</p>
            </>
          ) : (
            <>
              <p>{t('storage.browser.where')}</p>
              <p>{t('storage.browser.risk')}</p>
              <p>{t('storage.browser.backup')}</p>
              <p className="kg-muted">
                {settings.backupReminderDays > 0
                  ? t('storage.browser.reminderOn', { count: settings.backupReminderDays })
                  : t('storage.browser.reminderOff')}
              </p>
              <p className="kg-muted">{t('storage.browser.install')}</p>
            </>
          )}
          {storage?.usageBytes != null && (
            <p className="kg-muted">{t('storage.usage', { used: mb(storage.usageBytes) })}</p>
          )}
        </section>

        <section className="kg-card" id="kg-backup">
          <h2 className="kg-card__title">{t('backup.title')}</h2>
          <SelectField
            label={t('backup.reminderLabel')} value={String(settings.backupReminderDays)}
            onChange={(v) => void save({ backupReminderDays: Number(v) })}
            options={REMINDER_DAYS.map((d) => ({
              value: d, label: d === '0' ? t('backup.off') : t('backup.everyDays', { count: Number(d) }),
            }))}
          />
          <BackupView />
        </section>

        {!installed && (
          <section className="kg-card">
            <h2 className="kg-card__title">{t('install.title')}</h2>
            <ol className="kg-steps">
              <li>{t('install.step1')}</li>
              <li>{t('install.step2')}</li>
              <li>{t('install.step3')}</li>
            </ol>
            <p className="kg-muted">{t('install.why')}</p>
          </section>
        )}

        <section className="kg-card">
          <h2 className="kg-card__title">{t('about.title')}</h2>
          <p className="kg-muted">{t('about.version', { version: __APP_VERSION__ })}</p>
        </section>

        <section className="kg-card kg-card--danger">
          <h2 className="kg-card__title">{t('danger.title')}</h2>
          <p className="kg-muted">{t('danger.explain')}</p>
          <button type="button" className="kg-btn kg-btn--danger" onClick={() => setDeleteStep(1)}>{t('danger.deleteAll')}</button>
        </section>
      </div>

      <ConfirmDialog
        open={deleteStep === 1} title={t('danger.step1Title')}
        confirmLabel={t('danger.continue')} cancelLabel={t('danger.backupFirst')}
        onCancel={() => { setDeleteStep(0); document.getElementById('kg-backup')?.scrollIntoView({ behavior: 'smooth' }); }}
        onConfirm={() => setDeleteStep(2)}
      >
        <p>{t('danger.step1Text')}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={deleteStep === 2} danger title={t('danger.step2Title')}
        confirmLabel={t('danger.deleteAll')} onCancel={() => setDeleteStep(0)} onConfirm={() => void deleteEverything()}
      >
        <p>{t('danger.step2Text')}</p>
      </ConfirmDialog>
    </Page>
  );
}
