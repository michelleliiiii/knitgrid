import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { stateEdit } from '../../core/chart/edits';
import type { OpResult } from '../../core/chart/result';
import { deleteObject, duplicateObject, moveObjectToIndex, renameObject, setObjectVisible } from '../../core/compose/arrange';
import { TRANSPARENT } from '../../core/model/constants';
import type { Chart, PaletteColor, PlacedChart } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { newId } from '../../state/ids';
import { useTools } from '../../state/toolStore';
import { Sheet } from '../components/Sheet';
import { TextField } from '../components/fields';
import { useToast } from '../components/Toast';
import { CopyIcon, EyeIcon, EyeOffIcon, GripIcon, TrashIcon } from './toolIcons';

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
  const scale = 36 / Math.max(object.width, object.height);
  return <canvas ref={ref} className="kg-object-thumb" aria-hidden="true"
    style={{ width: object.width * scale, height: object.height * scale }} />;
}

interface Drag { id: string; from: number; dy: number; rowH: number }

/**
 * Layers (CMP-07, owner's layout 2026-12-06): inserted charts topmost first.
 * Drag the ≡ handle to change the order; each row has show/hide, duplicate and
 * delete; the chosen one can be renamed. Each change is one undo step.
 */
export function LayerSheet({ chart, onClose }: { chart: Chart; onClose: () => void }) {
  const { t } = useTranslation('design');
  const toast = useToast((s) => s.show);
  const activeId = useTools((s) => s.activeObjectId);
  const setActive = useTools((s) => s.setActiveObject);
  const active = chart.objects.find((o) => o.id === activeId) ?? null;
  const [name, setName] = useState<{ id: string; text: string } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const startY = useRef(0);

  const apply = (change: (c: Chart) => OpResult): boolean => {
    const c = useEditor.getState().chart;
    if (!c) return false;
    const r = change(c);
    if (!r.ok) { toast(t(`palette.errors.${r.error}`), 'error'); return false; }
    useEditor.getState().perform(stateEdit(c, r.content));
    return true;
  };

  const list = [...chart.objects].reverse();
  const n = list.length;
  const nameText = name && name.id === active?.id ? name.text : active?.name ?? '';
  const target = drag ? Math.max(0, Math.min(n - 1, drag.from + Math.round(drag.dy / drag.rowH))) : -1;

  // Reorder by dragging the handle (owner): the row follows the finger; the others make room.
  const onGrab = (e: ReactPointerEvent<HTMLElement>, id: string, from: number) => {
    const row = e.currentTarget.closest('li');
    e.currentTarget.setPointerCapture(e.pointerId);
    startY.current = e.clientY;
    setDrag({ id, from, dy: 0, rowH: row?.getBoundingClientRect().height || 56 });
  };
  const onMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (drag) setDrag({ ...drag, dy: e.clientY - startY.current });
  };
  const onDrop = () => {
    if (!drag) return;
    const to = target;
    setDrag(null);
    // The list shows topmost first; objects are stored bottom → top.
    if (to !== drag.from) apply((c) => moveObjectToIndex(c, drag.id, n - 1 - to));
  };
  const shift = (i: number): number => {
    if (!drag || i === drag.from) return 0;
    if (drag.from < target && i > drag.from && i <= target) return -drag.rowH;
    if (drag.from > target && i < drag.from && i >= target) return drag.rowH;
    return 0;
  };

  return (
    <Sheet open title={t('objects.layersTitle')} onClose={onClose}>
      {n === 0 ? <p className="kg-empty">{t('objects.noneYet')}</p> : (
        <>
          <p className="kg-muted">{t('objects.layersHint')}</p>
          <ul className="kg-list kg-layer-list">
            {list.map((o, i) => {
              const dragging = drag?.id === o.id;
              return (
                <li key={o.id} className={`kg-layer${o.id === activeId ? ' kg-layer--active' : ''}${dragging ? ' kg-layer--dragging' : ''}`}
                  style={{ transform: `translateY(${dragging ? drag.dy : shift(i)}px)` }}>
                  <span className="kg-layer__grip" role="button" tabIndex={0} aria-label={t('objects.reorder', { name: o.name })}
                    onPointerDown={(e) => onGrab(e, o.id, i)} onPointerMove={onMove} onPointerUp={onDrop} onPointerCancel={() => setDrag(null)}
                    onKeyDown={(e) => {
                      // Keyboard: arrow up/down moves one place.
                      const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : null;
                      if (to === null || to < 0 || to >= n) return;
                      e.preventDefault();
                      apply((c) => moveObjectToIndex(c, o.id, n - 1 - to));
                    }}>
                    <GripIcon />
                  </span>
                  <button type="button" className="kg-layer__pick" aria-pressed={o.id === activeId} onClick={() => setActive(o.id)}>
                    <ObjectThumb object={o} palette={chart.palette} />
                    <span className={`kg-row__title kg-layer__name${o.visible ? '' : ' kg-layer__name--hidden'}`}>{o.name}</span>
                  </button>
                  <button type="button" className="kg-icon-btn" aria-pressed={!o.visible}
                    aria-label={o.visible ? t('objects.hide') : t('objects.show')} title={o.visible ? t('objects.hide') : t('objects.show')}
                    onClick={() => apply((c) => setObjectVisible(c, o.id, !o.visible))}>
                    {o.visible ? <EyeIcon /> : <EyeOffIcon />}
                  </button>
                  <button type="button" className="kg-icon-btn" aria-label={t('objects.duplicate')} title={t('objects.duplicate')}
                    onClick={() => { const id = newId(); if (apply((c) => duplicateObject(c, o.id, id))) setActive(id); }}>
                    <CopyIcon />
                  </button>
                  <button type="button" className="kg-icon-btn kg-icon-btn--danger" aria-label={t('objects.delete')} title={t('objects.delete')}
                    onClick={() => { if (apply((c) => deleteObject(c, o.id)) && o.id === activeId) setActive(null); }}>
                    <TrashIcon />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {active && (
        <div className="kg-inline-form kg-layer-actions">
          <TextField label={t('objects.renameLabel', { name: active.name })} value={nameText} maxLength={100}
            onChange={(text) => setName({ id: active.id, text })} />
          <button type="button" className="kg-btn kg-btn--small" disabled={nameText.trim() === '' || nameText === active.name}
            onClick={() => { if (apply((c) => renameObject(c, active.id, nameText))) setName(null); }}>{t('objects.rename')}</button>
        </div>
      )}
    </Sheet>
  );
}
