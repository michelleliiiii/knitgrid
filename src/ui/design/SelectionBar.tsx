import { useTranslation } from 'react-i18next';
import {
  clipRect, cutSelection, fillRectDiff, liftSelection, pasteDiff, transformSelectionDiff,
} from '../../core/chart/selection';
import { isEmptyDiff, type CellDiff } from '../../core/chart/edits';
import type { Transform } from '../../core/chart/transform';
import { paintValue } from '../../core/chart/tools';
import type { Chart } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { useSelection } from '../../state/selectionStore';
import { useTools } from '../../state/toolStore';

/**
 * Actions for the selection (ED-07): copy, cut, paste, rotate, flip, fill,
 * erase. Each change is one undo step.
 */
export function SelectionBar({ chart }: { chart: Chart }) {
  const { t } = useTranslation('design');
  const { rect, clipboard, transparent, setRect, setClipboard, setTransparent } = useSelection();
  const pen = useTools((s) => s.pen);
  const opts = { background: chart.backgroundColorId, transparentBackground: transparent };
  const perform = (diff: CellDiff) => { if (!isEmptyDiff(diff)) useEditor.getState().perform({ kind: 'cells', diff }); };

  const transform = (tr: Transform) => {
    if (!rect) return;
    const r = transformSelectionDiff(chart, chart.cells, rect, tr, { ...opts, transparentBackground: false });
    perform(r.diff);
    setRect(clipRect(chart, r.rect));
  };

  const paste = () => {
    if (!clipboard) return;
    const at = rect ?? { x: 0, y: 0 };
    perform(pasteDiff(chart, chart.cells, clipboard, at.x, at.y, opts));
    setRect(clipRect(chart, { x: at.x, y: at.y, width: clipboard.width, height: clipboard.height }));
  };

  const b = (label: string, onClick: () => void, disabled = false) => (
    <button type="button" className="kg-btn kg-btn--small" disabled={disabled} onClick={onClick}>{label}</button>
  );

  return (
    <div className="kg-selection-bar" role="toolbar" aria-label={t('select.label')}>
      {!rect && <span className="kg-tool-options__label">{t('select.hint')}</span>}
      {b(t('select.all'), () => setRect({ x: 0, y: 0, width: chart.width, height: chart.height }))}
      {rect && b(t('select.copy'), () => setClipboard(liftSelection(chart, chart.cells, rect)))}
      {rect && b(t('select.cut'), () => {
        const r = cutSelection(chart, chart.cells, rect, chart.backgroundColorId);
        setClipboard(r.grid);
        perform(r.diff);
      })}
      {b(t('select.paste'), paste, !clipboard)}
      {rect && b(t('select.rotate'), () => transform('rotateCW'))}
      {rect && b(t('select.flipH'), () => transform('flipH'))}
      {rect && b(t('select.flipV'), () => transform('flipV'))}
      {rect && b(t('select.fill'), () => perform(fillRectDiff(chart, chart.cells, rect, paintValue(chart, 'fill', pen))))}
      {rect && b(t('select.erase'), () => perform(fillRectDiff(chart, chart.cells, rect, chart.backgroundColorId)))}
      {rect && b(t('select.none'), () => setRect(null))}
      <label className="kg-check kg-check--small">
        <input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} />
        <span>{t('select.transparent')}</span>
      </label>
    </div>
  );
}
