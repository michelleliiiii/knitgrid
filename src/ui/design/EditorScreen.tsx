import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cellAspect, physicalSizeCm } from '../../core/gauge/aspect';
import { hasPhysicalSize, isEstimate } from '../../core/gauge/choice';
import { useEditor } from '../../state/editorStore';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { Page } from '../components/Page';
import { formatNumber, sizeIn } from '../format';
import { ChartPreview } from './ChartPreview';
import { ChartSettingsSheet } from './ChartSettingsSheet';
import { closeChartRoute } from './designRoute';

/**
 * The open chart. In step 2.3 it shows the chart and its details; the drawing
 * canvas and tools arrive in steps 2.4 and 2.5.
 */
export function EditorScreen({ chartId }: { chartId: string }) {
  const { t, i18n } = useTranslation('design');
  const { t: tc } = useTranslation('common');
  const exists = useLibrary((s) => s.charts.some((c) => c.id === chartId));
  const chart = useEditor((s) => (s.chart?.id === chartId ? s.chart : null));
  const status = useEditor((s) => s.saveStatus);
  const unit = useSettings((s) => s.settings?.lengthUnit ?? 'cm');
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    if (exists) useEditor.getState().open(chartId);
  }, [chartId, exists]);

  const back = () => { void useEditor.getState().close(); closeChartRoute(); };

  if (!exists) {
    return (
      <Page title={t('page.title')}>
        <p className="kg-empty">{t('editor.notFound')}</p>
        <button type="button" className="kg-btn" onClick={back}>{t('editor.back')}</button>
      </Page>
    );
  }
  if (!chart) return null;

  const lang = i18n.language;
  const physical = hasPhysicalSize(chart.gauge)
    ? (() => {
        const cm = physicalSizeCm(chart.width, chart.height, chart.gauge);
        const { w, h } = sizeIn(cm.width, cm.height, unit, lang);
        return t('editor.physical', { w, h, unit: tc(`unit.${unit}`) });
      })()
    : isEstimate(chart.gauge) ? t('editor.noGaugeEstimate') : t('editor.noGaugeRatio');

  return (
    <section className="kg-page">
      <header className="kg-page__header kg-editor-bar">
        <button type="button" className="kg-btn kg-btn--plain" onClick={back}>{t('editor.back')}</button>
        <h1 className="kg-editor-bar__title">{chart.name}</h1>
        <span className={`kg-save kg-save--${status}`} role="status">{t(`editor.save.${status}`)}</span>
        <button type="button" className="kg-btn" onClick={() => setSettingsOpen(true)}>{t('editor.settings')}</button>
      </header>
      <div className="kg-page__body">
        <ChartPreview chart={chart} label={t('editor.previewLabel', { name: chart.name })} />
        <dl className="kg-facts">
          <dt>{t('editor.type')}</dt><dd>{t(`types.${chart.type}`)}</dd>
          <dt>{t('editor.size')}</dt><dd>{t('editor.cells', { width: chart.width, height: chart.height })} · {physical}</dd>
          <dt>{t('editor.cellShape')}</dt><dd>{t('editor.ratio', { ratio: formatNumber(cellAspect(chart.gauge), lang, 2) })}</dd>
          <dt>{t('editor.colors')}</dt>
          <dd className="kg-swatches">
            {chart.palette.map((p) => (
              <span key={p.id} className={`kg-swatch kg-swatch--small${p.id === chart.backgroundColorId ? ' kg-swatch--bg' : ''}`}
                style={{ background: p.hex }} title={p.name ?? p.hex} />
            ))}
          </dd>
        </dl>
        <p className="kg-muted">{t('editor.toolsSoon')}</p>
      </div>
      {settingsOpen && <ChartSettingsSheet chart={chart} onClose={() => setSettingsOpen(false)} />}
    </section>
  );
}
