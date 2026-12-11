import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { oppositeSide, rowStartSide, yForRow } from '../../core/knit/coords';
import { reverseColors } from '../../core/knit/doubleSided';
import {
  allUnitsDone, firstOpenUnit, isFinished, isReversedRow, progress, nextRow, previousRow, rowStitchChange, rowStitchCount, rowUnits,
  setStitchCounter, stepStitchCounter, stitchCounterMax, toggleUnit, totalRows,
} from '../../core/knit/tracker';
import { cellAspect } from '../../core/gauge/aspect';
import { MAX_PROJECT_NOTES, notesAtRow, setProjectNotes } from '../../core/knit/rowNotes';
import { tagEnd, tagsAtRow } from '../../core/knit/tags';
import type { KnitProject } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { useTracker } from '../../state/trackerStore';
import type { RenderChart, TrackerMarks } from '../canvas/renderer';
import { Page } from '../components/Page';
import { Sheet } from '../components/Sheet';
import { Segmented, TextField } from '../components/fields';
import { EyeIcon, EyeOffIcon, GearIcon, TagIcon } from '../design/toolIcons';
import { CounterPanel } from './CounterPanel';
import { closeProjectRoute } from './knitRoute';
import { ProjectSettingsSheet } from './ProjectSettingsSheet';
import { NoteIcon, TagsSheet } from './TagsSheet';
import { TrackerCanvas } from './TrackerCanvas';
import { UnitStrip } from './UnitStrip';
import { useWakeLock } from './useWakeLock';

/** Double-sided projects (owner 2026-12-11): the knitted chart, or one of the two charts it was made from. */
type SideView = 'both' | 'front' | 'back';

/**
 * What the canvas marks for the current row (KNT-04, KNT-07, KNT-08). On the
 * front or back chart of a double-sided project the stitches of the knitted
 * chart are shown on their column (pair i = front column i = back column w-1-i).
 */
function trackerMarks(p: KnitProject, side: SideView): TrackerMarks {
  const s = p.chart!;
  const finished = isFinished(p);
  const units = p.unitsOff ? [] : rowUnits(p);
  const done = new Set(p.completedUnits);
  const open = p.unitsOff ? null : firstOpenUnit(p);
  const half = s.width / 2;
  const onSide = (xs: number[]) => (side === 'both' ? xs
    : [...new Set(xs.map((x) => (side === 'front' ? Math.floor(x / 2) : half - 1 - Math.floor(x / 2))))]);
  const startsAt = rowStartSide(p.currentRow, p.construction, p.startSide);
  return {
    row: finished ? null : yForRow(p.currentRow, s.height),
    dimFinished: true,
    hideOthers: p.viewMode === 'working',
    done: onSide(units.filter((u) => done.has(u.index)).flatMap((u) => u.xs)),
    current: onSide(open === null ? [] : units[open]?.xs ?? []),
    // Seen from the back, the row starts on the other side.
    startsAt: side === 'back' ? oppositeSide(startsAt) : startsAt,
    // KNT-14: tags as bars at the chart sides (storage rows; row 1 is the bottom row).
    tags: p.tags.filter((tag) => tag.fromRow <= s.height).map((tag) => ({
      y0: yForRow(Math.min(tagEnd(tag, p.currentRow), s.height), s.height), y1: yForRow(tag.fromRow, s.height), color: tag.colorHex ?? null,
    })),
  };
}

/** Asked once a project becomes finished (owner 2026-12-06): add a note to the project? */
function FinishNoteSheet({ project, update, onClose }: {
  project: KnitProject; update: (change: (p: KnitProject) => KnitProject) => void; onClose: () => void;
}) {
  const { t } = useTranslation('knit');
  const [text, setText] = useState(project.notes ?? '');
  return (
    <Sheet open title={t('notes.finishTitle')} onClose={onClose} submitLabel={t('notes.finishSave')}
      onSubmit={() => { update((p) => setProjectNotes(p, text)); onClose(); }}>
      <p>{t('notes.finishText')}</p>
      <TextField label={t('notes.projectNotes')} value={text} onChange={setText} multiline maxLength={MAX_PROJECT_NOTES} autoFocus
        placeholder={t('notes.finishPlaceholder')} />
    </Sheet>
  );
}

/**
 * The tracker (plan §6.9, owner's layout 2026-12-06): back, name and the gear
 * (project settings) on top; the row as color runs per unit (KNT-08) and the
 * stitch counter (KNT-13) below it; the chart (KNT-04 to KNT-07); and
 * ‹ / row / Next › / eye (only the current row) at the bottom (KNT-09).
 * 720 px and wider (landscape, PC; plan §7.2): the counter, project info and the
 * row controls move to a side panel beside the chart. Row tags (KNT-14, KNT-17):
 * tag button in the header, chips for the current row, bars at the chart sides.
 * Counter-only projects show the big counter panel instead (KNT-16). The screen stays on while a
 * project is open (KNT-12).
 */
