import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { goToRow, restartProgress, setUnitSize, setUnitsOff, totalRows } from '../../core/knit/tracker';
import { MAX_UNIT_SIZE, MIN_UNIT_SIZE } from '../../core/model/constants';
import type { KnitProject } from '../../core/model/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TextField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';

const digits = (max: number) => (v: string) => v.replace(/\D/g, '').slice(0, max);

interface Props {
  project: KnitProject;
  update: (change: (p: KnitProject) => KnitProject) => void;
  onClose: () => void;
}

/**
 * Project settings from the gear button (owner 2026-12-06): units on/off and
 * unit size, stitch counter on/off (saved with Save), go to a row, restart.
 */
export function ProjectSettingsSheet({ project, update, onClose }: Props) {
  const { t } = useTranslation('knit');
  const hasChart = project.chart !== null;
  const [unitsOn, setUnitsOn] = useState(!project.unitsOff);
  const [unitSize, setUnitSizeText] = useState(String(project.unitSize));
  const [counter, setCounter] = useState(project.stitchInRow !== null);
  const [row, setRow] = useState('');
  const [restarting, setRestarting] = useState(false);

  const size = Number(unitSize);
  const sizeError = hasChart && unitsOn && (unitSize === '' || size < MIN_UNIT_SIZE || size > MAX_UNIT_SIZE)
    ? t('create.unitSizeError', { min: MIN_UNIT_SIZE, max: MAX_UNIT_SIZE }) : null;
  const total = totalRows(project);
  const maxRow = total ?? 99999;
  const rowNumber = Number(row);
  const rowError = row !== '' && (rowNumber < 1 || rowNumber > maxRow) ? t('tracker.jumpError', { max: maxRow }) : null;

  const save = () => {
    if (sizeError) return;
    update((p) => {
      let q = hasChart ? setUnitsOff(p, !unitsOn) : p;
      if (hasChart && unitsOn) q = setUnitSize(q, size);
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
      <Sheet open title={t('tracker.settings')} onClose={onClose} onSubmit={save} submitDisabled={!!sizeError}>
        {hasChart && (
          <>
            <Toggle label={t('tracker.unitsOn')} hint={t('tracker.unitsOnHint')} checked={unitsOn} onChange={setUnitsOn} />
            {unitsOn && (
              <TextField label={t('create.unitSize')} hint={t('create.unitSizeHint')} value={unitSize} inputMode="decimal" maxLength={2}
                normalize={digits(2)} onChange={setUnitSizeText} error={sizeError} />
            )}
          </>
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

        <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain" onClick={() => setRestarting(true)}>
          {t('list.restart')}
        </button>
      </Sheet>
      <ConfirmDialog open={restarting} title={t('list.restartTitle', { name: project.name })} confirmLabel={t('list.restartConfirm')}
        onCancel={() => setRestarting(false)} onConfirm={() => { setRestarting(false); update(restartProgress); onClose(); }}>
        <p>{t('list.restartText')}</p>
      </ConfirmDialog>
    </>
  );
}
