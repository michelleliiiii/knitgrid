import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { needsDoubleKnittingMapping, suggestDoubleKnittingPlan, toDoubleKnitting, toSimple } from '../../core/chart/chartType';
import { contentOf } from '../../core/chart/edits';
import { usedColorIds } from '../../core/chart/palette';
import { hasMissingStitches } from '../../core/chart/stitches';
import type { Chart } from '../../core/model/types';
import { SelectField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useApply } from './useApply';

/**
 * Change chart type (D-06, ED-15, NS-05). To Simple: nothing else changes. To
 * Double knitting: keep the background and one other color; every other color
 * becomes one of the two. Missing stitches must become background first (A-19).
 */
export function TypeSwitchSheet({ chart, onClose, onDone = onClose }: { chart: Chart; onClose: () => void; onDone?: (() => void) | undefined }) {
  const { t } = useTranslation('design');
  const apply = useApply(chart);
  const toDk = chart.type === 'simple';
  const content = contentOf(chart);
  const suggestion = toDk ? suggestDoubleKnittingPlan(content) : null;
  const [second, setSecond] = useState(String(suggestion?.keep[1] ?? ''));
  const [map, setMap] = useState<Record<number, number>>(suggestion?.map ?? {});
  const [convertMissing, setConvertMissing] = useState(false);
  const missing = hasMissingStitches(chart.cells);
  const mapping = toDk && needsDoubleKnittingMapping(content);
  const used = new Set(usedColorIds(content));
  const bg = chart.backgroundColorId;
  const keep: [number, number] = [bg, Number(second)];
  const name = (id: number) => { const p = chart.palette.find((x) => x.id === id); return p?.name ?? p?.hex ?? String(id); };
  const keptOptions = keep.map((id) => ({ value: String(id), label: name(id) }));

  const run = () => {
    if (!toDk) return apply(toSimple(content));
    const fullMap: Record<number, number> = {};
    for (const p of chart.palette) {
      if (keep.includes(p.id)) continue;
      fullMap[p.id] = map[p.id] !== undefined && keep.includes(map[p.id]!) ? map[p.id]! : keep[1];
    }
    return apply(toDoubleKnitting(content, { keep, map: fullMap, convertMissing }));
  };

  return (
    <Sheet open title={t('type.title')} onClose={onClose}
      submitLabel={toDk ? t('type.toDk') : t('type.toSimple')}
      submitDisabled={(toDk && missing && !convertMissing) || (mapping && second === '')}
      onSubmit={() => { if (run()) onDone(); }}>
      <p>{toDk ? t('type.dkExplain') : t('type.simpleExplain')}</p>
      {toDk && missing && (
        <Toggle label={t('type.convertMissing')} hint={t('type.convertMissingHint')} checked={convertMissing} onChange={setConvertMissing} />
      )}
      {mapping && (
        <>
          <p className="kg-note">{t('type.keepBackground', { name: name(bg) })}</p>
          <SelectField label={t('type.second')} value={second} onChange={setSecond}
            options={chart.palette.filter((p) => p.id !== bg).map((p) => ({ value: String(p.id), label: name(p.id) }))} />
          {chart.palette.filter((p) => !keep.includes(p.id)).map((p) => (
            <SelectField key={p.id}
              label={t('type.becomes', { name: name(p.id) }) + (used.has(p.id) ? '' : ` ${t('type.unused')}`)}
              value={String(map[p.id] !== undefined && keep.includes(map[p.id]!) ? map[p.id] : keep[1])}
              onChange={(v) => setMap({ ...map, [p.id]: Number(v) })} options={keptOptions} />
          ))}
        </>
      )}
    </Sheet>
  );
}
