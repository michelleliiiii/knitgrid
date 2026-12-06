import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stitchChange, stitchesInRow } from '../../core/chart/stitches';
import { keepValidPen, TOOLS, type Tool } from '../../core/chart/tools';
import { cellAspect, physicalSizeCm } from '../../core/gauge/aspect';
import { hasPhysicalSize, isEstimate } from '../../core/gauge/choice';
import { columnNumber, rowNumber } from '../../core/knit/coords';
import { useEditor } from '../../state/editorStore';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { editTargetObject, useTools } from '../../state/toolStore';
import { useSelection } from '../../state/selectionStore';
import { NO_MIRROR } from '../../core/chart/mirror';
import { conflictCells, flatten, nextConflict } from '../../core/compose/flatten';
import { nudgeActive } from './ObjectOptions';
import { ChartCanvas } from '../canvas/ChartCanvas';
import { Page } from '../components/Page';
import { sizeIn } from '../format';
import { editorCanvas, editorCellTool } from './cellTool';
import { ChartSettingsSheet } from './ChartSettingsSheet';
import { closeChartRoute } from './designRoute';
import { PalettePanel } from './PalettePanel';
import { PaletteStrip } from './PaletteStrip';
import { GearIcon, RedoIcon, UndoIcon } from './toolIcons';
import { Toolbar } from './Toolbar';
import { ToolOptions } from './ToolOptions';

/** Keyboard tool shortcuts (plan §7.3). */
const TOOL_KEYS: Record<string, Tool> = { p: 'pen', f: 'fill', i: 'eyedropper', s: 'insert', m: 'select' };

/**
 * The chart editor, full screen (plan §7.1, §7.2): top bar with undo/redo,
 * zoomable chart, then information, tool options, palette and tools at the
 * bottom in the thumb zone (ED-01 to ED-06, ED-14, ED-16 to ED-20).
 */
