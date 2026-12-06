import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stateEdit, isEmptyDiff, type ChartContent } from '../../core/chart/edits';
import { centreAxes, copyAcross, type CopyDirection } from '../../core/chart/mirror';
import { missingToBackgroundDiff, replaceColorDiff, swapDoubleKnittingColors } from '../../core/chart/palette';
import type { OpResult } from '../../core/chart/result';
import { hasMissingStitches } from '../../core/chart/stitches';
import { clearChart } from '../../core/chart/structure';
import { transformChart, type Transform } from '../../core/chart/transform';
import { NO_STITCH } from '../../core/model/constants';
import type { Chart } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { useSelection } from '../../state/selectionStore';
import { useTools } from '../../state/toolStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SelectField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { ResizeSheet } from './ResizeSheet';
import { RowsColumnsSheet } from './RowsColumnsSheet';
import { TypeSwitchSheet } from './TypeSwitchSheet';

type Mode = 'menu' | 'mirror' | 'replace' | 'rows' | 'resize' | 'type' | 'clear';

/** Apply a structural result as one undo step, or show why it was refused. */
export function useApply(chart: Chart) {
  const { t } = useTranslation('design');
  const toast = useToast((s) => s.show);
  return (r: OpResult | ChartContent): boolean => {
    const result: OpResult = 'ok' in r ? r : { ok: true, content: r };
    if (!result.ok) { toast(t(`palette.errors.${result.error}`), 'error'); return false; }
    useEditor.getState().perform(stateEdit(chart, result.content));
    useSelection.getState().setRect(null);
    return true;
  };
}

