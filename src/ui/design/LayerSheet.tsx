import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stateEdit } from '../../core/chart/edits';
import type { OpResult } from '../../core/chart/result';
import type { Transform } from '../../core/chart/transform';
import {
  deleteObject, duplicateObject, renameObject, restackObject, setObjectLocked, setObjectVisible, tileObject, transformObjectIn,
  type StackMove,
} from '../../core/compose/arrange';
import { TRANSPARENT } from '../../core/model/constants';
import type { Chart, PaletteColor, PlacedChart } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { newId } from '../../state/ids';
import { useTools } from '../../state/toolStore';
import { mergeDown, mergeObject } from '../../core/compose/flatten';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Sheet } from '../components/Sheet';
import { TextField } from '../components/fields';
import { useToast } from '../components/Toast';
import { TRANSFORM_ICONS } from './toolIcons';

const TRANSFORMS: Transform[] = ['rotateCW', 'rotateCCW', 'rotate180', 'flipH', 'flipV'];
const ORDER: StackMove[] = ['front', 'forward', 'backward', 'back'];

/** A small picture of an inserted chart, one pixel per cell, scaled up (CMP-07). */
function ObjectThumb({ object, palette }: { object: PlacedChart; palette: PaletteColor[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    cv.width = object.width;
    cv.height = object.height;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(object.width, object.height);
    const colors = new Map(palette.map((p) => [p.id, parseInt(p.hex.slice(1), 16)]));
    object.cells.forEach((v, i) => {
      if (v === TRANSPARENT) return;
      const n = colors.get(v) ?? 0xff00ff;
      img.data.set([(n >> 16) & 255, (n >> 8) & 255, n & 255, 255], i * 4);
    });
    ctx.putImageData(img, 0, 0);
  }, [object, palette]);
  const scale = 40 / Math.max(object.width, object.height);
  return <canvas ref={ref} className="kg-object-thumb" aria-hidden="true"
    style={{ width: object.width * scale, height: object.height * scale }} />;
}

/** Whole numbers only, 0..max. */
const count = (text: string, min: number, max: number): number | null => {
  if (!/^\d+$/.test(text.trim())) return null;
  const n = Number(text);
  return n >= min && n <= max ? n : null;
};

/**
 * Layer list (CMP-07, opened from Insert → Chart, owner): every inserted chart,
 * topmost first, with show/hide and lock; for the chosen one: rename, order,
 * rotate/flip (CMP-06), repeat (CMP-09), duplicate, delete. Each change is one undo step.
 */