export function TrackerScreen({ projectId }: { projectId: string }) {
  const { t } = useTranslation('knit');
  const exists = useLibrary((s) => s.projects.some((p) => p.id === projectId));
  const project = useTracker((s) => (s.project?.id === projectId ? s.project : null));
  const update = useTracker((s) => s.update);
  const guideThickness = useSettings((s) => s.settings?.guideThickness ?? 2);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [editingCount, setEditingCount] = useState<string | null>(null);
  const [askNote, setAskNote] = useState(false);
  /** Finished state last seen for this project: the note question comes only when it changes to finished. */
  const seen = useRef<{ id: string; finished: boolean } | null>(null);
  const keepAwake = useSettings((s) => s.settings?.keepAwake ?? true);
  useWakeLock(keepAwake && !!project);

  useEffect(() => {
    if (exists) useTracker.getState().open(projectId);
  }, [projectId, exists]);

  const snapshot = project?.chart ?? null;
  const startSide = project?.startSide ?? 'right';
  const unitSize = project?.unitSize ?? 5;
  const sides = project?.sides ?? null;
  const [sideView, setSideView] = useState<SideView>('both');
  const side: SideView = sides ? sideView : 'both';
  // The snapshot drawn with the project's start side and unit size (guide lines, KNT-06).
  // Double-sided (owner 2026-12-11): units are pairs, so the knitted chart's guides are 2 × unitSize apart;
  // the back chart is shown as drawn (reversed when chosen), seen from the back.
  const renderChart = useMemo<RenderChart | null>(() => {
    if (!snapshot) return null;
    if (sides && side === 'front') return { ...sides.front, startSide, guideInterval: unitSize };
    if (sides && side === 'back') {
      return { ...(sides.reverseBack ? reverseColors(sides.back) : sides.back), startSide: oppositeSide(startSide), guideInterval: unitSize };
    }
    return { ...snapshot, startSide, guideInterval: sides ? unitSize * 2 : unitSize };
  }, [snapshot, sides, side, startSide, unitSize]);
  const marks = useMemo(() => (project?.chart ? trackerMarks(project, side) : null), [project, side]);

  useEffect(() => {
    if (!project) return;
    const finished = isFinished(project);
    if (seen.current?.id === project.id && !seen.current.finished && finished) setAskNote(true);
    seen.current = { id: project.id, finished };
  }, [project]);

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
  const gauge = project.gauge ?? project.sides?.front.gauge ?? project.chart?.gauge;
  // The knitted chart of a double-sided project has two stitches per pair: half as wide.
  const aspect = gauge ? cellAspect(project.sides && side === 'both' ? { ...gauge, stitchesPer10cm: gauge.stitchesPer10cm * 2 } : gauge) : 1;
  const rowOnly = project.viewMode === 'working';
  const ready = project.chart && !project.unitsOff ? allUnitsDone(project) : true;
  const counting = project.stitchInRow !== null;
  const max = stitchCounterMax(project);
  const stitches = project.chart && !finished ? rowStitchCount(project) : null;
  const change = project.chart && !finished ? rowStitchChange(project) : null;
  const changeText = change ? t('tracker.change', { change: change > 0 ? `+${change}` : `−${-change}` }) : '';
  const rowText = finished ? t('tracker.finished')
    : total === null ? t('tracker.rowNoTotal', { row: project.currentRow }) : t('tracker.row', { row: project.currentRow, total });
  const done = progress(project);
  const pctDone = done === null ? null : Math.floor(done * 100);
  const hereTags = finished ? [] : tagsAtRow(project, project.currentRow);
  const hereNotes = finished ? [] : notesAtRow(project, project.currentRow);
  const eyeLabel = rowOnly ? t('tracker.showAll') : t('tracker.showRowOnly');

  const commitCount = () => {
    if (editingCount !== null && editingCount !== '') update((p) => setStitchCounter(p, Number(editingCount)));
    setEditingCount(null);
  };

  return (
    <section className="kg-editor kg-tracker">
      <header className="kg-editor__top">
        <button type="button" className="kg-btn kg-btn--plain" onClick={back}>{t('tracker.back')}</button>
        <h1 className="kg-editor__title">{project.name}</h1>
        <button type="button" className="kg-icon-btn" onClick={() => setTagsOpen(true)}
          aria-label={t('notes.title')} title={t('notes.title')}><TagIcon /></button>
        <button type="button" className="kg-icon-btn" onClick={() => setSettingsOpen(true)}
          aria-label={t('tracker.settings')} title={t('tracker.settings')}><GearIcon /></button>
      </header>

      {!finished && project.chart && (
        <div className="kg-tracker__top">
          {isReversedRow(project) && <p className="kg-tracker__badge" role="note">{t('tracker.reversedRow')}</p>}
          <UnitStrip project={project} onToggle={(i) => update((p) => toggleUnit(p, i))} />
        </div>
      )}
      {sides && (
        <div className="kg-tracker__sides">
          <Segmented label={t('tracker.sideView')} hideLabel value={side} onChange={setSideView}
            options={[{ value: 'front', label: t('tracker.sideFront') }, { value: 'both', label: t('tracker.sideBoth') }, { value: 'back', label: t('tracker.sideBack') }]} />
        </div>
      )}

      <div className="kg-tracker__main">
        <div className="kg-tracker__stage">
          {renderChart && marks ? (
            <TrackerCanvas chart={renderChart} aspect={aspect} guideThickness={guideThickness}
              marks={marks} label={t('tracker.chartLabel', { name: project.name })} />
          ) : (
            <CounterPanel project={project} update={update} />
          )}
          {finished && project.chart && <p className="kg-tracker__finished" role="status">{t('tracker.finished')}</p>}
        </div>

        <aside className="kg-tracker__side">
          {!finished && counting && (
            <div className="kg-counter" role="group" aria-label={t('tracker.stitchCounter')}>
              <span className="kg-counter__label" aria-hidden="true">{t('tracker.stitchLabel')}</span>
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
          )}
          {hereTags.length > 0 && (
            <div className="kg-tracker__chips">
              {hereTags.map((tag) => (
                <button key={tag.id} type="button" className="kg-chip" onClick={() => setTagsOpen(true)}
                  title={t('notes.title')}>
                  <span className="kg-chip__dot" style={{ background: tag.colorHex ?? 'var(--kg-accent)' }} aria-hidden="true" />
                  {tag.label}
                </button>
              ))}
            </div>
          )}
          {finished && project.notes?.trim() && (
            <button type="button" className="kg-tracker__note kg-tracker__note--project" onClick={() => setSettingsOpen(true)} role="note">
              <NoteIcon /><span><strong className="kg-tracker__note-title">{t('notes.projectNotes')}</strong>{project.notes}</span>
            </button>
          )}
          {hereNotes.map((note) => (
            <button key={note.id} type="button" className="kg-tracker__note" onClick={() => setTagsOpen(true)} role="note">
              <NoteIcon /><span>{note.text}</span>
            </button>
          ))}
          <dl className="kg-tracker__info">
            <dt>{t('tracker.infoKnitting')}</dt>
            <dd>{t(project.construction === 'loop' ? 'list.loop' : 'list.flat')} · {t(project.startSide === 'right' ? 'tracker.infoStartsRight' : 'tracker.infoStartsLeft')}</dd>
            {pctDone !== null && <><dt>{t('tracker.infoProgress')}</dt><dd>{t('list.percent', { percent: pctDone })}</dd></>}
            {sides && <><dt>{t('tracker.infoType')}</dt><dd>{t('tracker.infoDoubleSided')}</dd></>}
            {project.chart && !project.unitsOff && (
              <><dt>{t('tracker.infoUnits')}</dt><dd>{t(sides ? 'tracker.infoUnitPairs' : 'tracker.infoUnitSize', { count: project.unitSize })}</dd></>
            )}
          </dl>
          {project.chart && <nav className="kg-tracker__bar">
            <button type="button" className="kg-btn kg-tracker__prev" disabled={project.currentRow <= 1} onClick={() => update(previousRow)}
              aria-label={t('tracker.previous')} title={t('tracker.previous')}>‹</button>
            <div className="kg-tracker__row">
              <span role="status">{rowText}</span>
              {stitches !== null && <span className="kg-tracker__stitches">{t('tracker.stitches', { count: stitches })} {changeText}</span>}
            </div>
            <button type="button" className={`kg-btn kg-tracker__next${ready && !finished ? ' kg-btn--primary kg-tracker__next--ready' : ''}`}
              disabled={finished} onClick={() => update(nextRow)} aria-label={t('tracker.next')} title={t('tracker.next')}>
              {t('tracker.nextShort')} ›
            </button>
            {project.chart && (
              <button type="button" className="kg-icon-btn kg-icon-btn--framed" aria-pressed={rowOnly} title={eyeLabel} aria-label={eyeLabel}
                onClick={() => update((p) => ({ ...p, viewMode: rowOnly ? 'whole' : 'working' }))}>{rowOnly ? <EyeOffIcon /> : <EyeIcon />}</button>
            )}
          </nav>}
        </aside>
      </div>

      {tagsOpen && <TagsSheet project={project} update={update} onClose={() => setTagsOpen(false)} />}
      {askNote && <FinishNoteSheet project={project} update={update} onClose={() => setAskNote(false)} />}
      {settingsOpen && <ProjectSettingsSheet project={project} update={update} onClose={() => setSettingsOpen(false)} />}
    </section>
  );
}