/** Editing actions that are not drawing tools (ED-08 to ED-13, ED-15, NS-04). */
export function EditMenu({ chart, onClose }: { chart: Chart; onClose: () => void }) {
  const { t } = useTranslation('design');
  const [mode, setMode] = useState<Mode>('menu');
  const apply = useApply(chart);
  const { mirror, setMirror } = useTools();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const dk = chart.type === 'double-knitting';
  const missing = hasMissingStitches(chart.cells);

  const transform = (tr: Transform) => { if (apply(transformChart(chart, tr))) onClose(); };
  const cellsEdit = (diff: ReturnType<typeof missingToBackgroundDiff> | null) => {
    if (diff && !isEmptyDiff(diff)) useEditor.getState().perform({ kind: 'cells', diff });
  };

  if (mode === 'rows') return <RowsColumnsSheet chart={chart} onClose={onClose} />;
  if (mode === 'resize') return <ResizeSheet chart={chart} onClose={onClose} />;
  if (mode === 'type') return <TypeSwitchSheet chart={chart} onClose={onClose} />;

  if (mode === 'clear') {
    return (
      <ConfirmDialog open danger title={t('edit.clearTitle')} confirmLabel={t('edit.clear')}
        onCancel={() => setMode('menu')} onConfirm={() => { apply(clearChart(chart)); onClose(); }}>
        <p>{t('edit.clearText')}</p>
      </ConfirmDialog>
    );
  }

  if (mode === 'replace') {
    const options = [
      { value: '', label: t('edit.choose') },
      ...chart.palette.map((p) => ({
        value: String(p.id),
        label: `${p.name ?? p.hex}${p.id === chart.backgroundColorId ? ` (${t('palette.isBackground')})` : ''}`,
      })),
      ...(dk ? [] : [{ value: String(NO_STITCH), label: t('palette.missing') }]),
    ];
    return (
      <Sheet open title={t('edit.replaceTitle')} onClose={onClose} submitLabel={t('edit.replace')}
        submitDisabled={from === '' || to === '' || from === to}
        onSubmit={() => { cellsEdit(replaceColorDiff(chart, Number(from), Number(to))); onClose(); }}>
        <SelectField label={t('edit.replaceFrom')} value={from} onChange={setFrom} options={options} />
        <SelectField label={t('edit.replaceTo')} value={to} onChange={setTo} options={options} />
        <p className="kg-note">{t('edit.replaceNote')}</p>
      </Sheet>
    );
  }

  if (mode === 'mirror') {
    const centre = centreAxes(chart);
    const step = (axis: 'x2' | 'y2', d: number) => {
      const max = axis === 'x2' ? 2 * chart.width : 2 * chart.height;
      const v = mirror[axis];
      if (v === null) return;
      setMirror({ ...mirror, [axis]: Math.min(max - 1, Math.max(1, v + d)) });
    };
    const copy = (dir: CopyDirection) => cellsEdit(copyAcross(chart, chart.cells, mirror, dir));
    const pos = (v: number | null) => (v === null ? '' : t('edit.axisAt', { n: v / 2 }));
    return (
      <Sheet open title={t('edit.mirrorTitle')} onClose={onClose}>
        <p className="kg-note">{t('edit.mirrorHelp')}</p>
        <Toggle label={t('edit.vertical')} checked={mirror.x2 !== null}
          onChange={(on) => setMirror({ ...mirror, x2: on ? centre.x2 : null })} />
        {mirror.x2 !== null && (
          <div className="kg-axis-row">
            <button type="button" className="kg-btn kg-btn--small" onClick={() => step('x2', -1)}>{t('edit.left')}</button>
            <span>{pos(mirror.x2)}</span>
            <button type="button" className="kg-btn kg-btn--small" onClick={() => step('x2', 1)}>{t('edit.right')}</button>
            <button type="button" className="kg-btn kg-btn--small" onClick={() => setMirror({ ...mirror, x2: centre.x2 })}>{t('edit.centre')}</button>
          </div>
        )}
        <Toggle label={t('edit.horizontal')} checked={mirror.y2 !== null}
          onChange={(on) => setMirror({ ...mirror, y2: on ? centre.y2 : null })} />
        {mirror.y2 !== null && (
          <div className="kg-axis-row">
            <button type="button" className="kg-btn kg-btn--small" onClick={() => step('y2', -1)}>{t('edit.up')}</button>
            <span>{pos(mirror.y2)}</span>
            <button type="button" className="kg-btn kg-btn--small" onClick={() => step('y2', 1)}>{t('edit.down')}</button>
            <button type="button" className="kg-btn kg-btn--small" onClick={() => setMirror({ ...mirror, y2: centre.y2 })}>{t('edit.centre')}</button>
          </div>
        )}
        {(mirror.x2 !== null || mirror.y2 !== null) && (
          <>
            <h3 className="kg-card__title">{t('edit.copyAcross')}</h3>
            <div className="kg-actions kg-actions--row">
              {mirror.x2 !== null && <button type="button" className="kg-btn" onClick={() => copy('leftToRight')}>{t('edit.leftToRight')}</button>}
              {mirror.x2 !== null && <button type="button" className="kg-btn" onClick={() => copy('rightToLeft')}>{t('edit.rightToLeft')}</button>}
              {mirror.y2 !== null && <button type="button" className="kg-btn" onClick={() => copy('topToBottom')}>{t('edit.topToBottom')}</button>}
              {mirror.y2 !== null && <button type="button" className="kg-btn" onClick={() => copy('bottomToTop')}>{t('edit.bottomToTop')}</button>}
            </div>
          </>
        )}
      </Sheet>
    );
  }

  const item = (label: string, onClick: () => void, extra?: string) => (
    <button type="button" className={`kg-btn kg-btn--block${extra ? ` ${extra}` : ''}`} onClick={onClick}>{label}</button>
  );

  return (
    <Sheet open title={t('edit.title')} onClose={onClose}>
      <div className="kg-menu">
        <h3 className="kg-menu__title">{t('edit.drawing')}</h3>
        {item(mirror.x2 !== null || mirror.y2 !== null ? t('edit.mirrorOn') : t('edit.mirror'), () => setMode('mirror'))}
        <h3 className="kg-menu__title">{t('edit.colors')}</h3>
        {item(t('edit.replaceTitle'), () => { setFrom(''); setTo(''); setMode('replace'); })}
        {dk && item(t('edit.swap'), () => { if (apply(swapDoubleKnittingColors(chart))) onClose(); })}
        {!dk && missing && item(t('edit.missingToBackground'), () => { cellsEdit(missingToBackgroundDiff(chart)); onClose(); })}
        <h3 className="kg-menu__title">{t('edit.wholeChart')}</h3>
        <div className="kg-actions kg-actions--row">
          <button type="button" className="kg-btn" onClick={() => transform('rotateCW')}>{t('edit.rotateCW')}</button>
          <button type="button" className="kg-btn" onClick={() => transform('rotateCCW')}>{t('edit.rotateCCW')}</button>
          <button type="button" className="kg-btn" onClick={() => transform('rotate180')}>{t('edit.rotate180')}</button>
          <button type="button" className="kg-btn" onClick={() => transform('flipH')}>{t('edit.flipH')}</button>
          <button type="button" className="kg-btn" onClick={() => transform('flipV')}>{t('edit.flipV')}</button>
        </div>
        {item(t('edit.rowsColumns'), () => setMode('rows'))}
        {item(t('edit.resize'), () => setMode('resize'))}
        {item(t('edit.type'), () => setMode('type'))}
        {item(t('edit.clear'), () => setMode('clear'), 'kg-btn--danger-plain')}
      </div>
    </Sheet>
  );
}
