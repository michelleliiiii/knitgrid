import { useTranslation } from 'react-i18next';
import { Page } from '../components/Page';

export function SettingsPage() {
  const { t } = useTranslation('settings');
  return (
    <Page title={t('page.title')}>
      <p className="kg-muted">{t('page.intro')}</p>
      <p className="kg-muted">{t('about.version', { version: __APP_VERSION__ })}</p>
    </Page>
  );
}
