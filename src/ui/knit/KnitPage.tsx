import { useTranslation } from 'react-i18next';
import { Page } from '../components/Page';

export function KnitPage() {
  const { t } = useTranslation('knit');
  const { t: tc } = useTranslation('common');
  return (
    <Page title={t('page.title')}>
      <p className="kg-muted">{t('page.intro')}</p>
      <p className="kg-muted">{tc('placeholder.comingSoon', { phase: 4 })}</p>
    </Page>
  );
}
