import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { contentOf, stateEdit } from '../../core/chart/edits';
import { cellAspect } from '../../core/gauge/aspect';
import { MAX_UNIT_SIZE, MIN_UNIT_SIZE } from '../../core/model/constants';
import type { Chart, StartSide } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { useLibrary } from '../../state/libraryStore';
import { Segmented, TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { formatNumber } from '../format';
import { draftToSnapshot, emptyGaugeDraft, GaugePicker } from './GaugePicker';

/**
 * Chart settings (CR-06): name, gauge, guide interval and numbering side.
 * Everything except the name is one undoable step. Type, colors and size are
 * changed from the editor (steps 2.5 and 2.6).
 */
export function ChartSettingsSheet({ chart, onClose }: { chart: Chart; onClose: () => void }) {
  const { t, i18n } = useTranslation('design');
  const gauges = useLibrary((s) => s.gauges);
  const [name, setName] = useState(chart.name);
  const [interval, setInterval] = useState(String(chart.guideInterval));
  const [startSide, setStartSide] = useState<StartSide>(chart.startSide);
  const [changingGauge, setChangingGauge] = useState(false);
  const [gauge, setGauge] = useState(emptyGaugeDraft(gauges.length > 0));

  const intervalNum = Number(interval);
  const intervalError = Number.isInteger(intervalNum) && intervalNum >= MIN_UNIT_SIZE && intervalNum <= MAX_UNIT_SIZE
    ? null : t('settings.intervalRange', { min: MIN_UNIT_SIZE, max: MAX_UNIT_SIZE });
  const newGauge = changingGauge ? draftToSnapshot(gauge, gauges) : chart.gauge;
  const nameError = name.trim() ? null : t('wizard.name.required');

  const save = () => {
    if (intervalError || nameError || !newGauge) return;
    const editor = useEditor.getState();
    if (name.trim() !== chart.name) editor.updateDetails({ name: name.trim() });
    const current = useEditor.getState().chart ?? chart;
    if (intervalNum !== current.guideInterval || startSide !== current.startSide || newGauge !== current.gauge) {
      editor.perform(stateEdit(current, { ...contentOf(current), guideInterval: intervalNum, startSide, gauge: newGauge }));
    }
    onClose();
  };

  return (
    <Sheet open title={t('settings.title')} onClose={onClose} onSubmit={save}
      submitDisabled={!!intervalError || !!nameError || !newGauge}>
      <TextField label={t('wizard.name.label')} value={name} onChange={setName} maxLength={80} error={nameError} />

      <fieldset className="kg-fieldset">
        <legend className="kg-field__label">{t('settings.gauge')}</legend>
        {!changingGauge ? (
          <div className="kg-preview">
            <span>{t('editor.ratio', { ratio: formatNumber(cellAspect(chart.gauge), i18n.language, 2) })}</span>
            <button type="button" className="kg-btn" onClick={() => setChangingGauge(true)}>{t('settings.changeGauge')}</button>
          </div>
        ) : (
          <GaugePicker draft={gauge} onChange={setGauge} chartType={chart.type} />
        )}
      </fieldset>

      <TextField
        label={t('settings.interval')} hint={t('settings.intervalHint')} value={interval} inputMode="decimal" maxLength={2}
        normalize={(v) => v.replace(/\D/g, '').slice(0, 2)} onChange={setInterval} error={intervalError}
      />
      <Segmented
        label={t('settings.startSide')} value={startSide} onChange={setStartSide}
        options={[{ value: 'right', label: t('settings.right') }, { value: 'left', label: t('settings.left') }]}
      />
      <p className="kg-note">{t('settings.startSideHint')}</p>
      <p className="kg-muted">{t('settings.moreInEditor')}</p>
    </Sheet>
  );
}
