import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { UUID } from '../../core/model/types';
import { Page } from '../components/Page';
import { Sheet } from '../components/Sheet';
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

type Creating = { step: 'choose' | 'blank' | 'pixel'; folderId: UUID | null } | null;

/**
 * Owner 2026-12-09: "New chart" is on the main list and inside every folder (the
 * chart is made in that folder), and it asks first how to start: a blank chart
 * (CR-01 to CR-06) or a pixel-art picture (IMP-01 to IMP-07).
 */
function DesignHome() {
  const { t } = useTranslation('design');
  const [creating, setCreating] = useState<Creating>(null);
  const close = () => setCreating(null);

  return (
    <Page title={t('page.title')}>
      <ChartsView actions={(folderId) => (
        <div className="kg-actions kg-actions--row kg-design-actions">
          <button type="button" className="kg-btn kg-btn--primary" onClick={() => setCreating({ step: 'choose', folderId })}>{t('home.newChart')}</button>
        </div>
      )} />
      {creating?.step === 'choose' && (
        <Sheet open title={t('home.newChart')} onClose={close}>
          <ul className="kg-list">
            <li>
              <button type="button" className="kg-row" onClick={() => setCreating({ ...creating, step: 'blank' })}>
                <span className="kg-row__main">
                  <span className="kg-row__title">{t('home.blank')}</span>
                  <span className="kg-row__sub">{t('home.blankHint')}</span>
                </span>
              </button>
            </li>
            <li>
              <button type="button" className="kg-row" onClick={() => setCreating({ ...creating, step: 'pixel' })}>
                <span className="kg-row__main">
                  <span className="kg-row__title">{t('home.importPixelArt')}</span>
                  <span className="kg-row__sub">{t('home.pixelHint')}</span>
                </span>
              </button>
            </li>
          </ul>
        </Sheet>
      )}
      {creating?.step === 'blank' && <NewChartWizard folderId={creating.folderId} onClose={close} />}
      {creating?.step === 'pixel' && <PixelImportWizard folderId={creating.folderId} onClose={close} />}
    </Page>
  );
}
