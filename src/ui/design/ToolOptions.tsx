import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isEmptyDiff } from '../../core/chart/edits';
import { copyAcross, type CopyDirection } from '../../core/chart/mirror';
import { missingToBackgroundDiff, swapDoubleKnittingColors } from '../../core/chart/palette';
import { hasMissingStitches } from '../../core/chart/stitches';
import { clearChart } from '../../core/chart/structure';
import { transformChart, type Transform } from '../../core/chart/transform';
import { MAX_BRUSH_SIZE, MIN_BRUSH_SIZE } from '../../core/model/constants';
import type { Chart } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { useTools } from '../../state/toolStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Segmented } from '../components/fields';
import { ImageOptions } from './ImageOptions';
import { ObjectOptions } from './ObjectOptions';
import { SelectionBar } from './SelectionBar';
import { TRANSFORM_ICONS } from './toolIcons';
import { useApply } from './useApply';

/**
 * The options row above the tool bar, for the active tool. Everything stays on
 * the editor screen so the chart is visible while it changes.
 */
export function ToolOptions({ chart }: { chart: Chart }) {
  const tool = useTools((s) => s.tool);
  switch (tool) {
    case 'pen': return <BrushOptions chart={chart} />;
    case 'fill':
    case 'eyedropper': return <FillPickOptions />;
    case 'insert': return <InsertOptions chart={chart} />;
    case 'select': return <SelectionBar chart={chart} />;
    case 'mirror': return <MirrorOptions chart={chart} />;
    case 'transform': return <TransformOptions chart={chart} />;
  }
}

