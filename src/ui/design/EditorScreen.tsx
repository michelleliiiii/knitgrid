import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stitchChange, stitchesInRow } from '../../core/chart/stitches';
import { cellAspect, physicalSizeCm } from '../../core/gauge/aspect';
import { hasPhysicalSize, isEstimate } from '../../core/gauge/choice';
import { columnNumber, rowNumber } from '../../core/knit/coords';
import { useEditor } from '../../state/editorStore';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { ChartCanvas, type CanvasControls } from '../canvas/ChartCanvas';
import { Page } from '../components/Page';
import { sizeIn } from '../format';
import { ChartSettingsSheet } from './ChartSettingsSheet';
import { closeChartRoute } from './designRoute';

/**
 * The chart editor, full screen (plan §7.1, §7.2): top bar, zoomable chart,
 * information bar with zoom buttons (ED-16, ED-20). Drawing tools: step 2.5.
 */
export function EditorScreen({ chartId }: { chartId: string }) {
  const { t, i18n } = useTranslation('design');
  const { t: tc } = useTranslation('common');
  const exists = useLibrary((s) => s.charts.some((c) => c.id === chartId));
  const chart = useEditor((s) => (s.chart?.id === chartId ? s.chart : null));
  const status = useEditor((s) => s.saveStatus);
  const unit = useSettings((s) => s.settings?.lengthUnit ?? 'cm');
  const guideThickness = useSettings((s) => s.settings?.guideThickness ?? 2);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cell, setCell] = useState<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(100);
  const controls = useRef<CanvasControls>(null);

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

  // ED-20 / NS-06: knitting row and column of the touched cell, and that row's stitch count.
  let cellInfo: string | null = null;
  if (cell && cell.x < chart.width && cell.y < chart.height) {
    const row = rowNumber(cell.y, chart.height);
    const col = columnNumber(cell.x, chart.width, chart.startSide);
    const n = stitchesInRow(chart, chart.cells, cell.y);
    const d = stitchChange(chart, chart.cells, cell.y);
    const change = d === null || d === 0 ? '' : ` (${d > 0 ? '+' : '−'}${Math.abs(d)})`;
    cellInfo = t('editor.cellInfo', { row, col, stitches: n, change });
  }

  return (
    <section className="kg-editor">
      <header className="kg-editor__top">
        <button type="button" className="kg-btn kg-btn--plain" onClick={back}>{t('editor.back')}</button>
        <h1 className="kg-editor__title">{chart.name}</h1>
        <span className={`kg-save kg-save--${status}`} role="status">{t(`editor.save.${status}`)}</span>
        <button type="button" className="kg-btn" onClick={() => setSettingsOpen(true)} aria-label={t('editor.settings')}>
          {t('editor.settingsShort')}
        </button>
      </header>

      <ChartCanvas
        ref={controls} chart={chart} aspect={cellAspect(chart.gauge)} guideThickness={guideThickness}
        onCell={setCell} onZoom={setZoom} label={t('editor.previewLabel', { name: chart.name })}
      />

      <footer className="kg-editor__bottom">
        <p className="kg-editor__info" aria-live="polite">
          <span>{t('editor.cells', { width: chart.width, height: chart.height })} · {physical}</span>
          {cellInfo && <span className="kg-editor__cell">{cellInfo}</span>}
        </p>
        <div className="kg-zoom" role="group" aria-label={t('editor.zoom.label')}>
          <button type="button" className="kg-btn" onClick={() => controls.current?.zoomOut()} aria-label={t('editor.zoom.out')}>−</button>
          <button type="button" className="kg-btn" onClick={() => controls.current?.fit()}>{t('editor.zoom.fit')}</button>
          <button type="button" className="kg-btn" onClick={() => controls.current?.actual()}>{t('editor.zoom.percent', { percent: zoom })}</button>
          <button type="button" className="kg-btn" onClick={() => controls.current?.zoomIn()} aria-label={t('editor.zoom.in')}>+</button>
        </div>
      </footer>

      {settingsOpen && <ChartSettingsSheet chart={chart} onClose={() => setSettingsOpen(false)} />}
    </section>
  );
}
