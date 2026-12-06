import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Page } from '../components/Page';
import { ChartsView } from '../library/ChartsView';
import { useOpenChartId } from './designRoute';
import { EditorScreen } from './EditorScreen';
import { NewChartWizard } from './NewChartWizard';
import { PixelImportWizard } from './PixelImportWizard';

/**
 * Design tab: the open chart, or the chart list with folders (owner 2026-12-06:
 * charts live in Design, side by side with the projects in Knit; LIB-03/05).
 */
export function DesignPage() {
  const id = useOpenChartId();
  return id ? <EditorScreen chartId={id} /> : <DesignHome />;
}

function DesignHome() {
  const { t } = useTranslation('design');
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);

  return (
    <Page title={t('page.title')}>
      <div className="kg-stack">
        <div className="kg-actions kg-actions--row">
          <button type="button" className="kg-btn kg-btn--primary" onClick={() => setCreating(true)}>{t('home.newChart')}</button>
          <button type="button" className="kg-btn" onClick={() => setImporting(true)}>{t('home.importPixelArt')}</button>
        </div>
        <ChartsView />
      </div>
      {creating && <NewChartWizard onClose={() => setCreating(false)} />}
      {importing && <PixelImportWizard onClose={() => setImporting(false)} />}
    </Page>
  );
}
