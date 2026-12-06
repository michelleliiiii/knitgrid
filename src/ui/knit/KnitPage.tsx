import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Page } from '../components/Page';
import { usePendingStart, useOpenProjectId } from './knitRoute';
import { NewProjectSheet } from './NewProjectSheet';
import { ProjectsView } from './ProjectsView';
import { TrackerScreen } from './TrackerScreen';

/** Knit tab: the open project's tracker, or the project list (KNT-02). */
export function KnitPage() {
  const id = useOpenProjectId();
  return id ? <TrackerScreen projectId={id} /> : <KnitHome />;
}

function KnitHome() {
  const { t } = useTranslation('knit');
  const pending = usePendingStart((s) => s.chartId);
  const clearPending = usePendingStart((s) => s.clear);
  const [creating, setCreating] = useState<{ chartId: string | null } | null>(null);

  // "Start knitting" from a chart opens the form with that chart chosen.
  const form = pending ? { chartId: pending } : creating;
  const closeForm = () => { setCreating(null); clearPending(); };

  return (
    <Page title={t('page.title')}>
      <ProjectsView actions={(
        <>
          <p className="kg-muted kg-design-actions">{t('page.intro')}</p>
          <div className="kg-actions kg-actions--row kg-design-actions">
            <button type="button" className="kg-btn kg-btn--primary" onClick={() => setCreating({ chartId: null })}>{t('list.new')}</button>
          </div>
        </>
      )} />
      {form && <NewProjectSheet key={form.chartId ?? ''} initialChartId={form.chartId} onClose={closeForm} />}
    </Page>
  );
}
