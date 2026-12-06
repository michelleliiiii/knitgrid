import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { contentOf, stateEdit } from '../../core/chart/edits';
import { placeNewImage, scaleImageBy, setImageOpacity, transformImage } from '../../core/chart/referenceImage';
import { cellAspect } from '../../core/gauge/aspect';
import type { Chart, ReferenceImage } from '../../core/model/types';
import { addImageAsset } from '../../state/assets';
import { useEditor } from '../../state/editorStore';
import { useToast } from '../components/Toast';
import { TRANSFORM_ICONS } from './toolIcons';
import { readImageFile } from './imageFile';

/**
 * Insert → Image (REF-01 to REF-04): add or replace the picture, then adjust it.
 * Every change is one undo step and never touches the cells. A removed picture
 * is deleted from storage when the editor closes, if no chart uses it (REF-04).
 */
export function ImageOptions({ chart }: { chart: Chart }) {
  const { t } = useTranslation('design');
  const toast = useToast((s) => s.show);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const img = chart.referenceImage;
  const aspect = cellAspect(chart.gauge);

  const set = (next: ReferenceImage | null) => {
    const c = useEditor.getState().chart;
    if (c) useEditor.getState().perform(stateEdit(c, { ...contentOf(c), referenceImage: next }));
  };

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const r = await readImageFile(f);
      if (typeof r === 'string') { toast(t(`image.errors.${r}`), 'error'); return; }
      const assetId = await addImageAsset(r.bytes, r.mimeType);
      const c = useEditor.getState().chart;
      if (!c) return;
      const placed = placeNewImage(assetId, r.width, r.height, c.width, c.height, cellAspect(c.gauge));
      // Replacing keeps the opacity the user chose.
      set(c.referenceImage ? { ...placed, opacity: c.referenceImage.opacity } : placed);
    } catch {
      toast(t('image.errors.failed'), 'error');
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  };

  const chooser = (
    <>
      <input ref={file} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      <button type="button" className="kg-btn kg-btn--small" disabled={busy} onClick={() => file.current?.click()}>
        {busy ? t('image.adding') : img ? t('image.replace') : t('image.choose')}
      </button>
    </>
  );

  if (!img) {
    return (
      <div className="kg-tool-options">
          {chooser}
          <span className="kg-tool-options__hint">{t('image.hint')}</span>
      </div>
    );
  }

  const RotateIcon = TRANSFORM_ICONS.rotateCW;
  const FlipIcon = TRANSFORM_ICONS.flipH;
  const percent = Math.round(img.opacity * 100);
  const on = img.visible;
  return (
    <div className="kg-image-options">
      <div className="kg-tool-options">
        <button type="button" className="kg-btn kg-btn--small kg-btn--toggle" aria-pressed={!on} onClick={() => set({ ...img, visible: !on })}>
          {on ? t('image.hide') : t('image.show')}
        </button>
        <button type="button" className="kg-btn kg-btn--small" disabled={!on} onClick={() => set(scaleImageBy(img, 1 / 1.25, aspect))}
          aria-label={t('image.smaller')} title={t('image.smaller')}>−</button>
        <button type="button" className="kg-btn kg-btn--small" disabled={!on} onClick={() => set(scaleImageBy(img, 1.25, aspect))}
          aria-label={t('image.larger')} title={t('image.larger')}>+</button>
        <button type="button" className="kg-icon-btn kg-icon-btn--framed" disabled={!on} onClick={() => set(transformImage(img, 'rotateCW', aspect))}
          aria-label={t('image.rotate')} title={t('image.rotate')}><RotateIcon /></button>
        <button type="button" className="kg-icon-btn kg-icon-btn--framed" disabled={!on} onClick={() => set(transformImage(img, 'flipH', aspect))}
          aria-label={t('image.flip')} title={t('image.flip')}><FlipIcon /></button>
      </div>
      <div className="kg-tool-options">
        <span className="kg-tool-options__label">{t('image.opacity')}</span>
        <button type="button" className="kg-btn kg-btn--small" disabled={!on || percent <= 10}
          onClick={() => set(setImageOpacity(img, Math.max(0.1, Math.round((img.opacity - 0.1) * 10) / 10)))}
          aria-label={t('image.lighter')} title={t('image.lighter')}>−</button>
        <span className="kg-tool-options__value">{t('image.percent', { n: percent })}</span>
        <button type="button" className="kg-btn kg-btn--small" disabled={!on || percent >= 100}
          onClick={() => set(setImageOpacity(img, Math.min(1, Math.round((img.opacity + 0.1) * 10) / 10)))}
          aria-label={t('image.darker')} title={t('image.darker')}>+</button>
        {chooser}
        <button type="button" className="kg-btn kg-btn--small kg-btn--danger-plain" onClick={() => set(null)}>{t('image.delete')}</button>
      </div>
    </div>
  );
}
