import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cellAspect, per10cmToPer4in, per4inToPer10cm } from '../../core/gauge/aspect';
import { STITCH_TYPES, type Gauge, type StitchType } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Segmented, SelectField, TextField } from '../components/fields';
import {
  COUNT_DECIMALS, formatNeedleSize, NEEDLE_DECIMALS, sanitizeDecimal, needleSizeDraft, parseLimitedDecimal, roundTo,
} from '../../core/library/gaugeInput';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { formatNumber } from '../format';
import { CellShape } from './CellShape';

type Basis = '10cm' | '4in';
const NONE = '__none__';

/** Counts are shown and stored with at most 1 decimal (owner decision). */
const countText = (n: number) => String(roundTo(n, COUNT_DECIMALS));
const cleanCount = (text: string) => sanitizeDecimal(text, COUNT_DECIMALS);
const cleanNeedle = (text: string) => sanitizeDecimal(text, NEEDLE_DECIMALS);

interface Props {
  gauge: Gauge | null;
  onClose: () => void;
}

/**
 * Create or edit a gauge (LIB-02). Counts can be typed per 10 cm or per 4 inches;
 * they are always stored per 10 cm. Double knitting counts stitch PAIRS.
 */
export function GaugeForm({ gauge, onClose }: Props) {
  const { t, i18n } = useTranslation('library');
  const { t: tc } = useTranslation('common');
  const { yarns, saveGauge, deleteGauge } = useLibrary();
  const toast = useToast((s) => s.show);

  const [yarnId, setYarnId] = useState<string>(gauge?.yarnId ?? NONE);
  const [stitchType, setStitchType] = useState<StitchType>(gauge?.stitchType ?? 'double-knitting');
  const [label, setLabel] = useState(gauge?.stitchTypeLabel ?? '');
  const [needle, setNeedle] = useState(needleSizeDraft(gauge?.needleSize ?? ''));
  const [basis, setBasis] = useState<Basis>('10cm');
  const [stitches, setStitches] = useState(gauge ? countText(gauge.stitchesPer10cm) : '');
  const [rows, setRows] = useState(gauge ? countText(gauge.rowsPer10cm) : '');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const toPer10 = (n: number) => (basis === '10cm' ? n : per4inToPer10cm(n));
  const s = parseLimitedDecimal(stitches, COUNT_DECIMALS);
  const r = parseLimitedDecimal(rows, COUNT_DECIMALS);
  const stitchesError = s === null ? t('gauges.errors.count') : null;
  const rowsError = r === null ? t('gauges.errors.count') : null;
  const needleMm = parseLimitedDecimal(needle, NEEDLE_DECIMALS);
  const needleError = needle.trim() !== '' && needleMm === null ? t('gauges.errors.needle') : null;
  const aspect = useMemo(
    () => (s && r ? cellAspect({ stitchesPer10cm: toPer10(s), rowsPer10cm: toPer10(r) }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s, r, basis],
  );

  const switchBasis = (next: Basis) => {
    if (next === basis) return;
    const convert = (text: string) => {
      const n = parseLimitedDecimal(text, COUNT_DECIMALS);
      if (n === null) return text;
      return countText(next === '4in' ? per10cmToPer4in(n) : per4inToPer10cm(n));
    };
    setStitches(convert(stitches));
    setRows(convert(rows));
    setBasis(next);
  };

  const pairs = stitchType === 'double-knitting';
  const per = basis === '10cm' ? t('gauges.per10cm') : t('gauges.per4in');

  const save = async () => {
    setTried(true);
    if (stitchesError || rowsError || needleError || s === null || r === null) return;
    setBusy(true);
    try {
      await saveGauge({
        yarnId: yarnId === NONE ? null : yarnId, stitchType, stitchTypeLabel: label,
        needleSize: needleMm === null ? '' : formatNeedleSize(needleMm),
        stitchesPer10cm: roundTo(toPer10(s), COUNT_DECIMALS), rowsPer10cm: roundTo(toPer10(r), COUNT_DECIMALS),
      }, gauge?.id);
      onClose();
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!gauge) return;
    setConfirmDelete(false);
    try {
      await deleteGauge(gauge.id);
      onClose();
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    }
  };

  return (
    <>
      <Sheet
        open title={gauge ? t('gauges.editTitle') : t('gauges.newTitle')}
        onClose={onClose} onSubmit={() => void save()} submitDisabled={busy}
        footer={gauge && (
          <button type="button" className="kg-btn kg-btn--danger-plain" onClick={() => setConfirmDelete(true)}>
            {t('gauges.delete')}
          </button>
        )}
      >
        <Segmented
          label={t('gauges.stitchType')} value={stitchType} onChange={setStitchType}
          options={STITCH_TYPES.map((v) => ({ value: v, label: t(`gauges.types.${v}`) }))}
        />
        {stitchType === 'other' && (
          <TextField label={t('gauges.stitchTypeLabel')} value={label} onChange={setLabel} maxLength={60} />
        )}
        <SelectField
          label={t('gauges.yarn')} value={yarnId} onChange={setYarnId} hint={t('yarns.optional')}
          options={[{ value: NONE, label: t('gauges.noYarn') }, ...yarns.map((y) => ({ value: y.id, label: y.name }))]}
        />
        <TextField
          label={t('gauges.needle')} value={needle} onChange={setNeedle} normalize={cleanNeedle}
          placeholder="3.5" suffix="mm" inputMode="decimal" maxLength={6} hint={t('yarns.optional')}
          error={tried ? needleError : null}
        />
        <Segmented
          label={t('gauges.measuredOver')} value={basis} onChange={switchBasis}
          options={[{ value: '10cm', label: t('gauges.over10cm') }, { value: '4in', label: t('gauges.over4in') }]}
        />
        <div className="kg-field-row">
          <TextField
            label={pairs ? t('gauges.pairsPer', { per }) : t('gauges.stitchesPer', { per })}
            value={stitches} onChange={setStitches} normalize={cleanCount} inputMode="decimal" maxLength={5}
            error={tried ? stitchesError : null}
          />
          <TextField
            label={t('gauges.rowsPer', { per })} value={rows} onChange={setRows} normalize={cleanCount} inputMode="decimal" maxLength={5}
            error={tried ? rowsError : null}
          />
        </div>
        {pairs && <p className="kg-note">{t('gauges.pairsNote')}</p>}
        <div className="kg-preview" aria-live="polite">
          <CellShape aspect={aspect ?? 1} size={44} />
          <span>
            {aspect
              ? t('gauges.cellShape', { ratio: formatNumber(aspect, i18n.language, 2) })
              : t('gauges.cellShapeUnknown')}
          </span>
        </div>
      </Sheet>
      <ConfirmDialog
        open={confirmDelete} danger title={t('gauges.deleteTitle')}
        confirmLabel={tc('action.delete')} onCancel={() => setConfirmDelete(false)} onConfirm={() => void remove()}
      >
        <p>{t('gauges.deleteText')}</p>
      </ConfirmDialog>
    </>
  );
}
