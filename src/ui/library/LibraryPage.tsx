import { useTranslation } from 'react-i18next';
import { Page } from '../components/Page';

export function LibraryPage() {
  const { t } = useTranslation('library');
  return (
    <Page title={t('page.title')}>
      <p className="kg-muted">{t('page.intro')}</p>
    </Page>
  );
}
