import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { contentOf } from '../../core/chart/edits';
import { anchoredWindow, resizeWindow, type Anchor } from '../../core/chart/structure';
import { MAX_CHART_HEIGHT, MAX_CHART_WIDTH } from '../../core/model/constants';
import type { Chart } from '../../core/model/types';
import { newId, nowIso } from '../../state/ids';
import { useLibrary } from '../../state/libraryStore';
import { TextField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { openChart } from './designRoute';
import { useApply } from './useApply';

const ANCHORS: Anchor[] = ['start', 'center', 'end'];
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4);

/**
 * Resize or crop (ED-12): a new width and height, and which part stays in place
 * (one of nine anchors). New cells are background, or missing stitches on
 * request. "Save as a new chart" leaves this chart unchanged.
 */
export function ResizeSheet({ chart, onClose, onDone = onClose }: { chart: Chart; onClose: () => void; onDone?: (() => void) | undefined }) {
  const { t } = useTranslation('design');
  const { t: tc } = useTranslation('common');
  const toast = useToast((s) => s.show);
  const apply = useApply(chart);
  const [w, setW] = useState(String(chart.width));
  const [h, setH] = useState(String(chart.height));
  const [ax, setAx] = useState<Anchor>('center');
  const [ay, setAy] = useState<Anchor>('center');
  const [missing, setMissing] = useState(false);
  const [asNew, setAsNew] = useState(false);
  const W = Number(w), H = Number(h);
  const valid = W >= 1 && H >= 1 && W <= MAX_CHART_WIDTH && H <= MAX_CHART_HEIGHT;

  const save = async () => {
    const win = anchoredWindow(chart, W, H, ax, ay);
    const r = resizeWindow(contentOf(chart), win.left, win.top, win.width, win.height, { fillMissing: missing });
    if (!r.ok) { toast(t(`palette.errors.${r.error}`), 'error'); return; }
    if (!asNew) { if (apply(r)) onDone(); return; }
    try {
      const now = nowIso();
      const copy: Chart = {
        ...chart, ...r.content, id: newId(), createdAt: now, updatedAt: now,
        name: t('resize.newName', { name: chart.name }), derivedFromId: chart.id,
      };
      await useLibrary.getState().addChart(copy);
      onDone();
      openChart(copy.id);
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    }
  };

  return (
    <Sheet open title={t('edit.resize')} onClose={onClose} submitLabel={t('resize.apply')} submitDisabled={!valid}
      onSubmit={() => void save()}>
      <div className="kg-field-row">
        <TextField label={t('resize.width')} value={w} onChange={setW} normalize={digits} inputMode="decimal" maxLength={3} />
        <TextField label={t('resize.height')} value={h} onChange={setH} normalize={digits} inputMode="decimal" maxLength={4} />
      </div>
      <p className="kg-note">{t('resize.current', { w: chart.width, h: chart.height, maxW: MAX_CHART_WIDTH, maxH: MAX_CHART_HEIGHT })}</p>
      <div className="kg-field">
        <span className="kg-field__label">{t('resize.anchor')}</span>
        <div className="kg-anchor" role="radiogroup" aria-label={t('resize.anchor')}>
          {ANCHORS.map((y) => ANCHORS.map((x) => (
            <button key={`${x}${y}`} type="button" role="radio" aria-checked={ax === x && ay === y}
              aria-label={t(`resize.anchors.${y}-${x}`)} className="kg-anchor__cell"
              onClick={() => { setAx(x); setAy(y); }} />
          )))}
        </div>
        <p className="kg-field__hint">{t('resize.anchorHint')}</p>
      </div>
      {chart.type === 'simple' && <Toggle label={t('resize.fillMissing')} checked={missing} onChange={setMissing} />}
      <Toggle label={t('resize.asNew')} checked={asNew} onChange={setAsNew} />
    </Sheet>
  );
}
