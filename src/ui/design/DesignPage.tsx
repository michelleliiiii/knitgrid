import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLibrary } from '../../state/libraryStore';
import { Page } from '../components/Page';
import { ChartRow } from '../library/ChartRow';
import { openChart, useOpenChartId } from './designRoute';
import { EditorScreen } from './EditorScreen';
import { NewChartWizard } from './NewChartWizard';
import { PixelImportWizard } from './PixelImportWizard';

/** Design tab: the open chart, or a start screen with New chart and recent charts. */
export function DesignPage() {
  const id = useOpenChartId();
  return id ? <EditorScreen chartId={id} /> : <DesignHome />;
}

function DesignHome() {
  const { t } = useTranslation('design');
  const charts = useLibrary((s) => s.charts);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const recent = [...charts].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 6);

  return (
    <Page title={t('page.title')}>
      <div className="kg-stack">
        <div className="kg-actions kg-actions--row">
          <button type="button" className="kg-btn kg-btn--primary" onClick={() => setCreating(true)}>{t('home.newChart')}</button>
          <button type="button" className="kg-btn" onClick={() => setImporting(true)}>{t('home.importPixelArt')}</button>
        </div>
        {recent.length > 0 ? (
          <section>
            <h2 className="kg-card__title">{t('home.recent')}</h2>
            <ul className="kg-list">
              {recent.map((c) => <ChartRow key={c.id} chart={c} onOpen={() => openChart(c.id)} />)}
            </ul>
          </section>
        ) : (
          <p className="kg-empty">{t('home.empty')}</p>
        )}
      </div>
      {creating && <NewChartWizard onClose={() => setCreating(false)} />}
      {importing && <PixelImportWizard onClose={() => setImporting(false)} />}
    </Page>
  );
}
