import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { contentOf, stateEdit } from '../../core/chart/edits';
import { cellAspect } from '../../core/gauge/aspect';
import { MAX_UNIT_SIZE, MIN_UNIT_SIZE } from '../../core/model/constants';
import type { Chart, StartSide } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { useLibrary } from '../../state/libraryStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Segmented, TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { formatNumber } from '../format';
import { startKnitting } from '../knit/knitRoute';
import { closeChartRoute } from './designRoute';
import { draftToSnapshot, emptyGaugeDraft, GaugePicker } from './GaugePicker';
import { ResizeSheet } from './ResizeSheet';
import { TypeSwitchSheet } from './TypeSwitchSheet';
import { ExportPngSheet } from './ExportPngSheet';
import { StatsSheet } from './StatsSheet';

/**
 * Chart settings (CR-06): name, gauge, guide interval and numbering side.
 * Everything except the name is one undoable step. Resize (ED-12) and chart
 * type (ED-15) open from here: Cancel comes back to these settings, applying
 * closes everything so the result is visible. Colors are changed from the palette.
 */
export function ChartSettingsSheet({ chart, onClose }: { chart: Chart; onClose: () => void }) {
  const { t, i18n } = useTranslation('design');
  const gauges = useLibrary((s) => s.gauges);
  const [name, setName] = useState(chart.name);
  const [interval, setInterval] = useState(String(chart.guideInterval));
  const [startSide, setStartSide] = useState<StartSide>(chart.startSide);
  const [changingGauge, setChangingGauge] = useState(false);
  const [gauge, setGauge] = useState(emptyGaugeDraft(gauges.length > 0));
  const [sub, setSub] = useState<'resize' | 'type' | 'stats' | 'png' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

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

  // KNT-01 from Design: the chart is saved and closed, then the new-project form opens in the Knit tab.
  const startFromChart = () => {
    onClose();
    startKnitting(chart.id);
    void useEditor.getState().close();
  };

  // Delete from the editor (owner 2026-12-06): the chart is saved and closed first so autosave cannot bring it back.
  const deleteChart = async () => {
    setConfirmDelete(false);
    onClose();
    await useEditor.getState().close();
    await useLibrary.getState().deleteChart(chart.id);
    closeChartRoute();
  };

  if (sub === 'resize') return <ResizeSheet chart={chart} onClose={() => setSub(null)} onDone={onClose} />;
  if (sub === 'type') return <TypeSwitchSheet chart={chart} onClose={() => setSub(null)} onDone={onClose} />;
  if (sub === 'stats') return <StatsSheet chart={chart} onClose={() => setSub(null)} />;
  if (sub === 'png') return <ExportPngSheet chart={chart} onClose={() => setSub(null)} />;

  return (
    <>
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
      <fieldset className="kg-fieldset">
        <legend className="kg-field__label">{t('settings.sizeAndType')}</legend>
        <div className="kg-settings-actions">
          <button type="button" className="kg-btn" onClick={() => setSub('resize')}>{t('edit.resize')}</button>
          <button type="button" className="kg-btn" onClick={() => setSub('type')}>{t('edit.type')}</button>
        </div>
      </fieldset>
      <fieldset className="kg-fieldset">
        <legend className="kg-field__label">{t('settings.share')}</legend>
        <div className="kg-settings-actions">
          <button type="button" className="kg-btn" onClick={() => setSub('stats')}>{t('stats.title')}</button>
          <button type="button" className="kg-btn" onClick={() => setSub('png')}>{t('png.title')}</button>
        </div>
      </fieldset>
      <p className="kg-muted">{t('settings.moreInEditor')}</p>
      <button type="button" className="kg-btn kg-btn--block" onClick={startFromChart}>{t('settings.startKnitting')}</button>
      <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain" onClick={() => setConfirmDelete(true)}>{t('settings.delete')}</button>
    </Sheet>
    <ConfirmDialog open={confirmDelete} danger title={t('settings.deleteTitle', { name: chart.name })} confirmLabel={t('settings.delete')}
      onCancel={() => setConfirmDelete(false)} onConfirm={() => void deleteChart()}>
      <p>{t('settings.deleteText')}</p>
    </ConfirmDialog>
    </>
  );
}
