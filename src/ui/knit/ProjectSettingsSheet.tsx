import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkSides, combineSides, reverseColors } from '../../core/knit/doubleSided';
import {
  chartSnapshot, finishProject, goToRow, isFinished, replaceSides, replaceSnapshot, restartProgress, setConstruction, setTotalRows, setUnitSize, setUnitsOff,
  snapshotSizeChanged, totalRows,
} from '../../core/knit/tracker';
import { MAX_PROJECT_NOTES, setProjectNotes } from '../../core/knit/rowNotes';
import { MAX_UNIT_SIZE, MIN_UNIT_SIZE } from '../../core/model/constants';
import type { Construction, KnitProject } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Segmented, TextField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { useTracker } from '../../state/trackerStore';
import { closeProjectRoute } from './knitRoute';

/** One project action: a full-width button with a line under it saying what it does. */
function ProjectAction({ label, hint, disabled = false, danger = false, onClick }: {
  label: string; hint: string; disabled?: boolean; danger?: boolean; onClick: () => void;
}) {
  return (
    <div className="kg-field">
      <button type="button" className={`kg-btn kg-btn--block${danger ? ' kg-btn--danger-plain' : ''}`} disabled={disabled} onClick={onClick}>{label}</button>
      <p className="kg-field__hint">{hint}</p>
    </div>
  );
}

const digits = (max: number) => (v: string) => v.replace(/\D/g, '').slice(0, max);

interface Props {
  project: KnitProject;
  update: (change: (p: KnitProject) => KnitProject) => void;
  onClose: () => void;
}

/**
 * Project settings from the gear button (owner 2026-12-06): flat / loop, units
 * on/off and unit size, stitch counter on/off (saved with Save); go to a row.
 * The three project actions — update the chart (KNT-03), finish, restart — work
 * the same way (owner 2026-12-06): a button with a line saying what it does,
 * a confirmation, then it acts at once, closes the sheet and says so.
 */
