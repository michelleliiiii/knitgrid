import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { rowStartSide, yForRow } from '../../core/knit/coords';
import {
  allUnitsDone, firstOpenUnit, goToRow, isFinished, markAllDone, nextRow, previousRow, resetRow, restoreRowState,
  rowStitchChange, rowStitchCount, rowState, rowUnits, setStitchCounter, stepStitchCounter, stitchCounterMax,
  toggleUnit, totalRows,
} from '../../core/knit/tracker';
import { cellAspect } from '../../core/gauge/aspect';
import type { KnitProject } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { useTracker } from '../../state/trackerStore';
import type { RenderChart, TrackerMarks } from '../canvas/renderer';
import { TextField, Toggle } from '../components/fields';
import { Page } from '../components/Page';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { EyeIcon, SquareCellsIcon } from '../design/toolIcons';
import { closeProjectRoute } from './knitRoute';
import { TrackerCanvas } from './TrackerCanvas';
import { UnitStrip } from './UnitStrip';

const UNDO_MS = 5000;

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

const current = () => useTracker.getState().project;

/**
 * The tracker (plan §6.9): unit strip and row tools at the top (KNT-08, KNT-13),
 * the chart in the middle (KNT-04 to KNT-07), and Prev / row counter (jump) /
 * Next / eye at the bottom (KNT-09). Every row change can be undone for 5 s
 * (KNT-10). Screen lock and keep-awake follow in 4.5.
 */
