import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { rowStartSide, yForRow } from '../../core/knit/coords';
import { firstOpenUnit, isFinished, nextRow, previousRow, rowUnits, totalRows } from '../../core/knit/tracker';
import { cellAspect } from '../../core/gauge/aspect';
import type { KnitProject } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { useTracker } from '../../state/trackerStore';
import type { RenderChart, TrackerMarks } from '../canvas/renderer';
import { Page } from '../components/Page';
import { EyeIcon, SquareCellsIcon } from '../design/toolIcons';
import { closeProjectRoute } from './knitRoute';
import { TrackerCanvas } from './TrackerCanvas';

/** What the canvas marks for the current row (KNT-04, KNT-07, KNT-08). */
function trackerMarks(p: KnitProject): TrackerMarks {
  const s = p.chart!;
  const finished = isFinished(p);
  const units = rowUnits(p);
  const done = new Set(p.completedUnits);
  const open = firstOpenUnit(p);
  return {
    row: finished ? null : yForRow(p.currentRow, s.height),
    dimFinished: true,
    done: units.filter((u) => done.has(u.index)).flatMap((u) => u.xs),
    current: open === null ? [] : units[open]?.xs ?? [],
    startsAt: rowStartSide(p.currentRow, p.construction, p.startSide),
  };
}

/**
 * The tracker (plan §6.9). Step 4.3: the chart view — Working / Whole (eye
 * button, KNT-04), true proportion or square cells (KNT-05), guide lines every
 * unit from the start side with numbers on all sides (KNT-06), the direction tag
 * (KNT-07) and hatched missing cells (NS-09). Units and the rest follow in 4.4–4.5.
 */
export function TrackerScreen({ projectId }: { projectId: string }) {
  const { t } = useTranslation('knit');
  const exists = useLibrary((s) => s.projects.some((p) => p.id === projectId));
  const project = useTracker((s) => (s.project?.id === projectId ? s.project : null));
  const update = useTracker((s) => s.update);
  const guideThickness = useSettings((s) => s.settings?.guideThickness ?? 2);

  useEffect(() => {
    if (exists) useTracker.getState().open(projectId);
  }, [projectId, exists]);

  const snapshot = project?.chart ?? null;
  const startSide = project?.startSide ?? 'right';
  const unitSize = project?.unitSize ?? 5;
  // The snapshot drawn with the project's start side and unit size (guide lines, KNT-06).
  const renderChart = useMemo<RenderChart | null>(
    () => (snapshot ? { ...snapshot, startSide, guideInterval: unitSize } : null), [snapshot, startSide, unitSize]);
  const marks = useMemo(() => (project?.chart ? trackerMarks(project) : null), [project]);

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
  const square = project.squareCells === true;
  const gauge = project.gauge ?? project.chart?.gauge;
  const aspect = square || !gauge ? 1 : cellAspect(gauge);
  const whole = project.viewMode === 'whole';
  const rowText = total === null ? t('tracker.rowNoTotal', { row: project.currentRow })
    : t('tracker.row', { row: Math.min(project.currentRow, total), total });

  return (
    <section className="kg-editor kg-tracker">
      <header className="kg-editor__top">
        <button type="button" className="kg-btn kg-btn--plain" onClick={back}>{t('tracker.back')}</button>
        <h1 className="kg-editor__title">{project.name}</h1>
        {project.chart && (
          <button type="button" className="kg-icon-btn" aria-pressed={square} title={t('tracker.squareCells')} aria-label={t('tracker.squareCells')}
            onClick={() => update((p) => ({ ...p, squareCells: !square }))}><SquareCellsIcon /></button>
        )}
      </header>
      <div className="kg-tracker__stage">
        {renderChart && marks ? (
          <TrackerCanvas chart={renderChart} aspect={aspect} guideThickness={guideThickness} viewMode={project.viewMode}
            marks={marks} label={t('tracker.chartLabel', { name: project.name })} />
        ) : (
          <p className="kg-tracker__big" aria-hidden="true">{finished ? '' : project.currentRow}</p>
        )}
        {finished && <p className="kg-tracker__finished" role="status">{t('tracker.finished')}</p>}
      </div>
      <nav className="kg-tracker__bar">
        <button type="button" className="kg-btn" disabled={project.currentRow <= 1} onClick={() => update(previousRow)}>{t('tracker.previous')}</button>
        <span className="kg-tracker__row" role="status">{rowText}</span>
        <button type="button" className="kg-btn kg-btn--primary" disabled={finished} onClick={() => update(nextRow)}>{t('tracker.next')}</button>
        {project.chart && (
          <button type="button" className="kg-icon-btn kg-icon-btn--framed" aria-pressed={whole}
            title={whole ? t('tracker.workingView') : t('tracker.wholeView')} aria-label={whole ? t('tracker.workingView') : t('tracker.wholeView')}
            onClick={() => update((p) => ({ ...p, viewMode: whole ? 'working' : 'whole' }))}><EyeIcon /></button>
        )}
      </nav>
    </section>
  );
}
