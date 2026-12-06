import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseLimitedDecimal, sanitizeDecimal } from '../../core/library/gaugeInput';
import { isWeightCode, isYarnUsed, YARN_WEIGHTS, yarnUsage } from '../../core/library/yarns';
import { isHexColor } from '../../core/model/color';
import type { SkeinLengthUnit, Yarn } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ColorField, Segmented, SelectField, TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';

const OTHER = '__other__';
/** Label numbers: up to 4 digits and 1 decimal (e.g. 1250.5 m, 100 g). */
const SKEIN_DIGITS = 4;
const SKEIN_DECIMALS = 1;
const cleanSkein = (text: string) => sanitizeDecimal(text, SKEIN_DECIMALS, SKEIN_DIGITS);
const parseSkein = (text: string) => parseLimitedDecimal(text, SKEIN_DECIMALS, SKEIN_DIGITS);

interface Props {
  yarn: Yarn | null;
  onClose: () => void;
  /** Called with the saved yarn (e.g. to tick a yarn made inside the new-project form). */
  onSaved?: ((yarn: Yarn) => void) | undefined;
}

/**
 * Create or edit a yarn (LIB-01); delete with a warning when it is in use (LIB-06).
 * Optional label length and grams (e.g. 380 m / 100 g) are stored for reference only.
 */
export function YarnForm({ yarn, onClose, onSaved }: Props) {
  const { t } = useTranslation('library');
  const { t: tc } = useTranslation('common');
  const { saveYarn, deleteYarn, gauges, charts, projects } = useLibrary();
  const toast = useToast((s) => s.show);

  const [name, setName] = useState(yarn?.name ?? '');
  const initialWeight = yarn?.weight ?? 'dk';
  const [weightChoice, setWeightChoice] = useState<string>(isWeightCode(initialWeight) ? initialWeight : OTHER);
  const [weightText, setWeightText] = useState(isWeightCode(initialWeight) ? '' : initialWeight);
  const [skeinLength, setSkeinLength] = useState(yarn?.skeinLength !== undefined ? String(yarn.skeinLength) : '');
  const [skeinUnit, setSkeinUnit] = useState<SkeinLengthUnit>(yarn?.skeinLengthUnit ?? 'm');
  const [skeinGrams, setSkeinGrams] = useState(yarn?.skeinGrams !== undefined ? String(yarn.skeinGrams) : '');
  const [colorHex, setColorHex] = useState(yarn?.colorHex ?? '#2F8FD8');
  const [colorName, setColorName] = useState(yarn?.colorName ?? '');
  const [notes, setNotes] = useState(yarn?.notes ?? '');
  const [tried, setTried] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const usage = useMemo(() => (yarn ? yarnUsage(yarn.id, { gauges, charts, projects }) : null), [yarn, gauges, charts, projects]);

  const lengthNum = parseSkein(skeinLength);
  const gramsNum = parseSkein(skeinGrams);
  const skeinStarted = skeinLength.trim() !== '' || skeinGrams.trim() !== '';
  const skeinError = skeinStarted && (lengthNum === null || gramsNum === null) ? t('yarns.errors.skein') : null;

  const nameError = name.trim() === '' ? t('yarns.errors.nameRequired') : null;
  const colorError = isHexColor(colorHex) ? null : t('yarns.errors.hex');
  const weight = weightChoice === OTHER ? weightText : weightChoice;

  const save = async () => {
    setTried(true);
    if (nameError || colorError || skeinError) return;
    setBusy(true);
    try {
      const skein = lengthNum !== null && gramsNum !== null ? { length: lengthNum, unit: skeinUnit, grams: gramsNum } : null;
      const saved = await saveYarn({ name, weight, colorHex, colorName, notes, skein }, yarn?.id);
      onSaved?.(saved);
      onClose();
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!yarn) return;
    setConfirmDelete(false);
    try {
      await deleteYarn(yarn.id);
      onClose();
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    }
  };

  return (
    <>
      <Sheet
        open title={yarn ? t('yarns.editTitle') : t('yarns.newTitle')}
        onClose={onClose} onSubmit={() => void save()} submitDisabled={busy}
        footer={yarn && (
          <button type="button" className="kg-btn kg-btn--danger-plain" onClick={() => setConfirmDelete(true)}>
            {t('yarns.delete')}
          </button>
        )}
      >
        <TextField label={t('yarns.name')} value={name} onChange={setName} error={tried ? nameError : null} autoFocus={!yarn} />

        <fieldset className="kg-fieldset">
          <legend className="kg-field__label">{t('yarns.skein')}</legend>
          <div className="kg-skein">
            <TextField
              label={t('yarns.skeinLength')} value={skeinLength} inputMode="decimal" maxLength={6} placeholder="380"
              normalize={cleanSkein} onChange={setSkeinLength}
            />
            <Segmented
              label={t('yarns.skeinUnit')} hideLabel value={skeinUnit}
              onChange={setSkeinUnit}
              options={[{ value: 'm', label: t('yarns.skeinUnits.m') }, { value: 'yd', label: t('yarns.skeinUnits.yd') }]}
            />
            <span className="kg-skein__per" aria-hidden="true">/</span>
            <TextField
              label={t('yarns.skeinGrams')} value={skeinGrams} inputMode="decimal" maxLength={6} placeholder="100" suffix="g"
              normalize={cleanSkein} onChange={setSkeinGrams}
            />
          </div>
          {skeinError && tried ? (
            <p className="kg-field__error" role="alert">{skeinError}</p>
          ) : (
            <p className="kg-field__hint">{t('yarns.skeinHint')}</p>
          )}
        </fieldset>

        <SelectField
          label={t('yarns.weight')} value={weightChoice} onChange={setWeightChoice}
          options={[
            ...YARN_WEIGHTS.map((w) => ({ value: w as string, label: t(`yarns.weights.${w}`) })),
            { value: OTHER, label: t('yarns.weightOther') },
          ]}
        />
        {weightChoice === OTHER && (
          <TextField label={t('yarns.weightCustom')} value={weightText} onChange={setWeightText} maxLength={60} />
        )}
        <ColorField
          label={t('yarns.color')} value={colorHex} onChange={setColorHex}
          error={tried || colorHex.length >= 7 ? colorError : null} pickLabel={t('yarns.pickColor')}
        />
        <TextField label={t('yarns.colorName')} value={colorName} onChange={setColorName} hint={t('yarns.optional')} maxLength={60} />
        <TextField label={t('yarns.notes')} value={notes} onChange={setNotes} hint={t('yarns.optional')} multiline />
      </Sheet>

      <ConfirmDialog
        open={confirmDelete} danger title={t('yarns.deleteTitle', { name: yarn?.name ?? '' })}
        confirmLabel={tc('action.delete')} onCancel={() => setConfirmDelete(false)} onConfirm={() => void remove()}
      >
        {usage && isYarnUsed(usage) ? (
          <>
            <p>{t('yarns.inUse', { gauges: usage.gauges, charts: usage.charts, projects: usage.projects })}</p>
            <p>{t('yarns.inUseKeep')}</p>
          </>
        ) : (
          <p>{t('yarns.notUsed')}</p>
        )}
      </ConfirmDialog>
    </>
  );
}
