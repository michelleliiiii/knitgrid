import { useTranslation } from 'react-i18next';
import { cellAspect } from '../../core/gauge/aspect';
import { estimatedSnapshot, snapshotFromCounts, snapshotFromGauge, snapshotFromRatio } from '../../core/gauge/choice';
import { COUNT_DECIMALS, parseLimitedDecimal, sanitizeDecimal } from '../../core/library/gaugeInput';
import type { ChartType, GaugeSnapshot } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { Segmented, SelectField, TextField } from '../components/fields';
import { CellShape } from '../library/CellShape';
import { formatNumber } from '../format';

export type GaugeMode = 'saved' | 'counts' | 'ratio' | 'skip';

export interface GaugeDraft {
  mode: GaugeMode;
  gaugeId: string;
  stitches: string;
  rows: string;
  ratio: string;
}

export const emptyGaugeDraft = (hasSaved: boolean): GaugeDraft =>
  ({ mode: hasSaved ? 'saved' : 'counts', gaugeId: '', stitches: '', rows: '', ratio: '' });

const RATIO_DECIMALS = 2;

/** The snapshot a draft describes, or null while it is incomplete. */
export function draftToSnapshot(d: GaugeDraft, gauges: ReturnType<typeof useLibrary.getState>['gauges']): GaugeSnapshot | null {
  switch (d.mode) {
    case 'saved': {
      const g = gauges.find((x) => x.id === d.gaugeId);
      return g ? snapshotFromGauge(g) : null;
    }
    case 'counts': {
      const s = parseLimitedDecimal(d.stitches, COUNT_DECIMALS);
      const r = parseLimitedDecimal(d.rows, COUNT_DECIMALS);
      return s && r ? snapshotFromCounts(s, r) : null;
    }
    case 'ratio': {
      const r = parseLimitedDecimal(d.ratio, RATIO_DECIMALS, 1);
      return r ? snapshotFromRatio(r) : null;
    }
    case 'skip':
      return estimatedSnapshot();
  }
}

/** Chooses the cell shape: saved gauge, typed counts, typed ratio, or skip (CR-04). */
export function GaugePicker({ draft, onChange, chartType }: { draft: GaugeDraft; onChange: (d: GaugeDraft) => void; chartType: ChartType }) {
  const { t, i18n } = useTranslation('design');
  const { t: tl } = useTranslation('library');
  const gauges = useLibrary((s) => s.gauges);
  const yarns = useLibrary((s) => s.yarns);
  const snap = draftToSnapshot(draft, gauges);
  const pairs = chartType === 'double-knitting';
  const set = (patch: Partial<GaugeDraft>) => onChange({ ...draft, ...patch });

  const modes: { value: GaugeMode; label: string }[] = [
    ...(gauges.length ? [{ value: 'saved' as const, label: t('gauge.modes.saved') }] : []),
    { value: 'counts', label: t('gauge.modes.counts') },
    { value: 'ratio', label: t('gauge.modes.ratio') },
    { value: 'skip', label: t('gauge.modes.skip') },
  ];

  const gaugeLabel = (id: string) => {
    const g = gauges.find((x) => x.id === id)!;
    const yarn = g.yarnId ? yarns.find((y) => y.id === g.yarnId)?.name : undefined;
    const counts = tl(g.stitchType === 'double-knitting' ? 'gauges.summaryPairs' : 'gauges.summary', {
      stitches: formatNumber(g.stitchesPer10cm, i18n.language), rows: formatNumber(g.rowsPer10cm, i18n.language),
    });
    return [counts, g.needleSize, yarn].filter(Boolean).join(' · ');
  };

  return (
    <div>
      <Segmented label={t('gauge.how')} value={draft.mode} onChange={(mode) => set({ mode })} options={modes} />
      {draft.mode === 'saved' && (
        <SelectField
          label={t('gauge.saved')} value={draft.gaugeId} onChange={(gaugeId) => set({ gaugeId })}
          options={[{ value: '', label: t('gauge.choose') }, ...gauges.map((g) => ({ value: g.id, label: gaugeLabel(g.id) }))]}
        />
      )}
      {draft.mode === 'counts' && (
        <div className="kg-field-row">
          <TextField
            label={pairs ? tl('gauges.pairsPer', { per: tl('gauges.per10cm') }) : tl('gauges.stitchesPer', { per: tl('gauges.per10cm') })}
            value={draft.stitches} inputMode="decimal" maxLength={5}
            normalize={(v) => sanitizeDecimal(v, COUNT_DECIMALS)} onChange={(stitches) => set({ stitches })}
          />
          <TextField
            label={tl('gauges.rowsPer', { per: tl('gauges.per10cm') })} value={draft.rows} inputMode="decimal" maxLength={5}
            normalize={(v) => sanitizeDecimal(v, COUNT_DECIMALS)} onChange={(rows) => set({ rows })}
          />
        </div>
      )}
      {draft.mode === 'ratio' && (
        <TextField
          label={t('gauge.ratio')} hint={t('gauge.ratioHint')} value={draft.ratio} inputMode="decimal" maxLength={4} placeholder="1.36"
          normalize={(v) => sanitizeDecimal(v, RATIO_DECIMALS, 1)} onChange={(ratio) => set({ ratio })}
        />
      )}
      {draft.mode === 'skip' && <p className="kg-note">{t('gauge.skipNote')}</p>}
      <div className="kg-preview" aria-live="polite">
        <CellShape aspect={snap ? cellAspect(snap) : 1} size={44} />
        <span>{snap ? tl('gauges.cellShape', { ratio: formatNumber(cellAspect(snap), i18n.language, 2) }) : tl('gauges.cellShapeUnknown')}</span>
      </div>
    </div>
  );
}
