import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { isFinished, nextRow, previousRow, totalRows } from '../../core/knit/tracker';
import { useLibrary } from '../../state/libraryStore';
import { useTracker } from '../../state/trackerStore';
import { Page } from '../components/Page';
import { closeProjectRoute } from './knitRoute';

/**
 * The tracker (plan §6.9). Step 4.2: opening, the row counter and autosave
 * (KNT-15); the chart view, unit strip and the rest follow in 4.3–4.5.
 */
export function TrackerScreen({ projectId }: { projectId: string }) {
  const { t } = useTranslation('knit');
  const exists = useLibrary((s) => s.projects.some((p) => p.id === projectId));
  const project = useTracker((s) => (s.project?.id === projectId ? s.project : null));
  const update = useTracker((s) => s.update);

  useEffect(() => {
    if (exists) useTracker.getState().open(projectId);
  }, [projectId, exists]);

  const back = () => { void useTracker.getState().close(); closeProjectRoute(); };

  if (!exists) {
    return (
      <Page title={t('page.title')}>
        <p className="kg-empty">{t('tracker.notFound')}</p>
        <button type="button" className="kg-btn" onClick={back}>{t('tracker.back')}</button>
      </Page>
    );
  }
  if (!project) return null;

  const total = totalRows(project);
  const finished = isFinished(project);
  return (
    <section className="kg-editor kg-tracker">
      <header className="kg-editor__top">
        <button type="button" className="kg-btn kg-btn--plain" onClick={back}>{t('tracker.back')}</button>
        <h1 className="kg-editor__title">{project.name}</h1>
      </header>
      <div className="kg-tracker__stage">
        {finished ? <p className="kg-tracker__finished">{t('tracker.finished')}</p> : <p className="kg-muted">{t('tracker.nextStep')}</p>}
      </div>
      <nav className="kg-tracker__bar">
        <button type="button" className="kg-btn" disabled={project.currentRow <= 1} onClick={() => update(previousRow)}>{t('tracker.previous')}</button>
        <span className="kg-tracker__row" role="status">
          {total === null ? t('tracker.rowNoTotal', { row: project.currentRow }) : t('tracker.row', { row: Math.min(project.currentRow, total), total })}
        </span>
        <button type="button" className="kg-btn kg-btn--primary" disabled={finished} onClick={() => update(nextRow)}>{t('tracker.next')}</button>
      </nav>
    </section>
  );
}
