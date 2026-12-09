import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { placeNewImage } from '../../core/chart/referenceImage';
import { cellAspect } from '../../core/gauge/aspect';
import { suggestGauge } from '../../core/gauge/choice';
import {
  clampRegion, hexToRgb, mergeColors, nearestIndex, reduceColors, rgbToHex, sampleBlocks, suggestSize,
  type Reduced, type Region, type SampleMode,
} from '../../core/importexport/pixelArt';
import { DK_PALETTE_SIZE, MAX_CHART_HEIGHT, MAX_CHART_WIDTH, MAX_PALETTE_SIZE, MIN_PALETTE_SIZE } from '../../core/model/constants';
import { createChart } from '../../core/model/factories';
import type { ChartType, PaletteColor, UUID } from '../../core/model/types';
import { addImageAsset } from '../../state/assets';
import { newId, nowIso } from '../../state/ids';
import { useLibrary } from '../../state/libraryStore';
import { CellsThumb } from '../components/CellsThumb';
import { Segmented, TextField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { openChart } from './designRoute';
import { draftToSnapshot, emptyGaugeDraft, GaugePicker, type GaugeDraft } from './GaugePicker';
import { decodeForImport, readImageFile, type DecodedImage } from './imageFile';
import { RegionPicker } from './RegionPicker';
import { choiceKey, findChoice, paletteLink, useYarnColorChoices } from '../library/yarnChoice';

const STEPS = ['image', 'region', 'size', 'colors', 'gauge', 'finish'] as const;
type Step = (typeof STEPS)[number];
const digits = (max: number) => (v: string) => v.replace(/\D/g, '').slice(0, max);
const WHITE = 0xffffff;

/** Colors after reduction, each optionally linked to a yarn (IMP-05). */
/** yarnIds[i]: the chosen yarn color as "yarnId/colorId" (see ui/library/yarnChoice). */
interface Colors extends Reduced { yarnIds: (string | undefined)[] }

function hasTransparency(img: DecodedImage, r: Region): boolean {
  for (let y = r.y; y < r.y + r.height; y++) {
    for (let x = r.x; x < r.x + r.width; x++) if (img.data[(y * img.width + x) * 4 + 3]! < 128) return true;
  }
  return false;
}

/** The chosen part of the picture, scaled up without smoothing. */
function RegionThumb({ image, region, size }: { image: DecodedImage; region: Region; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    cv.width = region.width;
    cv.height = region.height;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const full = new ImageData(new Uint8ClampedArray(image.data), image.width, image.height);
    ctx.putImageData(full, -region.x, -region.y, region.x, region.y, region.width, region.height);
  }, [image, region]);
  const k = size / Math.max(region.width, region.height);
  return <canvas ref={ref} className="kg-cells-thumb" aria-hidden="true" style={{ width: region.width * k, height: region.height * k }} />;
}

/**
 * Pixel-art import (plan §6.5, IMP-01 to IMP-07): picture → part of it →
 * size and colors → merge / yarns / background → gauge → name. Finishing makes
 * a normal chart (full cells only, IMP-07) and opens it in the editor; the
 * picture can be kept as the reference image (IMP-06).
 */
