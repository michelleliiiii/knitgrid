import { useTranslation } from 'react-i18next';
import { MAX_BRUSH_SIZE, MIN_BRUSH_SIZE } from '../../core/model/constants';
import { useTools } from '../../state/toolStore';
import { Segmented } from '../components/fields';
import type { Chart } from '../../core/model/types';
import { SelectionBar } from './SelectionBar';

/** Options for the active tool: brush size, or shape type (ED-01, ED-05). */
export function ToolOptions({ chart }: { chart: Chart }) {
  const { t } = useTranslation('design');
  const { tool, brush, setBrush, shape, shapeFilled, shapeSquare, setShape } = useTools();

  if (tool === 'pen' || tool === 'eraser') {
    return (
      <div className="kg-tool-options">
        <span className="kg-tool-options__label">{t('tools.brush')}</span>
        <button type="button" className="kg-btn kg-btn--small" disabled={brush <= MIN_BRUSH_SIZE}
          onClick={() => setBrush(brush - 1)} aria-label={t('tools.brushSmaller')}>−</button>
        <span className="kg-tool-options__value" aria-live="polite">{t('tools.brushSize', { n: brush })}</span>
        <button type="button" className="kg-btn kg-btn--small" disabled={brush >= MAX_BRUSH_SIZE}
          onClick={() => setBrush(brush + 1)} aria-label={t('tools.brushLarger')}>+</button>
      </div>
    );
  }
  if (tool === 'select') return <SelectionBar chart={chart} />;
  if (tool === 'shape') {
    return (
      <div className="kg-tool-options">
        <Segmented
          label={t('tools.shapeKind')} hideLabel value={shape} onChange={(v) => setShape({ shape: v })}
          options={[
            { value: 'rectangle', label: t('tools.rectangle') },
            { value: 'ellipse', label: t('tools.ellipse') },
            { value: 'triangle', label: t('tools.triangle') },
          ]}
        />
        <label className="kg-check kg-check--small">
          <input type="checkbox" checked={shapeFilled} onChange={(e) => setShape({ shapeFilled: e.target.checked })} />
          <span>{t('tools.filled')}</span>
        </label>
        <label className="kg-check kg-check--small">
          <input type="checkbox" checked={shapeSquare} onChange={(e) => setShape({ shapeSquare: e.target.checked })} />
          <span>{t('tools.square')}</span>
        </label>
      </div>
    );
  }
  return <div className="kg-tool-options kg-tool-options--hint">{t(tool === 'fill' ? 'tools.hint.fill' : 'tools.hint.eyedropper')}</div>;
}