/** Brush size (ED-01) and Clear (ED-13; with the Pen since the owner's review 2026-12-09). */
function BrushOptions({ chart }: { chart: Chart }) {
  const { t } = useTranslation('design');
  const { brush, setBrush } = useTools();
  const apply = useApply(chart);
  const [confirmClear, setConfirmClear] = useState(false);
  return (
    <div className="kg-tool-options">
      <span className="kg-tool-options__label">{t('tools.brush')}</span>
      <button type="button" className="kg-btn kg-btn--small" disabled={brush <= MIN_BRUSH_SIZE}
        onClick={() => setBrush(brush - 1)} aria-label={t('tools.brushSmaller')}>−</button>
      <span className="kg-tool-options__value" aria-live="polite">{t('tools.brushSize', { n: brush })}</span>
      <button type="button" className="kg-btn kg-btn--small" disabled={brush >= MAX_BRUSH_SIZE}
        onClick={() => setBrush(brush + 1)} aria-label={t('tools.brushLarger')}>+</button>
      <button type="button" className="kg-btn kg-btn--small kg-btn--danger-plain kg-tool-options__end" onClick={() => setConfirmClear(true)}>{t('edit.clear')}</button>
      {confirmClear && (
        <ConfirmDialog open danger title={t('edit.clearTitle')} confirmLabel={t('edit.clear')}
          onCancel={() => setConfirmClear(false)} onConfirm={() => { apply(clearChart(chart)); setConfirmClear(false); }}>
          <p>{t('edit.clearText')}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

/** Fill (ED-04) and Pick (ED-03) share one tool bar button. */
function FillPickOptions() {
  const { t } = useTranslation('design');
  const { tool, setTool } = useTools();
  const value = tool === 'eyedropper' ? 'eyedropper' : 'fill';
  return (
    <div className="kg-tool-options">
      <Segmented label={t('tools.fillOrPick')} hideLabel value={value} onChange={setTool}
        options={[{ value: 'fill', label: t('tools.fill') }, { value: 'eyedropper', label: t('tools.eyedropper') }]} />
      <span className="kg-tool-options__hint">{t(value === 'fill' ? 'tools.hint.fill' : 'tools.hint.eyedropper')}</span>
    </div>
  );
}

/**
 * Insert: outline shapes (ED-05), the reference image (REF-01 to REF-04) or
 * another chart (CMP-01 to CMP-05), chosen with a switch on top.
 */
function InsertOptions({ chart }: { chart: Chart }) {
  const { t } = useTranslation('design');
  const { insert, setInsert, lastShape } = useTools();
  const mode = insert === 'image' || insert === 'chart' ? insert : 'shapes';
  return (
    <div className="kg-tool-options kg-tool-options--stack">
      <Segmented label={t('tools.insertKind')} hideLabel value={mode}
        onChange={(m) => setInsert(m === 'shapes' ? lastShape : m)}
        options={[
          { value: 'shapes', label: t('tools.shapes') },
          { value: 'image', label: t('image.label') },
          { value: 'chart', label: t('objects.label') },
        ]} />
      {mode === 'shapes' && (
        <Segmented label={t('tools.shapeKind')} hideLabel value={insert} onChange={setInsert}
          options={[
            { value: 'rectangle', label: t('tools.rectangle') },
            { value: 'ellipse', label: t('tools.ellipse') },
            { value: 'triangle', label: t('tools.triangle') },
          ]} />
      )}
      {mode === 'image' && <ImageOptions chart={chart} />}
      {mode === 'chart' && <ObjectOptions chart={chart} />}
    </div>
  );
}

/** Mirror drawing (ED-08): axes on/off and copy across; the axes are dragged on the chart. */
function MirrorOptions({ chart }: { chart: Chart }) {
  const { t } = useTranslation('design');
  const { mirror, setMirror } = useTools();
  const copy = (dir: CopyDirection) => {
    const diff = copyAcross(chart, chart.cells, mirror, dir);
    if (!isEmptyDiff(diff)) useEditor.getState().perform({ kind: 'cells', diff });
  };
  const toggle = (axis: 'x2' | 'y2') => setMirror({
    ...mirror, [axis]: mirror[axis] === null ? (axis === 'x2' ? chart.width : chart.height) : null,
  });
  const copyBtn = (dir: CopyDirection, arrow: string) => (
    <button type="button" className="kg-btn kg-btn--small" onClick={() => copy(dir)}
      aria-label={`${t('edit.copy')}: ${t(`edit.${dir}`)}`} title={t(`edit.${dir}`)}>{arrow}</button>
  );
  const on = mirror.x2 !== null || mirror.y2 !== null;
  return (
    <div className="kg-tool-options kg-tool-options--scroll">
      <button type="button" className="kg-btn kg-btn--small kg-btn--toggle" aria-pressed={mirror.x2 !== null} onClick={() => toggle('x2')}>
        {t('edit.vertical')}
      </button>
      <button type="button" className="kg-btn kg-btn--small kg-btn--toggle" aria-pressed={mirror.y2 !== null} onClick={() => toggle('y2')}>
        {t('edit.horizontal')}
      </button>
      {on && <span className="kg-tool-options__label">{t('edit.copy')}</span>}
      {mirror.x2 !== null && copyBtn('leftToRight', '→')}
      {mirror.x2 !== null && copyBtn('rightToLeft', '←')}
      {mirror.y2 !== null && copyBtn('topToBottom', '↓')}
      {mirror.y2 !== null && copyBtn('bottomToTop', '↑')}
      {!on && <span className="kg-tool-options__hint">{t('tools.hint.mirrorOff')}</span>}
    </div>
  );
}

const TRANSFORMS: Transform[] = ['rotateCW', 'rotateCCW', 'rotate180', 'flipH', 'flipV'];

/** Whole chart (ED-10, NS-04, ED-09): rotate, flip, missing → background, reverse the two DK colors. */
function TransformOptions({ chart }: { chart: Chart }) {
  const { t } = useTranslation('design');
  const apply = useApply(chart);
  const missing = chart.type === 'simple' && hasMissingStitches(chart.cells);
  return (
    <div className="kg-tool-options kg-tool-options--scroll">
      {TRANSFORMS.map((tr) => {
        const TrIcon = TRANSFORM_ICONS[tr];
        return (
          <button key={tr} type="button" className="kg-icon-btn kg-icon-btn--framed" onClick={() => apply(transformChart(chart, tr))}
            aria-label={t(`edit.${tr}`)} title={t(`edit.${tr}`)}><TrIcon /></button>
        );
      })}
      {missing && (
        <button type="button" className="kg-btn kg-btn--small" onClick={() => {
          const diff = missingToBackgroundDiff(chart);
          if (!isEmptyDiff(diff)) useEditor.getState().perform({ kind: 'cells', diff });
        }}>{t('edit.missingToBackground')}</button>
      )}
      {chart.type === 'double-knitting' && (
        // ED-09 "Swap colors" (owner 2026-12-09: "color reverse"): every cell takes the other color.
        <button type="button" className="kg-btn kg-btn--small" onClick={() => apply(swapDoubleKnittingColors(chart))}
          title={t('edit.reverseColorsHint')}>{t('edit.reverseColors')}</button>
      )}
    </div>
  );
}