export function ProjectSettingsSheet({ project, update, onClose }: Props) {
  const { t } = useTranslation('knit');
  const toast = useToast((s) => s.show);
  const hasChart = project.chart !== null;
  // KNT-03: only when the chart the project came from is still in the Library.
  const originId = project.chart?.originChartId;
  const origin = useLibrary((s) => (originId ? s.charts.find((c) => c.id === originId) : undefined));
  // Double-sided (owner 2026-12-11): the back chart must still be there too.
  const sides = project.sides;
  const backOriginId = sides?.back.originChartId;
  const backOrigin = useLibrary((s) => (backOriginId ? s.charts.find((c) => c.id === backOriginId) : undefined));
  const updatable = !!origin && (!sides || !!backOrigin);
  const [construction, setConstructionValue] = useState<Construction>(project.construction);
  const [unitsOn, setUnitsOn] = useState(!project.unitsOff);
  const [unitSize, setUnitSizeText] = useState(String(project.unitSize));
  const [counter, setCounter] = useState(project.stitchInRow !== null);
  const [row, setRow] = useState('');
  const [totalText, setTotalText] = useState(project.totalRows !== undefined ? String(project.totalRows) : '');
  const [notes, setNotes] = useState(project.notes ?? '');
  const [confirm, setConfirm] = useState<'restart' | 'update' | 'finish' | 'delete' | null>(null);
  const finished = isFinished(project);

  const size = Number(unitSize);
  const sizeError = hasChart && unitsOn && (unitSize === '' || size < MIN_UNIT_SIZE || size > MAX_UNIT_SIZE)
    ? t('create.unitSizeError', { min: MIN_UNIT_SIZE, max: MAX_UNIT_SIZE }) : null;
  const total = totalRows(project);
  const totalError = !hasChart && totalText !== '' && Number(totalText) < 1 ? t('counter.totalError') : null;
  const maxRow = total ?? 99999;
  const rowNumber = Number(row);
  const rowError = row !== '' && (rowNumber < 1 || rowNumber > maxRow) ? t('tracker.jumpError', { max: maxRow }) : null;
  const readUpdate = () => {
    if (!updatable || !origin) return null;
    const front = chartSnapshot(origin);
    if (!sides || !backOrigin) return { front, back: null, chart: front, problem: null };
    const back = chartSnapshot(backOrigin);
    const shownBack = sides.reverseBack ? reverseColors(back) : back;
    const problem = checkSides(front, shownBack);
    return { front, back, problem, chart: problem ? null : combineSides(front, shownBack, project.startSide, false) };
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- read again each time the dialog opens
  const next = useMemo(() => (confirm === 'update' ? readUpdate() : null), [confirm]);
  const fresh = next?.chart ?? null;

  const save = () => {
    if (sizeError || totalError) return;
    update((p) => {
      let q = setConstruction(p, construction);
      if (hasChart) q = setUnitsOff(q, !unitsOn);
      if (hasChart && unitsOn) q = setUnitSize(q, size);
      if (!hasChart) q = setTotalRows(q, totalText === '' ? null : Number(totalText));
      if (counter !== (q.stitchInRow !== null)) q = { ...q, stitchInRow: counter ? 0 : null };
      if (notes !== (q.notes ?? '')) q = setProjectNotes(q, notes);
      return q;
    });
    onClose();
  };

  // Delete from the tracker (owner 2026-12-06): saved and closed first so autosave cannot bring it back.
  const deleteProject = async () => {
    setConfirm(null);
    onClose();
    await useTracker.getState().close();
    await useLibrary.getState().deleteProject(project.id);
    closeProjectRoute();
  };

  const jump = () => {
    if (row === '' || rowError) return;
    update((p) => goToRow(p, rowNumber));
    onClose();
  };

  return (
    <>
      <Sheet open title={t('tracker.settings')} onClose={onClose} onSubmit={save} submitDisabled={!!sizeError || !!totalError}>
        <Segmented label={t('create.construction')} value={construction} onChange={setConstructionValue}
          options={[{ value: 'flat', label: t('create.flat') }, { value: 'loop', label: t('create.loop') }]} />
        {hasChart && (
          <>
            <Toggle label={t('tracker.unitsOn')} hint={t('tracker.unitsOnHint')} checked={unitsOn} onChange={setUnitsOn} />
            {unitsOn && (
              <TextField label={t(sides ? 'create.unitSizePairs' : 'create.unitSize')}
                hint={t(sides ? 'create.unitSizePairsHint' : 'create.unitSizeHint')} value={unitSize} inputMode="decimal" maxLength={2}
                normalize={digits(2)} onChange={setUnitSizeText} error={sizeError} />
            )}
          </>
        )}
        {!hasChart && (
          <TextField label={t('counter.total')} hint={t('counter.totalHint')} value={totalText} inputMode="decimal" maxLength={5}
            normalize={digits(5)} onChange={setTotalText} error={totalError} />
        )}
        <Toggle label={t('tracker.stitchCounterOn')} hint={t('tracker.stitchCounterHint')} checked={counter} onChange={setCounter} />

        <TextField label={t('notes.projectNotes')} hint={t('notes.projectNotesHint')} value={notes} onChange={setNotes}
          multiline maxLength={MAX_PROJECT_NOTES} />

        <fieldset className="kg-fieldset">
          <legend className="kg-field__label">{t('tracker.jumpTitle')}</legend>
          <div className="kg-inline-form">
            <TextField label={t('tracker.jumpLabel', { max: maxRow })} value={row} inputMode="decimal" maxLength={5}
              normalize={digits(5)} onChange={setRow} error={rowError} />
            <button type="button" className="kg-btn" disabled={row === '' || !!rowError} onClick={jump}>{t('tracker.jump')}</button>
          </div>
        </fieldset>

        <fieldset className="kg-fieldset kg-project-actions">
          <legend className="kg-field__label">{t('tracker.projectActions')}</legend>
          {hasChart && (
            <ProjectAction label={t('list.updateChart')} disabled={!updatable} onClick={() => {
              const problem = readUpdate()?.problem;
              if (problem) toast(t(`create.sides.${problem}`), 'error'); else setConfirm('update');
            }}
              hint={!updatable ? t('tracker.updateGone')
                : sides && backOrigin ? t('tracker.updateHintSides', { front: origin!.name, back: backOrigin.name })
                : t('tracker.updateHint', { chart: origin!.name })} />
          )}
          <ProjectAction label={t('tracker.finish')} disabled={finished} onClick={() => setConfirm('finish')}
            hint={finished ? t('tracker.finishDone') : t(hasChart ? 'tracker.finishHint' : 'tracker.finishHintCounter')} />
          <ProjectAction label={t('list.restart')} onClick={() => setConfirm('restart')} hint={t('tracker.restartHint')} />
          <ProjectAction label={t('tracker.deleteProject')} danger onClick={() => setConfirm('delete')} hint={t('tracker.deleteHint')} />
        </fieldset>
      </Sheet>

      <ConfirmDialog open={confirm === 'finish'} title={t('tracker.finishTitle', { name: project.name })} confirmLabel={t('tracker.finishConfirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); update(finishProject); onClose(); toast(t('tracker.finishedToast')); }}>
        <p>{total === null ? t('tracker.finishTextCounter', { row: project.currentRow }) : t('tracker.finishText', { total })}</p>
      </ConfirmDialog>

      <ConfirmDialog open={confirm === 'delete'} danger title={t('list.deleteTitle', { name: project.name })} confirmLabel={t('list.delete')}
        onCancel={() => setConfirm(null)} onConfirm={() => void deleteProject()}>
        <p>{t('list.deleteText')}</p>
      </ConfirmDialog>

      <ConfirmDialog open={confirm === 'restart'} title={t('list.restartTitle', { name: project.name })} confirmLabel={t('list.restartConfirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); update(restartProgress); onClose(); toast(t('tracker.restartedToast')); }}>
        <p>{t('list.restartText')}</p>
      </ConfirmDialog>

      <ConfirmDialog open={!!fresh} title={t('list.updateTitle', { name: project.name })} confirmLabel={t('list.updateConfirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (next?.chart) update((p) => (next.back ? replaceSides(p, next.front, next.back) : replaceSnapshot(p, next.chart!)));
          setConfirm(null); onClose(); toast(t('list.updated'));
        }}>
        <p>
          {project.chart && fresh && snapshotSizeChanged(project, fresh)
            ? t('list.updateSizeText', { width: fresh.width, height: fresh.height, oldWidth: project.chart.width, oldHeight: project.chart.height })
            : t('list.updateText', { chart: origin?.name ?? '' })}
        </p>
      </ConfirmDialog>

    </>
  );
}