export function TrackerScreen({ projectId }: { projectId: string }) {
  const { t } = useTranslation('knit');
  const exists = useLibrary((s) => s.projects.some((p) => p.id === projectId));
  const project = useTracker((s) => (s.project?.id === projectId ? s.project : null));
  const update = useTracker((s) => s.update);
  const guideThickness = useSettings((s) => s.settings?.guideThickness ?? 2);
  const toast = useToast((s) => s.show);
  const [menu, setMenu] = useState(false);
  const [jumping, setJumping] = useState(false);
  const [jumpText, setJumpText] = useState('');
  const [editingCount, setEditingCount] = useState<string | null>(null);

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

  /** KNT-09, KNT-10: change the row, then offer Undo for 5 seconds. */
  const move = (change: (p: KnitProject) => KnitProject) => {
    const before = current();
    if (!before) return;
    const saved = rowState(before);
    update(change);
    const after = current();
    if (!after || after.currentRow === saved.currentRow) return;
    toast(isFinished(after) ? t('tracker.movedToFinished') : t('tracker.movedTo', { row: after.currentRow }), 'info', {
      ms: UNDO_MS,
      action: { label: t('tracker.undo'), run: () => update((p) => restoreRowState(p, saved)) },
    });
  };

  /** Unit changes; with auto-advance on, finishing the row moves on (KNT-09). */
  const changeUnits = (change: (p: KnitProject) => KnitProject) => {
    update(change);
    const after = current();
    if (after && useSettings.getState().settings?.autoAdvance && allUnitsDone(after)) move(nextRow);
  };

  const total = totalRows(project);
  const finished = isFinished(project);
  const square = project.squareCells === true;
  const gauge = project.gauge ?? project.chart?.gauge;
  const aspect = square || !gauge ? 1 : cellAspect(gauge);
  const whole = project.viewMode === 'whole';
  const ready = project.chart ? allUnitsDone(project) : true;
  const counting = project.stitchInRow !== null;
  const max = stitchCounterMax(project);
  const stitches = project.chart && !finished ? rowStitchCount(project) : null;
  const change = project.chart && !finished ? rowStitchChange(project) : null;
  const changeText = change ? t('tracker.change', { change: change > 0 ? `+${change}` : `−${-change}` }) : '';
  const rowText = finished ? t('tracker.finished')
    : total === null ? t('tracker.rowNoTotal', { row: project.currentRow }) : t('tracker.row', { row: project.currentRow, total });
  const jumpMax = total ?? 99999;
  const jumpValue = Number(jumpText);
  const jumpError = jumpText === '' || !Number.isInteger(jumpValue) || jumpValue < 1 || jumpValue > jumpMax
    ? t('tracker.jumpError', { max: jumpMax }) : null;

  const commitCount = () => {
    if (editingCount !== null && editingCount !== '') update((p) => setStitchCounter(p, Number(editingCount)));
    setEditingCount(null);
  };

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

      {!finished && (
        <div className="kg-tracker__top">
          <div className="kg-tracker__tools">
            {counting ? (
              <div className="kg-counter" role="group" aria-label={t('tracker.stitchCounter')}>
                <button type="button" className="kg-btn kg-counter__btn" aria-label={t('tracker.stitchMinus')} title={t('tracker.stitchMinus')}
                  disabled={project.stitchInRow === 0} onClick={() => update((p) => stepStitchCounter(p, -1))}>−</button>
                {editingCount === null ? (
                  <button type="button" className="kg-counter__value" aria-label={t('tracker.stitchValue')}
                    onClick={() => setEditingCount(String(project.stitchInRow ?? 0))}>
                    {project.stitchInRow}{max !== null && <span className="kg-counter__max"> {t('tracker.stitchMax', { max })}</span>}
                  </button>
                ) : (
                  <input className="kg-input kg-counter__input" inputMode="numeric" autoFocus aria-label={t('tracker.stitchValue')}
                    value={editingCount} onChange={(e) => setEditingCount(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    onBlur={commitCount} onKeyDown={(e) => { if (e.key === 'Enter') commitCount(); if (e.key === 'Escape') setEditingCount(null); }} />
                )}
                <button type="button" className="kg-btn kg-counter__btn" aria-label={t('tracker.stitchPlus')} title={t('tracker.stitchPlus')}
                  disabled={max !== null && (project.stitchInRow ?? 0) >= max} onClick={() => update((p) => stepStitchCounter(p, 1))}>+</button>
              </div>
            ) : <span />}
            <button type="button" className="kg-icon-btn kg-icon-btn--framed" aria-label={t('tracker.rowMenu')} title={t('tracker.rowMenu')}
              onClick={() => setMenu(true)}>⋯</button>
          </div>
          {project.chart && <UnitStrip project={project} onToggle={(i) => changeUnits((p) => toggleUnit(p, i))} />}
        </div>
      )}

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
        <button type="button" className="kg-btn kg-tracker__prev" disabled={project.currentRow <= 1} onClick={() => move(previousRow)}
          aria-label={t('tracker.previous')} title={t('tracker.previous')}>‹</button>
        <button type="button" className="kg-tracker__row" title={t('tracker.jumpHint')}
          onClick={() => { setJumpText(String(Math.min(project.currentRow, jumpMax))); setJumping(true); }}>
          <span role="status">{rowText}</span>
          {stitches !== null && <span className="kg-tracker__stitches">{t('tracker.stitches', { count: stitches })} {changeText}</span>}
        </button>
        <button type="button" className={`kg-btn kg-tracker__next${ready && !finished ? ' kg-btn--primary kg-tracker__next--ready' : ''}`} disabled={finished}
          onClick={() => move(nextRow)} aria-label={t('tracker.next')} title={t('tracker.next')}>{t('tracker.nextShort')} ›</button>
        {project.chart && (
          <button type="button" className="kg-icon-btn kg-icon-btn--framed" aria-pressed={whole}
            title={whole ? t('tracker.workingView') : t('tracker.wholeView')} aria-label={whole ? t('tracker.workingView') : t('tracker.wholeView')}
            onClick={() => update((p) => ({ ...p, viewMode: whole ? 'working' : 'whole' }))}><EyeIcon /></button>
        )}
      </nav>

      <Sheet open={menu} title={t('tracker.rowMenuTitle', { row: project.currentRow })} onClose={() => setMenu(false)}>
        <div className="kg-actions">
          {project.chart && (
            <>
              <button type="button" className="kg-btn kg-btn--block" disabled={ready}
                onClick={() => { setMenu(false); changeUnits(markAllDone); }}>{t('tracker.markAllDone')}</button>
              <button type="button" className="kg-btn kg-btn--block" disabled={project.completedUnits.length === 0}
                onClick={() => { setMenu(false); update(resetRow); }}>{t('tracker.resetRow')}</button>
            </>
          )}
          <Toggle label={t('tracker.stitchCounterOn')} hint={t('tracker.stitchCounterHint')} checked={counting}
            onChange={(on) => update((p) => ({ ...p, stitchInRow: on ? 0 : null }))} />
        </div>
      </Sheet>

      <Sheet open={jumping} title={t('tracker.jumpTitle')} onClose={() => setJumping(false)} submitLabel={t('tracker.jump')}
        submitDisabled={!!jumpError} onSubmit={() => { setJumping(false); move((p) => goToRow(p, jumpValue)); }}>
        {jumping && (
          <TextField label={t('tracker.jumpLabel', { max: jumpMax })} value={jumpText} inputMode="decimal" maxLength={5} autoFocus
            normalize={(v) => v.replace(/\D/g, '').slice(0, 5)} onChange={setJumpText} error={jumpError} />
        )}
      </Sheet>
    </section>
  );
}