export function EditorScreen({ chartId }: { chartId: string }) {
  const { t, i18n } = useTranslation('design');
  const { t: tc } = useTranslation('common');
  const exists = useLibrary((s) => s.charts.some((c) => c.id === chartId));
  const chart = useEditor((s) => (s.chart?.id === chartId ? s.chart : null));
  const status = useEditor((s) => s.saveStatus);
  const canUndo = useEditor((s) => s.history.past.length > 0);
  const canRedo = useEditor((s) => s.history.future.length > 0);
  const unit = useSettings((s) => s.settings?.lengthUnit ?? 'cm');
  const guideThickness = useSettings((s) => s.settings?.guideThickness ?? 2);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const tool = useTools((s) => s.tool);
  const mirror = useTools((s) => s.mirror);
  const adjustImage = useTools((s) => s.tool === 'insert' && s.insert === 'image');
  const objectsMode = useTools((s) => s.tool === 'insert' && s.insert === 'chart');
  const activeObjectId = useTools((s) => s.activeObjectId);
  const editObject = useTools((s) => s.editObject);
  // Colors only for tools that paint (owner's request): not Select, Mirror, Transform, Insert → Image or Chart.
  const showPalette = (tool === 'pen' || tool === 'fill' || tool === 'eyedropper' || tool === 'insert') && !adjustImage && !objectsMode;
  // What is knitted: the chart's own cells with the inserted charts on top (CMP-13).
  // CMP-10: cells where visible inserted charts disagree, marked on the chart.
  const conflicts = useMemo(() => (chart ? conflictCells(chart) : new Uint32Array(0)), [chart]);
  const [conflictAt, setConflictAt] = useState<number | null>(null);
  const shown = useMemo(() => (chart && chart.objects.some((o) => o.visible) ? { ...chart, cells: flatten(chart) } : chart), [chart]);
  // CMP-08: the inserted chart that painting tools act on (its frame stays visible), or null = the chart itself.
  const editTarget = chart ? editTargetObject(chart.objects, { editObject, activeObjectId }) : null;
  const activeObject = objectsMode ? chart?.objects.find((o) => o.id === activeObjectId) ?? null : editTarget;
  const selection = useSelection((s) => s.rect);
  const [cell, setCell] = useState<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    if (exists) useEditor.getState().open(chartId);
  }, [chartId, exists]);

  // Keep the pen usable when colors or the chart type change (D-05, NS-03).
  useEffect(() => {
    if (!chart) return;
    const { pen, setPen } = useTools.getState();
    const valid = keepValidPen(chart, pen);
    if (valid !== pen) setPen(valid);
  }, [chart]);

  // The selection belongs to the select tool and to this size of chart.
  const width = chart?.width, height = chart?.height;
  useEffect(() => { if (tool !== 'select') useSelection.getState().setRect(null); }, [tool]);
  useEffect(() => {
    useSelection.getState().setRect(null);
    // Mirror axes must stay inside the chart after a resize.
    const m = useTools.getState().mirror;
    if (width && height && ((m.x2 !== null && m.x2 > 2 * width) || (m.y2 !== null && m.y2 > 2 * height))) {
      useTools.getState().setMirror(NO_MIRROR);
    }
  }, [width, height, chartId]);

  // Mirror axes and the chosen inserted chart belong to one chart.
  useEffect(() => { useTools.getState().setMirror(NO_MIRROR); useTools.getState().setActiveObject(null); }, [chartId]);

  // Undo/redo and tool keys (plan §7.3).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (document.querySelector('dialog[open]')) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const editor = useEditor.getState();
      if (mod && key === 'z' && !e.shiftKey) { e.preventDefault(); editor.undo(); return; }
      if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) { e.preventDefault(); editor.redo(); return; }
      if (mod || e.altKey) return;
      const tools = useTools.getState();
      // CMP-05: arrow keys move the chosen inserted chart (Shift = 5 cells).
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (arrows[e.key] && tools.tool === 'insert' && tools.insert === 'chart' && tools.activeObjectId) {
        e.preventDefault();
        const [dx, dy] = arrows[e.key]!;
        const n = e.shiftKey ? 5 : 1;
        nudgeActive(dx * n, dy * n);
        return;
      }
      if (TOOL_KEYS[key] && TOOLS.includes(TOOL_KEYS[key])) tools.setTool(TOOL_KEYS[key]);
      else if (key === '[') tools.setBrush(tools.brush - 1);
      else if (key === ']') tools.setBrush(tools.brush + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const nextConflictCell = () => {
    const i = nextConflict(conflicts, conflictAt);
    if (i === null || !chart) return;
    setConflictAt(i);
    editorCanvas.current?.focusCell({ x: i % chart.width, y: Math.floor(i / chart.width) });
  };

  const back = () => { void useEditor.getState().close(); closeChartRoute(); };

  if (!exists) {
    return (
      <Page title={t('page.title')}>
        <p className="kg-empty">{t('editor.notFound')}</p>
        <button type="button" className="kg-btn" onClick={back}>{t('editor.back')}</button>
      </Page>
    );
  }
  if (!chart || !shown) return null;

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
        <button type="button" className="kg-icon-btn" disabled={!canUndo} onClick={() => useEditor.getState().undo()}
          aria-label={t('editor.undo')} title={t('editor.undo')}><UndoIcon /></button>
        <button type="button" className="kg-icon-btn" disabled={!canRedo} onClick={() => useEditor.getState().redo()}
          aria-label={t('editor.redo')} title={t('editor.redo')}><RedoIcon /></button>
        <button type="button" className="kg-icon-btn" onClick={() => setSettingsOpen(true)}
          aria-label={t('editor.settings')} title={t('editor.settings')}><GearIcon /></button>
      </header>

      <div className="kg-editor__stage">
        <ChartCanvas
          ref={(c) => { editorCanvas.current = c; }} chart={shown} aspect={cellAspect(chart.gauge)} guideThickness={guideThickness}
          onCell={setCell} onZoom={setZoom} tool={editorCellTool} selection={tool === 'select' ? selection : null} mirror={mirror} mirrorActive={tool === 'mirror'}
          image={chart.referenceImage} imageActive={adjustImage} objectFrame={activeObject} conflicts={conflicts} label={t('editor.previewLabel', { name: chart.name })}
        />
        <div className="kg-zoom kg-zoom--floating" role="group" aria-label={t('editor.zoom.label')}>
          <button type="button" className="kg-btn kg-btn--small" onClick={() => editorCanvas.current?.zoomOut()} aria-label={t('editor.zoom.out')}>−</button>
          <button type="button" className="kg-btn kg-btn--small" onClick={() => editorCanvas.current?.fit()}>{t('editor.zoom.fit')}</button>
          <button type="button" className="kg-btn kg-btn--small" onClick={() => editorCanvas.current?.actual()}>{t('editor.zoom.percent', { percent: zoom })}</button>
          <button type="button" className="kg-btn kg-btn--small" onClick={() => editorCanvas.current?.zoomIn()} aria-label={t('editor.zoom.in')}>+</button>
        </div>
      </div>

      <footer className="kg-editor__bottom">
        <p className="kg-editor__info" aria-live="polite">
          {tool === 'mirror' && (mirror.x2 !== null || mirror.y2 !== null)
            ? t('tools.hint.mirror')
            : adjustImage && chart.referenceImage?.visible
            ? t('image.adjustHint')
            : objectsMode && chart.objects.length > 0 && !cell
            ? t('objects.hint')
            : cellInfo ?? `${t('editor.cells', { width: chart.width, height: chart.height })} · ${physical}`}
        </p>
        {editTarget && (
          <div className="kg-edit-target" role="status">
            <span className="kg-edit-target__text">
              {editTarget.locked ? t('objects.drawingOnLocked', { name: editTarget.name }) : t('objects.drawingOn', { name: editTarget.name })}
            </span>
            <button type="button" className="kg-btn kg-btn--small" onClick={() => useTools.getState().setEditObject(false)}>
              {t('objects.backToBase')}
            </button>
          </div>
        )}
        {objectsMode && conflicts.length > 0 && (
          <div className="kg-conflicts" role="status">
            <span className="kg-conflicts__text">{t('objects.conflicts', { count: conflicts.length })}</span>
            <button type="button" className="kg-btn kg-btn--small" onClick={nextConflictCell}>{t('objects.nextConflict')}</button>
          </div>
        )}
        <ToolOptions chart={chart} />
        {showPalette && <PaletteStrip chart={chart} onEdit={() => setPaletteOpen(true)} />}
        <Toolbar chart={chart} />
      </footer>

      {settingsOpen && <ChartSettingsSheet chart={chart} onClose={() => setSettingsOpen(false)} />}
      {paletteOpen && <PalettePanel chart={chart} onClose={() => setPaletteOpen(false)} />}
    </section>
  );
}