export function LayerSheet({ chart, onClose }: { chart: Chart; onClose: () => void }) {
  const { t } = useTranslation('design');
  const toast = useToast((s) => s.show);
  const activeId = useTools((s) => s.activeObjectId);
  const setActive = useTools((s) => s.setActiveObject);
  const active = chart.objects.find((o) => o.id === activeId) ?? null;
  const [name, setName] = useState<{ id: string; text: string } | null>(null);
  const [merging, setMerging] = useState<'all' | 'one' | null>(null);
  const [tile, setTile] = useState({ across: '3', down: '1', gapX: '0', gapY: '0' });

  const apply = (r: OpResult): boolean => {
    if (!r.ok) { toast(t(`palette.errors.${r.error}`), 'error'); return false; }
    const c = useEditor.getState().chart;
    if (c) useEditor.getState().perform(stateEdit(c, r.content));
    return true;
  };
  const current = () => useEditor.getState().chart ?? chart;

  const list = [...chart.objects].reverse();
  const nameText = name && name.id === active?.id ? name.text : active?.name ?? '';
  const tileNums = { across: count(tile.across, 1, 50), down: count(tile.down, 1, 50), gapX: count(tile.gapX, 0, 500), gapY: count(tile.gapY, 0, 2000) };
  const tileOk = Object.values(tileNums).every((v) => v !== null) && (tileNums.across! > 1 || tileNums.down! > 1);

  const anyVisible = chart.objects.some((o) => o.visible);
  const merge = () => {
    const c = current();
    const r = merging === 'one' && active ? mergeObject(c, active.id) : mergeDown(c);
    setMerging(null);
    if (apply(r)) {
      if (merging === 'one' || (active && active.visible)) setActive(null);
      toast(t('objects.merged'));
      onClose();
    }
  };

  return (
    <Sheet open title={t('objects.layersTitle')} onClose={onClose}>
      {list.length === 0 ? <p className="kg-empty">{t('objects.noneYet')}</p> : (
        <ul className="kg-list kg-layer-list">
          {list.map((o) => (
            <li key={o.id} className={`kg-layer${o.id === activeId ? ' kg-layer--active' : ''}`}>
              <button type="button" className="kg-layer__pick" aria-pressed={o.id === activeId} onClick={() => setActive(o.id)}>
                <ObjectThumb object={o} palette={chart.palette} />
                <span className="kg-row__main">
                  <span className="kg-row__title">{o.name}</span>
                  <span className="kg-row__sub">{t('editor.cells', { width: o.width, height: o.height })}</span>
                </span>
              </button>
              <button type="button" className="kg-btn kg-btn--small kg-btn--toggle" aria-pressed={!o.visible}
                onClick={() => apply(setObjectVisible(current(), o.id, !o.visible))}>
                {o.visible ? t('objects.hide') : t('objects.show')}
              </button>
              <button type="button" className="kg-btn kg-btn--small kg-btn--toggle" aria-pressed={o.locked}
                onClick={() => apply(setObjectLocked(current(), o.id, !o.locked))}>
                {o.locked ? t('objects.unlock') : t('objects.lock')}
              </button>
            </li>
          ))}
        </ul>
      )}

      {list.length > 0 && (
        <div className="kg-layer-actions">
          <p className="kg-tool-options__label">{t('objects.mergeTitle')}</p>
          <div className="kg-actions kg-actions--wrap">
            <button type="button" className="kg-btn kg-btn--small" disabled={!anyVisible} onClick={() => setMerging('all')}>{t('objects.mergeAll')}</button>
            {active && <button type="button" className="kg-btn kg-btn--small" onClick={() => setMerging('one')}>{t('objects.mergeOne')}</button>}
          </div>
        </div>
      )}
      {merging && (
        <ConfirmDialog open title={merging === 'all' ? t('objects.mergeAllTitle') : t('objects.mergeOneTitle', { name: active?.name ?? '' })}
          confirmLabel={t('objects.mergeConfirm')} onCancel={() => setMerging(null)} onConfirm={merge}>
          <p>{merging === 'all' ? t('objects.mergeAllText') : t('objects.mergeOneText')}</p>
        </ConfirmDialog>
      )}

      {active && (
        <div className="kg-stack kg-layer-actions">
          <h3 className="kg-subsection__title">{t('objects.actionsFor', { name: active.name })}</h3>
          <div className="kg-inline-form">
            <TextField label={t('objects.name')} value={nameText} maxLength={100}
              onChange={(text) => setName({ id: active.id, text })} />
            <button type="button" className="kg-btn kg-btn--small" disabled={nameText.trim() === '' || nameText === active.name}
              onClick={() => { if (apply(renameObject(current(), active.id, nameText))) setName(null); }}>{t('objects.rename')}</button>
          </div>

          <div>
            <p className="kg-tool-options__label">{t('objects.order')}</p>
            <div className="kg-actions kg-actions--wrap">
              {ORDER.map((m) => (
                <button key={m} type="button" className="kg-btn kg-btn--small" onClick={() => apply(restackObject(current(), active.id, m))}>
                  {t(`objects.stack.${m}`)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="kg-tool-options__label">{t('objects.turn')}</p>
            <div className="kg-actions kg-actions--wrap">
              {TRANSFORMS.map((tr) => {
                const Icon = TRANSFORM_ICONS[tr];
                return (
                  <button key={tr} type="button" className="kg-icon-btn kg-icon-btn--framed" disabled={active.locked}
                    aria-label={t(`edit.${tr}`)} title={t(`edit.${tr}`)} onClick={() => apply(transformObjectIn(current(), active.id, tr))}>
                    <Icon />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="kg-tool-options__label">{t('objects.repeat')}</p>
            <div className="kg-tile-grid">
              <TextField label={t('objects.across')} value={tile.across} inputMode="decimal" maxLength={2} onChange={(v) => setTile({ ...tile, across: v })} />
              <TextField label={t('objects.down')} value={tile.down} inputMode="decimal" maxLength={2} onChange={(v) => setTile({ ...tile, down: v })} />
              <TextField label={t('objects.gapX')} value={tile.gapX} inputMode="decimal" maxLength={3} onChange={(v) => setTile({ ...tile, gapX: v })} />
              <TextField label={t('objects.gapY')} value={tile.gapY} inputMode="decimal" maxLength={4} onChange={(v) => setTile({ ...tile, gapY: v })} />
            </div>
            <button type="button" className="kg-btn kg-btn--small" disabled={!tileOk}
              onClick={() => apply(tileObject(current(), active.id, {
                across: tileNums.across!, down: tileNums.down!, gapX: tileNums.gapX!, gapY: tileNums.gapY!,
              }, newId))}>{t('objects.makeCopies')}</button>
          </div>

          <div className="kg-actions kg-actions--wrap">
            <button type="button" className="kg-btn kg-btn--small" onClick={() => {
              const id = newId();
              if (apply(duplicateObject(current(), active.id, id))) setActive(id);
            }}>{t('objects.duplicate')}</button>
            <button type="button" className="kg-btn kg-btn--small kg-btn--danger-plain" onClick={() => {
              if (apply(deleteObject(current(), active.id))) setActive(null);
            }}>{t('objects.delete')}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
