import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cellsForLength, physicalSizeCm, unitToCm } from '../../core/gauge/aspect';
import { hasPhysicalSize, suggestGauge } from '../../core/gauge/choice';
import { parseLimitedDecimal, sanitizeDecimal } from '../../core/library/gaugeInput';
import { isHexColor, normalizeHex, sameHex } from '../../core/model/color';
import { DK_PALETTE_SIZE, MAX_CHART_HEIGHT, MAX_CHART_WIDTH, MAX_PALETTE_SIZE, MIN_PALETTE_SIZE } from '../../core/model/constants';
import type { ChartType, PaletteColor, UUID } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { ColorField, Segmented, TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { sizeIn } from '../format';
import { choiceKey, paletteChoiceKey, paletteLink, useYarnColorChoices } from '../library/yarnChoice';
import type { YarnColorChoice } from '../../core/library/yarns';
import { openChart } from './designRoute';
import { draftToSnapshot, emptyGaugeDraft, GaugePicker, type GaugeDraft } from './GaugePicker';

const STEPS = ['name', 'type', 'colors', 'background', 'gauge', 'size'] as const;
type Step = (typeof STEPS)[number];

interface ColorDraft { hex: string; yarnId?: string; yarnColorId?: string; name?: string }

const digits = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);
/** Relative brightness 0..1, to suggest the lightest color as background. */
function brightness(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** New chart in six short steps (CR-01 to CR-05). */
export function NewChartWizard({ onClose, folderId = null }: { onClose: () => void; /** The folder the list was showing (owner 2026-12-09). */ folderId?: UUID | null }) {
  const { t, i18n } = useTranslation('design');
  const { t: tc } = useTranslation('common');
  const { gauges, createChart } = useLibrary();
  const choices = useYarnColorChoices();
  const unit = useSettings((s) => s.settings?.lengthUnit ?? 'cm');
  const toast = useToast((s) => s.show);

  const [step, setStep] = useState<Step>('name');
  const [name, setName] = useState('');
  const [type, setType] = useState<ChartType>('double-knitting');
  const [colors, setColors] = useState<ColorDraft[]>([]);
  const [customHex, setCustomHex] = useState('#2F8FD8');
  const [bgHex, setBgHex] = useState<string | null>(null);
  /** "Already in the list", shown in the colors step itself (owner 2026-12-09). */
  const [colorError, setColorError] = useState(false);
  const [gauge, setGauge] = useState<GaugeDraft>(emptyGaugeDraft(gauges.length > 0));
  /** The gauge was chosen for the user from the yarns (owner 2026-12-06), until they change it. */
  const [gaugeAuto, setGaugeAuto] = useState(false);
  const [gaugeTouched, setGaugeTouched] = useState(false);
  const [sizeMode, setSizeMode] = useState<'cells' | 'physical'>('cells');
  const [cellsW, setCellsW] = useState('15');
  const [cellsH, setCellsH] = useState('15');
  const [physW, setPhysW] = useState('');
  const [physH, setPhysH] = useState('');
  const [busy, setBusy] = useState(false);

  const snap = draftToSnapshot(gauge, gauges);
  const physicalOk = snap !== null && hasPhysicalSize(snap);
  const mode = physicalOk ? sizeMode : 'cells';

  const size = useMemo(() => {
    if (mode === 'cells') return { w: Number(cellsW) || 0, h: Number(cellsH) || 0 };
    const pw = parseLimitedDecimal(physW, 1, 4);
    const ph = parseLimitedDecimal(physH, 1, 4);
    if (!snap || pw === null || ph === null) return { w: 0, h: 0 };
    return {
      w: cellsForLength(unitToCm(pw, unit), snap.stitchesPer10cm),
      h: cellsForLength(unitToCm(ph, unit), snap.rowsPer10cm),
    };
  }, [mode, cellsW, cellsH, physW, physH, snap, unit]);

  // Background must be one of the chosen colors; default to the lightest.
  const background = colors.find((c) => bgHex && sameHex(c.hex, bgHex))
    ?? [...colors].sort((a, b) => brightness(b.hex) - brightness(a.hex))[0];

  const colorsProblem =
    type === 'double-knitting' && colors.length !== DK_PALETTE_SIZE ? t('wizard.colors.needTwo')
      : colors.length < MIN_PALETTE_SIZE ? t('wizard.colors.needMore')
        : null;
  const sizeProblem =
    size.w < 1 || size.h < 1 ? t('wizard.size.enter')
      : size.w > MAX_CHART_WIDTH || size.h > MAX_CHART_HEIGHT ? t('wizard.size.tooLarge', { w: MAX_CHART_WIDTH, h: MAX_CHART_HEIGHT })
        : null;
  const problem: Record<Step, string | null> = {
    name: name.trim() ? null : t('wizard.name.required'),
    type: null,
    colors: colorsProblem,
    background: background ? null : t('wizard.colors.needMore'),
    gauge: snap ? null : t('wizard.gauge.incomplete'),
    size: sizeProblem,
  };

  const index = STEPS.indexOf(step);
  const last = index === STEPS.length - 1;

  /** Each color of each yarn is its own choice, shown with the yarn name (owner 2026-12-06). */
  const toggleYarn = (y: YarnColorChoice) => {
    const key = choiceKey(y.yarn.id, y.color.id);
    setColorError(false);
    if (colors.some((c) => paletteChoiceKey(c) === key)) { setColors(colors.filter((c) => paletteChoiceKey(c) !== key)); return; }
    if (colors.some((c) => sameHex(c.hex, y.color.hex))) { setColorError(true); return; }
    setColors([...colors, { hex: y.color.hex.toUpperCase(), ...paletteLink(y) }]);
  };

  const addCustom = () => {
    if (!isHexColor(customHex)) return;
    const hex = normalizeHex(customHex);
    setColorError(false);
    if (colors.some((c) => sameHex(c.hex, hex))) { setColorError(true); return; }
    setColors([...colors, { hex }]);
  };

  const full = colors.length >= (type === 'double-knitting' ? DK_PALETTE_SIZE : MAX_PALETTE_SIZE);

  const create = async () => {
    if (!snap || !background || STEPS.some((s) => problem[s])) return;
    setBusy(true);
    try {
      // Palette ids 0..n-1 in the order chosen (D-07).
      const palette: PaletteColor[] = colors.map((c, i) => ({
        id: i, hex: c.hex, ...(c.yarnId ? { yarnId: c.yarnId } : {}), ...(c.yarnColorId ? { yarnColorId: c.yarnColorId } : {}),
        ...(c.name ? { name: c.name } : {}),
      }));
      const chart = await createChart({
        name: name.trim(), type, width: size.w, height: size.h, gauge: snap, palette,
        backgroundColorId: colors.indexOf(background), folderId,
      });
      onClose();
      openChart(chart.id);
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    if (problem[step]) return;
    if (last) { void create(); return; }
    const to = STEPS[index + 1]!;
    if (to === 'gauge' && !gaugeTouched) {
      // Every chosen yarn has the same gauge: pre-select it (the user can still change it).
      const g = suggestGauge(colors.flatMap((c) => (c.yarnId ? [c.yarnId] : [])), gauges, type);
      setGauge(g ? { ...emptyGaugeDraft(true), mode: 'saved', gaugeId: g.id } : emptyGaugeDraft(gauges.length > 0));
      setGaugeAuto(!!g);
    }
    setStep(to);
  };

  const physicalOfCells = snap && physicalOk && size.w > 0 && size.h > 0
    ? (() => { const cm = physicalSizeCm(size.w, size.h, snap); const s = sizeIn(cm.width, cm.height, unit, i18n.language); return `${s.w} × ${s.h} ${tc(`unit.${unit}`)}`; })()
    : null;

  return (
    <Sheet
      open title={t('wizard.title')} onClose={onClose}
      submitLabel={last ? t('wizard.create') : t('wizard.next')}
      submitDisabled={busy || problem[step] !== null}
      onSubmit={next}
      footer={
        <div className="kg-wizard-foot">
          <button type="button" className="kg-btn" disabled={index === 0} onClick={() => setStep(STEPS[index - 1]!)}>
            {t('wizard.back')}
          </button>
          <span className="kg-muted">{t('wizard.stepOf', { step: index + 1, total: STEPS.length })}</span>
        </div>
      }
    >
      <h3 className="kg-wizard-title">{t(`wizard.${step}.title`)}</h3>

      {step === 'name' && (
        <TextField label={t('wizard.name.label')} value={name} onChange={setName} autoFocus maxLength={80} />
      )}

      {step === 'type' && (
        <>
          <Segmented
            label={t('wizard.type.label')} hideLabel value={type}
            onChange={(v) => { setType(v); if (v === 'double-knitting' && colors.length > 2) setColors(colors.slice(0, 2)); }}
            options={[{ value: 'double-knitting', label: t('types.double-knitting') }, { value: 'simple', label: t('types.simple') }]}
          />
          <p className="kg-note">{t(`wizard.type.${type}`)}</p>
        </>
      )}

      {step === 'colors' && (
        <>
          <p className="kg-note">{type === 'double-knitting' ? t('wizard.colors.helpDk') : t('wizard.colors.helpSimple')}</p>
          {colors.length > 0 && (
            <ul className="kg-chips">
              {colors.map((c) => (
                <li key={c.hex} className="kg-chip">
                  <span className="kg-swatch kg-swatch--small" style={{ background: c.hex }} aria-hidden="true" />
                  <span>{c.name ?? c.hex}</span>
                  <button type="button" className="kg-chip__remove" aria-label={t('wizard.colors.remove', { color: c.name ?? c.hex })}
                    onClick={() => setColors(colors.filter((x) => x !== c))}>×</button>
                </li>
              ))}
            </ul>
          )}
          {choices.length > 0 && (
            <fieldset className="kg-fieldset">
              <legend className="kg-field__label">{t('wizard.colors.fromYarns')}</legend>
              <ul className="kg-chips">
                {choices.map((y) => {
                  const key = choiceKey(y.yarn.id, y.color.id);
                  const on = colors.some((c) => paletteChoiceKey(c) === key);
                  return (
                    <li key={key}>
                      <button type="button" className={`kg-chip kg-chip--toggle${on ? ' kg-chip--on' : ''}`} aria-pressed={on}
                        disabled={!on && full} onClick={() => toggleYarn(y)}>
                        <span className="kg-swatch kg-swatch--small" style={{ background: y.color.hex }} aria-hidden="true" />
                        <span>{y.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          )}
          <div className="kg-custom-color">
            <ColorField label={t('wizard.colors.custom')} value={customHex} onChange={(v) => { setCustomHex(v); setColorError(false); }} pickLabel={t('wizard.colors.pick')} />
            <button type="button" className="kg-btn" disabled={full || !isHexColor(customHex)} onClick={addCustom}>
              {t('wizard.colors.add')}
            </button>
          </div>
          {colorError && <p className="kg-field__error" role="alert">{t('wizard.colors.duplicate')}</p>}
          {colorsProblem && colors.length > 0 && <p className="kg-field__hint">{colorsProblem}</p>}
        </>
      )}

      {step === 'background' && (
        <>
          <p className="kg-note">{t('wizard.background.help')}</p>
          <div className="kg-choices" role="radiogroup" aria-label={t('wizard.background.title')}>
            {colors.map((c) => (
              <button key={c.hex} type="button" role="radio" aria-checked={c === background}
                className="kg-choice" onClick={() => setBgHex(c.hex)}>
                <span className="kg-swatch" style={{ background: c.hex }} aria-hidden="true" />
                <span>{c.name ?? c.hex}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'gauge' && (
        <>
          <GaugePicker draft={gauge} chartType={type}
            onChange={(d) => { setGauge(d); setGaugeTouched(true); setGaugeAuto(false); }} />
          {gaugeAuto && <p className="kg-note">{t('wizard.gauge.fromYarns')}</p>}
        </>
      )}

      {step === 'size' && (
        <>
          {physicalOk && (
            <Segmented label={t('wizard.size.by')} value={sizeMode} onChange={setSizeMode}
              options={[{ value: 'cells', label: t('wizard.size.cells') }, { value: 'physical', label: t('wizard.size.physical', { unit: tc(`unit.${unit}`) }) }]} />
          )}
          {mode === 'cells' ? (
            <div className="kg-field-row">
              <TextField label={type === 'double-knitting' ? t('wizard.size.widthPairs') : t('wizard.size.width')}
                value={cellsW} inputMode="decimal" maxLength={3} normalize={(v) => digits(v, 3)} onChange={setCellsW} />
              <TextField label={t('wizard.size.height')} value={cellsH} inputMode="decimal" maxLength={4}
                normalize={(v) => digits(v, 4)} onChange={setCellsH} />
            </div>
          ) : (
            <div className="kg-field-row">
              <TextField label={t('wizard.size.physWidth', { unit: tc(`unit.${unit}`) })} value={physW} inputMode="decimal" maxLength={6}
                normalize={(v) => sanitizeDecimal(v, 1, 4)} onChange={setPhysW} />
              <TextField label={t('wizard.size.physHeight', { unit: tc(`unit.${unit}`) })} value={physH} inputMode="decimal" maxLength={6}
                normalize={(v) => sanitizeDecimal(v, 1, 4)} onChange={setPhysH} />
            </div>
          )}
          <div className="kg-preview" aria-live="polite">
            <span>
              {size.w > 0 && size.h > 0 ? t('wizard.size.result', { w: size.w, h: size.h }) : t('wizard.size.enter')}
              {physicalOfCells ? ` · ${physicalOfCells}` : physicalOk ? '' : ` · ${t('wizard.size.noPhysical')}`}
            </span>
          </div>
          <p className="kg-field__hint">{t('wizard.size.limits', { w: MAX_CHART_WIDTH, h: MAX_CHART_HEIGHT })}</p>
        </>
      )}

      {problem[step] && step !== 'colors' && step !== 'size' && step !== 'name' && (
        <p className="kg-field__hint">{problem[step]}</p>
      )}
    </Sheet>
  );
}
