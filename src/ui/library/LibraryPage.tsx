import { useTranslation } from 'react-i18next';
import { Page } from '../components/Page';
import { Segmented } from '../components/fields';
import { useSub } from '../app/useSub';
import { GaugesView } from './GaugesView';
import { YarnsView } from './YarnsView';

// Backup moved to Settings; charts moved to the Design tab (owner 2026-12-06).
const SECTIONS = ['yarns', 'gauges'] as const;
type Section = (typeof SECTIONS)[number];

export function LibraryPage() {
  const { t } = useTranslation('library');
  const [section, setSection] = useSub<Section>(SECTIONS, 'yarns');
  return (
    <Page title={t('page.title')}>
      <div className="kg-subnav">
        <Segmented
          label={t('page.sections')} hideLabel value={section} onChange={setSection}
          options={SECTIONS.map((s) => ({ value: s, label: t(`page.${s}`) }))}
        />
      </div>
      {section === 'yarns' && <YarnsView />}
      {section === 'gauges' && <GaugesView />}
    </Page>
  );
}