export function PixelImportWizard({ onClose, folderId = null }: { onClose: () => void; /** The folder the list was showing (owner 2026-12-09). */ folderId?: UUID | null }) {
  const { t } = useTranslation('design');
  const { t: tc } = useTranslation('common');
  const { gauges, addChart } = useLibrary();
  const choices = useYarnColorChoices();
  const toast = useToast((s) => s.show);
  const [step, setStep] = useState<Step>('image');
  const [file, setFile] = useState<File | null>(null);
  const [image, setImage] = useState<DecodedImage | null>(null);
  const [imageError, setImageError] = useState(false);
  const [region, setRegion] = useState<Region>({ x: 0, y: 0, width: 1, height: 1 });
  const [type, setType] = useState<ChartType>('simple');
  const [cols, setCols] = useState('');
  const [rows, setRows] = useState('');
  const [mode, setMode] = useState<SampleMode>('center');
  const [maxColors, setMaxColors] = useState('');
  const [colors, setColors] = useState<Colors | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [background, setBackground] = useState(0);
  const [gauge, setGauge] = useState<GaugeDraft>(emptyGaugeDraft(gauges.length > 0));
  const [gaugeAuto, setGaugeAuto] = useState(false);
  const [gaugeTouched, setGaugeTouched] = useState(false);
  const [name, setName] = useState('');
  const [keepImage, setKeepImage] = useState(true);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const w = Number(cols), h = Number(rows);
  const n = type === 'double-knitting' ? DK_PALETTE_SIZE : Math.max(MIN_PALETTE_SIZE, Math.min(MAX_PALETTE_SIZE, Number(maxColors) || 0));
  const maxColorsBad = type === 'simple' && (maxColors === '' || Number(maxColors) < MIN_PALETTE_SIZE || Number(maxColors) > MAX_PALETTE_SIZE);
  const suggestion = useMemo(() => (image ? suggestSize(image, region) : null), [image, region]);
  const snap = draftToSnapshot(gauge, gauges);
  const canKeepImage = file !== null && /^image\/(png|jpeg)$/.test(file.type);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setImageError(false);
    const img = await decodeForImport(f);
    if (img === 'notImage') { setImageError(true); return; }
    setFile(f);
    setImage(img);
    const whole = { x: 0, y: 0, width: img.width, height: img.height };
    setRegion(whole);
    // Owner 2026-12-06: size and number of colors are typed by the user; the detected size is only offered.
    setCols('');
    setRows('');
    setName(f.name.replace(/\.[^.]+$/, '').slice(0, 80));
  };

  /** Samples and reduces (IMP-03, IMP-04); called when entering the colors step. */
  const compute = () => {
    if (!image) return;
    const cells = sampleBlocks(image, region, w, h, mode, WHITE);
    const r = reduceColors(cells, n);
    setColors({ ...r, yarnIds: r.palette.map(() => undefined) });
    setPicked(null);
    // IMP-07: with see-through pixels the background starts as the color they became.
    setBackground(hasTransparency(image, clampRegion(image, region)) ? nearestIndex(r.palette, WHITE) : 0);
  };

  const tapColor = (i: number) => {
    if (!colors) return;
    if (picked === null || picked === i) { setPicked(picked === i ? null : i); return; }
    // IMP-05: the first color tapped joins the second.
    const m = mergeColors(colors, picked, i);
    const yarnIds = colors.yarnIds.filter((_, k) => k !== picked);
    setColors({ ...m, yarnIds });
    const shift = (k: number) => (k === picked ? (i > picked ? i - 1 : i) : k > picked ? k - 1 : k);
    setBackground(shift(background));
    setPicked(null);
  };

  const mapYarn = (i: number, yarnId: string) => {
    if (!colors) return;
    const y = findChoice(choices, yarnId);
    const palette = [...colors.palette];
    const yarnIds = [...colors.yarnIds];
    if (y) { palette[i] = hexToRgb(y.color.hex); yarnIds[i] = yarnId; } else yarnIds[i] = undefined;
    const same = y ? palette.findIndex((c, k) => k !== i && c === palette[i]) : -1;
    if (same >= 0) {
      const m = mergeColors({ palette, indexes: colors.indexes }, i, same);
      setColors({ ...m, yarnIds: yarnIds.filter((_, k) => k !== i) });
      setBackground((b) => (b === i ? (same > i ? same - 1 : same) : b > i ? b - 1 : b));
    } else setColors({ ...colors, palette, yarnIds });
  };

  const colorsProblem = !colors ? null
    : type === 'double-knitting' && colors.palette.length !== DK_PALETTE_SIZE ? t('import.colors.needTwo')
      : colors.palette.length < MIN_PALETTE_SIZE ? t('import.colors.needMore') : null;
  const problem: Record<Step, string | null> = {
    image: image ? null : t('import.image.choose'),
    region: null,
    size: w < 1 || h < 1 ? t('wizard.size.enter')
      : w > MAX_CHART_WIDTH || h > MAX_CHART_HEIGHT ? t('wizard.size.tooLarge', { w: MAX_CHART_WIDTH, h: MAX_CHART_HEIGHT })
        : maxColorsBad ? t('import.size.maxColorsError', { min: MIN_PALETTE_SIZE, max: MAX_PALETTE_SIZE }) : null,
    colors: colorsProblem,
    gauge: snap ? null : t('wizard.gauge.incomplete'),
    finish: name.trim() ? null : t('wizard.name.required'),
  };
  const index = STEPS.indexOf(step);
  const last = index === STEPS.length - 1;

  const create = async () => {
    if (!image || !colors || !snap || STEPS.some((s) => problem[s])) return;
    setBusy(true);
    try {
      const palette: PaletteColor[] = colors.palette.map((rgb, i) => {
        const y = colors.yarnIds[i] ? findChoice(choices, colors.yarnIds[i]!) : undefined;
        return { id: i, hex: rgbToHex(rgb), ...(y ? paletteLink(y) : {}) };
      });
      const base = createChart({ id: newId(), now: nowIso() }, {
        name: name.trim(), type, width: w, height: h, gauge: snap, palette, backgroundColorId: background, folderId,
      });
      let chart = { ...base, cells: Uint8Array.from(colors.indexes) };
      if (keepImage && canKeepImage && file) {
        const stored = await readImageFile(file);
        if (typeof stored !== 'string') {
          const assetId = await addImageAsset(stored.bytes, stored.mimeType);
          // IMP-06: placed so the chosen part of the picture lies over the chart:
          // same width; the picture keeps its shape, so when the gauge makes
          // cells non-square its height differs and it is centred vertically.
          const k = stored.width / image.width;
          const r = clampRegion(image, region);
          const scale = w / (r.width * k);
          const rowsPerPx = k * scale * cellAspect(snap);
          const img = placeNewImage(assetId, stored.width, stored.height, w, h, cellAspect(snap));
          chart = { ...chart, referenceImage: { ...img, scale, x: -r.x * k * scale, y: (h - r.height * rowsPerPx) / 2 - r.y * rowsPerPx } };
        }
      }
      await addChart(chart);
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
    if (to === 'colors') compute();
    if (to === 'gauge' && !gaugeTouched && colors) {
      // Every chosen yarn has the same gauge: pre-select it (owner 2026-12-06).
      const yarns = colors.yarnIds.flatMap((k) => { const y = k ? findChoice(choices, k) : undefined; return y ? [y.yarn.id] : []; });
      const g = suggestGauge(yarns, gauges, type);
      setGauge(g ? { ...emptyGaugeDraft(true), mode: 'saved', gaugeId: g.id } : emptyGaugeDraft(gauges.length > 0));
      setGaugeAuto(!!g);
    }
    setStep(to);
  };

  const ratio = w > 0 && h > 0 ? `${w} × ${h}` : '';

  return (
    <Sheet open title={t('import.title')} onClose={onClose}
      submitLabel={last ? t('import.create') : t('wizard.next')} submitDisabled={busy || problem[step] !== null} onSubmit={next}
      footer={
        <div className="kg-wizard-foot">
          <button type="button" className="kg-btn" disabled={index === 0} onClick={() => setStep(STEPS[index - 1]!)}>{t('wizard.back')}</button>
          <span className="kg-muted">{t('wizard.stepOf', { step: index + 1, total: STEPS.length })}</span>
        </div>
      }>
      <h3 className="kg-wizard-title">{t(`import.${step}.title`)}</h3>

      {step === 'image' && (
        <>
          <p className="kg-note">{t('import.image.help')}</p>
          <div className="kg-import-pick">
            <button type="button" className="kg-btn kg-btn--primary" onClick={() => fileInput.current?.click()}>{t('import.image.pick')}</button>
          <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden
            onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
          {imageError && <p className="kg-field__error" role="alert">{t('import.image.error')}</p>}
          {image && <p className="kg-note">{t('import.image.picked', { name: file?.name ?? '', w: image.width, h: image.height })}</p>}
          </div>
        </>
      )}

      {step === 'region' && image && (
        <>
          <p className="kg-note">{t('import.region.help')}</p>
          <RegionPicker image={image} region={region} onChange={setRegion} label={t('import.region.label')} />
          <div className="kg-import-region-row">
            <button type="button" className="kg-btn" onClick={() => setRegion({ x: 0, y: 0, width: image.width, height: image.height })}>
              {t('import.region.whole')}
            </button>
            <span className="kg-muted">{t('import.region.size', { w: region.width, h: region.height })}</span>
          </div>
        </>
      )}

      {step === 'size' && image && (
        <>
          <Segmented label={t('wizard.type.label')} value={type} onChange={setType}
            options={[{ value: 'simple', label: t('types.simple') }, { value: 'double-knitting', label: t('types.double-knitting') }]} />
          <div className="kg-field-row">
            <TextField label={t('wizard.size.width')} value={cols} inputMode="decimal" maxLength={3} normalize={digits(3)} onChange={setCols} />
            <TextField label={t('wizard.size.height')} value={rows} inputMode="decimal" maxLength={4} normalize={digits(4)} onChange={setRows} />
          </div>
          {suggestion && (
            <button type="button" className="kg-btn" onClick={() => { setCols(String(suggestion.cols)); setRows(String(suggestion.rows)); }}>
              {t('import.size.useSuggestion', { w: suggestion.cols, h: suggestion.rows })}
            </button>
          )}
          <Segmented label={t('import.size.sampling')} value={mode} onChange={setMode}
            options={[{ value: 'center', label: t('import.size.center') }, { value: 'common', label: t('import.size.common') }]} />
          {type === 'simple'
            ? <TextField label={t('import.size.maxColors')} hint={t('import.size.maxColorsHint', { max: MAX_PALETTE_SIZE })} value={maxColors}
                inputMode="decimal" maxLength={2} normalize={digits(2)} onChange={setMaxColors}
                error={maxColors !== '' && maxColorsBad ? t('import.size.maxColorsError', { min: MIN_PALETTE_SIZE, max: MAX_PALETTE_SIZE }) : null} />
            : <p className="kg-note">{t('import.size.dkTwo')}</p>}
        </>
      )}

      {step === 'colors' && image && colors && (
        <>
          <div className="kg-import-compare">
            <figure><RegionThumb image={image} region={clampRegion(image, region)} size={150} /><figcaption>{t('import.colors.source')}</figcaption></figure>
            <figure>
              <CellsThumb width={w} height={h} cells={colors.indexes} size={150}
                palette={colors.palette.map((c, i) => ({ id: i, hex: rgbToHex(c) }))} />
              <figcaption>{t('import.colors.result', { size: ratio })}</figcaption>
            </figure>
          </div>
          <p className="kg-note">{t('import.colors.help')}</p>
          <ul className="kg-import-colors">
            {colors.palette.map((c, i) => (
              <li key={`${i}-${c}`} className="kg-import-color">
                <button type="button" className="kg-swatch-btn" aria-pressed={picked === i} onClick={() => tapColor(i)}
                  aria-label={picked !== null && picked !== i ? t('import.colors.mergeInto', { color: rgbToHex(c) }) : t('import.colors.pick', { color: rgbToHex(c) })}>
                  <span className="kg-swatch" style={{ background: rgbToHex(c) }} aria-hidden="true" />
                </button>
                <span className="kg-import-color__hex">{rgbToHex(c)}</span>
                {choices.length > 0 && (
                  <select className="kg-input kg-import-color__yarn" value={colors.yarnIds[i] ?? ''} aria-label={t('import.colors.yarn')}
                    onChange={(e) => mapYarn(i, e.target.value)}>
                    <option value="">{t('import.colors.noYarn')}</option>
                    {choices.map((c) => <option key={choiceKey(c.yarn.id, c.color.id)} value={choiceKey(c.yarn.id, c.color.id)}>{c.label}</option>)}
                  </select>
                )}
                <label className="kg-import-color__bg">
                  <input type="radio" name="kg-import-bg" checked={background === i} onChange={() => setBackground(i)} />
                  {t('import.colors.background')}
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className="kg-btn" onClick={compute}>{t('import.colors.reset')}</button>
          {colorsProblem && <p className="kg-field__error" role="alert">{colorsProblem}</p>}
        </>
      )}

      {step === 'gauge' && (
        <>
          <GaugePicker draft={gauge} chartType={type}
            onChange={(d) => { setGauge(d); setGaugeTouched(true); setGaugeAuto(false); }} />
          {gaugeAuto && <p className="kg-note">{t('wizard.gauge.fromYarns')}</p>}
        </>
      )}

      {step === 'finish' && (
        <>
          <TextField label={t('wizard.name.label')} value={name} onChange={setName} maxLength={80} autoFocus />
          {canKeepImage
            ? <Toggle label={t('import.finish.keepImage')} hint={t('import.finish.keepImageHint')} checked={keepImage} onChange={setKeepImage} />
            : <p className="kg-note">{t('import.finish.noKeep')}</p>}
          <p className="kg-note">{t('import.finish.summary', { w, h, colors: colors?.palette.length ?? 0 })}</p>
        </>
      )}

      {problem[step] && step !== 'colors' && step !== 'image' && <p className="kg-field__hint">{problem[step]}</p>}
    </Sheet>
  );
}
