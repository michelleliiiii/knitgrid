import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  chartSnapshot, goToRow, replaceSnapshot, restartProgress, setConstruction, setTotalRows, setUnitSize, setUnitsOff,
  snapshotSizeChanged, totalRows,
} from '../../core/knit/tracker';
import { MAX_UNIT_SIZE, MIN_UNIT_SIZE } from '../../core/model/constants';
import type { Construction, KnitProject } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Segmented, TextField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';

const digits = (max: number) => (v: string) => v.replace(/\D/g, '').slice(0, max);

interface Props {
  project: KnitProject;
  update: (change: (p: KnitProject) => KnitProject) => void;
  onClose: () => void;
}

/**
 * Project settings from the gear button (owner 2026-12-06): flat / loop, units
 * on/off and unit size, stitch counter on/off (saved with Save); go to a row,
 * update the chart (KNT-03) and restart, each acting at once.
 */
export function ProjectSettingsSheet({ project, update, onClose }: Props) {
  const { t } = useTranslation('knit');
  const toast = useToast((s) => s.show);
  const hasChart = project.chart !== null;
  // KNT-03: only when the chart the project came from is still in the Library.
  const originId = project.chart?.originChartId;
  const origin = useLibrary((s) => (originId ? s.charts.find((c) => c.id === originId) : undefined));
  const [construction, setConstructionValue] = useState<Construction>(project.construction);
  const [unitsOn, setUnitsOn] = useState(!project.unitsOff);
  const [unitSize, setUnitSizeText] = useState(String(project.unitSize));
  const [counter, setCounter] = useState(project.stitchInRow !== null);
  const [row, setRow] = useState('');
  const [totalText, setTotalText] = useState(project.totalRows !== undefined ? String(project.totalRows) : '');
  const [confirm, setConfirm] = useState<'restart' | 'update' | null>(null);

  const size = Number(unitSize);
  const sizeError = hasChart && unitsOn && (unitSize === '' || size < MIN_UNIT_SIZE || size > MAX_UNIT_SIZE)
    ? t('create.unitSizeError', { min: MIN_UNIT_SIZE, max: MAX_UNIT_SIZE }) : null;
  const total = totalRows(project);
  const totalError = !hasChart && totalText !== '' && Number(totalText) < 1 ? t('counter.totalError') : null;
  const maxRow = total ?? 99999;
  const rowNumber = Number(row);
  const rowError = row !== '' && (rowNumber < 1 || rowNumber > maxRow) ? t('tracker.jumpError', { max: maxRow }) : null;
  const fresh = confirm === 'update' && origin ? chartSnapshot(origin) : null;

  const save = () => {
    if (sizeError || totalError) return;
    update((p) => {
      let q = setConstruction(p, construction);
      if (hasChart) q = setUnitsOff(q, !unitsOn);
      if (hasChart && unitsOn) q = setUnitSize(q, size);
      if (!hasChart) q = setTotalRows(q, totalText === '' ? null : Number(totalText));
      if (counter !== (q.stitchInRow !== null)) q = { ...q, stitchInRow: counter ? 0 : null };
      return q;
    });
    onClose();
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
              <TextField label={t('create.unitSize')} hint={t('create.unitSizeHint')} value={unitSize} inputMode="decimal" maxLength={2}
                normalize={digits(2)} onChange={setUnitSizeText} error={sizeError} />
            )}
          </>
        )}
        {!hasChart && (
          <TextField label={t('counter.total')} hint={t('counter.totalHint')} value={totalText} inputMode="decimal" maxLength={5}
            normalize={digits(5)} onChange={setTotalText} error={totalError} />
        )}
        <Toggle label={t('tracker.stitchCounterOn')} hint={t('tracker.stitchCounterHint')} checked={counter} onChange={setCounter} />

        <fieldset className="kg-fieldset">
          <legend className="kg-field__label">{t('tracker.jumpTitle')}</legend>
          <div className="kg-inline-form">
            <TextField label={t('tracker.jumpLabel', { max: maxRow })} value={row} inputMode="decimal" maxLength={5}
              normalize={digits(5)} onChange={setRow} error={rowError} />
            <button type="button" className="kg-btn" disabled={row === '' || !!rowError} onClick={jump}>{t('tracker.jump')}</button>
          </div>
        </fieldset>

        {hasChart && (
          <div className="kg-field">
            <button type="button" className="kg-btn kg-btn--block" disabled={!origin} onClick={() => setConfirm('update')}>
              {t('list.updateChart')}
            </button>
            <p className="kg-field__hint">{origin ? t('tracker.updateHint', { chart: origin.name }) : t('tracker.updateGone')}</p>
          </div>
        )}
        <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain" onClick={() => setConfirm('restart')}>
          {t('list.restart')}
        </button>
      </Sheet>

      <ConfirmDialog open={confirm === 'restart'} title={t('list.restartTitle', { name: project.name })} confirmLabel={t('list.restartConfirm')}
        onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); update(restartProgress); onClose(); }}>
        <p>{t('list.restartText')}</p>
      </ConfirmDialog>

      <ConfirmDialog open={!!fresh} title={t('list.updateTitle', { name: project.name })} confirmLabel={t('list.updateConfirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { if (fresh) update((p) => replaceSnapshot(p, fresh)); setConfirm(null); onClose(); toast(t('list.updated')); }}>
        <p>
          {project.chart && fresh && snapshotSizeChanged(project, fresh)
            ? t('list.updateSizeText', { width: fresh.width, height: fresh.height, oldWidth: project.chart.width, oldHeight: project.chart.height })
            : t('list.updateText', { chart: origin?.name ?? '' })}
        </p>
      </ConfirmDialog>
    </>
  );
}
