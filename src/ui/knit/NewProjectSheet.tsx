import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { defaultUnitSize } from '../../core/knit/tracker';
import { MAX_UNIT_SIZE, MIN_UNIT_SIZE } from '../../core/model/constants';
import type { Chart, Construction, GaugeSnapshot, StartSide, UUID } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { Segmented, SelectField, TextField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { draftToSnapshot, emptyGaugeDraft, GaugePicker, type GaugeDraft } from '../design/GaugePicker';
import { YarnForm } from '../library/YarnForm';
import { choiceKey, findChoice, paletteChoiceKey, useYarnColorChoices } from '../library/yarnChoice';
import { openProject } from './knitRoute';

const MAX_TOTAL_ROWS = 99999;
const digits = (max: number) => (v: string) => v.replace(/\D/g, '').slice(0, max);

/** Yarn colors linked to the chart's palette ("yarnId/colorId"; KNT-01 "suggested from the chart's palette links"). */
function suggestedYarns(chart: Chart | undefined): string[] {
  return chart ? [...new Set(chart.palette.map(paletteChoiceKey).filter((k) => k !== ''))] : [];
}

/**
 * New project (KNT-01): name, chart (or none = row counter, D-23), Flat/Loop,
 * start side, yarns, gauge and unit size. The chart is copied into the project
 * (D-24). Opens the tracker when done.
 */
export function NewProjectSheet({ initialChartId, onClose }: { initialChartId: string | null; onClose: () => void }) {
  const { t } = useTranslation('knit');
  const { t: tc } = useTranslation('common');
  const toast = useToast((s) => s.show);
  const { charts, yarns, gauges, createProject } = useLibrary();
  const sortedCharts = useMemo(() => [...charts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [charts]);

  const firstChart = charts.find((c) => c.id === initialChartId);
  const [chartId, setChartId] = useState(firstChart?.id ?? '');
  const chart = charts.find((c) => c.id === chartId);
  const [name, setName] = useState(firstChart?.name ?? '');
  const [construction, setConstruction] = useState<Construction>('flat');
  const [startSide, setStartSide] = useState<StartSide>(firstChart?.startSide ?? 'right');
  /** Chosen yarn colors as "yarnId/colorId" (owner 2026-12-06: each color of a yarn is picked on its own). */
  const [yarnIds, setYarnIds] = useState<string[]>(suggestedYarns(firstChart));
  const choices = useYarnColorChoices();
  /** The gauge comes from the picker: chart projects "not the chart's", counter-only "Add a gauge". */
  const [ownGauge, setOwnGauge] = useState(false);
  const [gauge, setGauge] = useState<GaugeDraft>(emptyGaugeDraft(gauges.length > 0));
  const [unitSize, setUnitSize] = useState(String(defaultUnitSize(firstChart ?? null)));
  const [totalRows, setTotalRows] = useState('');
  const [addingYarn, setAddingYarn] = useState(false);
  const [busy, setBusy] = useState(false);

  // Choosing a chart fills in its name (when the name was not typed), start side, yarns and unit size.
  const chooseChart = (id: string) => {
    const next = charts.find((c) => c.id === id);
    if (!name.trim() || name === chart?.name) setName(next?.name ?? '');
    if (next) {
      setStartSide(next.startSide);
      setYarnIds(suggestedYarns(next));
      setUnitSize(String(defaultUnitSize(next)));
    }
    setChartId(id);
  };

  const unit = Number(unitSize);
  const unitError = unitSize === '' || unit < MIN_UNIT_SIZE || unit > MAX_UNIT_SIZE
    ? t('create.unitSizeError', { min: MIN_UNIT_SIZE, max: MAX_UNIT_SIZE }) : null;
  const total = totalRows === '' ? undefined : Number(totalRows);
  const totalError = total !== undefined && (total < 1 || total > MAX_TOTAL_ROWS) ? t('create.totalRowsError') : null;
  const nameError = name.trim() === '' ? t('create.nameRequired') : null;

  // Gauge: the chart's, one chosen or typed, or none (counter-only projects without "Add a gauge").
  const chartGauge = chart && !ownGauge;
  const pickedGauge: GaugeSnapshot | null | undefined = chartGauge ? chart.gauge
    : !ownGauge ? undefined : draftToSnapshot(gauge, gauges);
  const gaugeMissing = pickedGauge === null;
  const gaugeId = chartGauge ? chart.gauge.sourceGaugeId ?? null : ownGauge && gauge.mode === 'saved' && gauge.gaugeId ? gauge.gaugeId : null;

  const submit = async () => {
    if (nameError || unitError || totalError || gaugeMissing || busy) return;
    setBusy(true);
    try {
      const p = await createProject({
        name: name.trim(), chart: chart ?? null, construction, startSide, gaugeId, unitSize: unit,
        ...chosenYarns(),
        ...(pickedGauge ? { gauge: pickedGauge } : {}),
        ...(!chart && total !== undefined ? { totalRows: total } : {}),
      });
      onClose();
      openProject(p.id);
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
      setBusy(false);
    }
  };

  const toggleYarn = (key: string, on: boolean) => setYarnIds(on ? [...yarnIds, key] : yarnIds.filter((y) => y !== key));
  /** The project stores the yarns and, separately, the chosen colors. */
  const chosenYarns = (): { yarnIds: UUID[]; yarnColorIds: UUID[] } => {
    const picked = yarnIds.map((k) => findChoice(choices, k)).filter((c) => c !== undefined);
    return { yarnIds: [...new Set(picked.map((c) => c.yarn.id))], yarnColorIds: picked.map((c) => c.color.id) };
  };

  return (
    <>
      <Sheet open title={t('create.title')} onClose={onClose} onSubmit={() => void submit()} submitLabel={t('create.start')}
        submitDisabled={!!nameError || !!unitError || !!totalError || gaugeMissing || busy}>
        <SelectField label={t('create.chart')} hint={t('create.chartHint')} value={chartId} onChange={chooseChart}
          options={[{ value: '', label: t('create.noChart') }, ...sortedCharts.map((c) => ({ value: c.id, label: `${c.name} · ${c.width} × ${c.height}` }))]} />
        <TextField label={t('create.name')} value={name} onChange={setName} maxLength={100} error={nameError} />
        <Segmented label={t('create.construction')} value={construction} onChange={setConstruction}
          options={[{ value: 'flat', label: t('create.flat') }, { value: 'loop', label: t('create.loop') }]} />
        {/* A row counter has no chart, so where a row starts does not matter (owner 2026-12-06). */}
        {chart && (
          <Segmented label={t('create.startSide')} value={startSide} onChange={setStartSide}
            options={[{ value: 'right', label: t('create.right') }, { value: 'left', label: t('create.left') }]} />
        )}

        <fieldset className="kg-fieldset">
          <legend className="kg-field__label">{t('create.yarns')}</legend>
          {yarns.length === 0 ? <p className="kg-muted">{t('create.noYarns')}</p> : (
            <>
              {chart && <p className="kg-note">{t('create.yarnsHint')}</p>}
              {choices.map((c) => {
                const key = choiceKey(c.yarn.id, c.color.id);
                return (
                  <label key={key} className="kg-check kg-check--small">
                    <input type="checkbox" checked={yarnIds.includes(key)} onChange={(e) => toggleYarn(key, e.target.checked)} />
                    <span className="kg-swatch" style={{ background: c.color.hex }} aria-hidden="true" />
                    <span>{c.label}</span>
                  </label>
                );
              })}
            </>
          )}
          <button type="button" className="kg-btn kg-btn--small" onClick={() => setAddingYarn(true)}>{t('create.newYarn')}</button>
        </fieldset>

        <fieldset className="kg-fieldset">
          <legend className="kg-field__label">{t('create.gauge')}</legend>
          {chart
            ? <Toggle label={t('create.chartGauge')} checked={!ownGauge} onChange={(v) => setOwnGauge(!v)} />
            : <Toggle label={t('create.addGauge')} checked={ownGauge} onChange={setOwnGauge} />}
          {ownGauge && <GaugePicker draft={gauge} onChange={setGauge} chartType={chart?.type ?? 'simple'} />}
        </fieldset>

        {chart ? (
          <TextField label={t('create.unitSize')} hint={t('create.unitSizeHint')} value={unitSize} inputMode="decimal" maxLength={2}
            normalize={digits(2)} onChange={setUnitSize} error={unitError} />
        ) : (
          <TextField label={t('create.totalRows')} value={totalRows} inputMode="decimal" maxLength={5}
            normalize={digits(5)} onChange={setTotalRows} error={totalError} />
        )}
      </Sheet>
      {addingYarn && (
        <YarnForm yarn={null} onClose={() => setAddingYarn(false)} onSaved={(y) => setYarnIds((ids) => [...ids, ...y.colors.map((c) => choiceKey(y.id, c.id))])} />
      )}
    </>
  );
}
