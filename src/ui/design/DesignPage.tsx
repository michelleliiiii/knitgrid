import { useTranslation } from 'react-i18next';
import { Page } from '../components/Page';

export function DesignPage() {
  const { t } = useTranslation('design');
  const { t: tc } = useTranslation('common');
  return (
    <Page title={t('page.title')}>
      <p className="kg-muted">{t('page.intro')}</p>
      <p className="kg-muted">{tc('placeholder.comingSoon', { phase: 2 })}</p>
    </Page>
  );
}
