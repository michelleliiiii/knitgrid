import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stateEdit } from '../../core/chart/edits';
import type { OpError, OpResult } from '../../core/chart/result';
import type { Transform } from '../../core/chart/transform';
import { deleteObject, nudgeObject, transformObjectIn } from '../../core/compose/arrange';
import { mergeDown, mergeObject } from '../../core/compose/flatten';
import type { Chart } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { useTools } from '../../state/toolStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import { InsertChartSheet } from './InsertChartSheet';
import { LayerSheet } from './LayerSheet';
import { TRANSFORM_ICONS } from './toolIcons';

/** Applies a change to the open chart as one undo step (none when nothing changed); returns the refusal, if any. */
function applyNow(change: (c: Chart) => OpResult): OpError | null {
  const c = useEditor.getState().chart;
  if (!c) return null;
  const r = change(c);
  if (!r.ok) return r.error;
  if (r.content.objects !== c.objects || r.content.cells !== c.cells) useEditor.getState().perform(stateEdit(c, r.content));
  return null;
}

/** Moves the chosen inserted chart by whole cells (CMP-05); one undo step per move, none at the edge. */
export function nudgeActive(dx: number, dy: number): OpError | null {
  const id = useTools.getState().activeObjectId;
  if (!id) return null;
  return applyNow((c) => {
    const r = nudgeObject(c, id, dx, dy);
    if (!r.ok) return r;
    const a = c.objects.find((o) => o.id === id), b = r.content.objects.find((o) => o.id === id);
    return a && b && a.x === b.x && a.y === b.y ? { ok: true, content: c } : r;
  });
}

/** A button that repeats while held (CMP-05 "press-and-hold repeats"). */
function RepeatButton({ label, onStep, disabled, children }: { label: string; onStep: () => void; disabled: boolean; children: string }) {
  const timer = useRef<number | null>(null);
  const step = useRef(onStep);
  useEffect(() => { step.current = onStep; });
  const stop = () => { if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => stop, []);
  const start = () => {
    stop();
    step.current();
    const repeat = () => { step.current(); timer.current = window.setTimeout(repeat, 90); };
    timer.current = window.setTimeout(repeat, 400);
  };
  return (
    <button type="button" className="kg-btn kg-nudge" disabled={disabled} aria-label={label} title={label}
      onPointerDown={(e) => { if (e.button === 0) start(); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); step.current(); } }}>
      {children}
    </button>
  );
}

/** One rotation and two flips on the main bar (owner, 2026-12-06). */
const TURNS: Transform[] = ['rotateCW', 'flipH', 'flipV'];

/**
 * Insert → Chart (CMP-01 to CMP-08, CMP-12; owner's layout 2026-12-06): the
 * inserted-chart tools live on the main screen —
 *   row 1: Add chart…, the chosen chart (dropdown), Layers;
 *   row 2: move ← ↑ ↓ →, rotate, flip ↔, flip ↕;
 *   row 3: Modify (the palette appears; one finger paints the chosen chart), Merge into chart, Delete, Merge all.
 * On wide screens rows 2 and 3 share one line (owner, 2026-12-06).
 * Without Modify, dragging on the chart moves the chosen chart.
 */
export function ObjectOptions({ chart }: { chart: Chart }) {
  const { t } = useTranslation('design');
  const toast = useToast((s) => s.show);
  const activeId = useTools((s) => s.activeObjectId);
  const setActive = useTools((s) => s.setActiveObject);
  const modify = useTools((s) => s.editObject);
  const setModify = useTools((s) => s.setEditObject);
  const [picking, setPicking] = useState(false);
  const [layers, setLayers] = useState(false);
  const [merging, setMerging] = useState<'one' | 'all' | null>(null);
  const active = chart.objects.find((o) => o.id === activeId) ?? null;
  // Newest (topmost) first, like the layer list.
  const list = [...chart.objects].reverse();
  const report = (err: OpError | null) => { if (err) toast(t(`palette.errors.${err}`), 'error'); };
  const nudge = (dx: number, dy: number) => () => report(nudgeActive(dx, dy));
  const locked = !active || active.locked;

  const anyVisible = chart.objects.some((o) => o.visible);
  // CMP-12: the chosen chart only, or every shown one (hidden ones stay); one undo step.
  const merge = () => {
    const which = merging;
    setMerging(null);
    if (which === 'one' && !active) return;
    const err = applyNow((c) => (which === 'one' && active ? mergeObject(c, active.id) : mergeDown(c)));
    report(err);
    if (!err) {
      if (which === 'one' || active?.visible) setActive(null);
      toast(t('objects.merged'));
    }
  };

  return (
    <>
      <div className="kg-tool-options kg-object-row">
        <button type="button" className="kg-btn kg-btn--small" onClick={() => setPicking(true)}>{t('objects.add')}</button>
        {list.length > 0 ? (
          <select className="kg-input kg-select kg-object-select" aria-label={t('objects.pick')} value={active?.id ?? ''}
            onChange={(e) => setActive(e.target.value || null)}>
            <option value="">{t('objects.choose')}</option>
            {list.map((o) => <option key={o.id} value={o.id}>{o.visible ? o.name : t('objects.hiddenName', { name: o.name })}</option>)}
          </select>
        ) : (
          <span className="kg-tool-options__hint">{t('objects.none')}</span>
        )}
        {list.length > 0 && (
          <button type="button" className="kg-btn kg-btn--small" onClick={() => setLayers(true)}>{t('objects.layers')}</button>
        )}
      </div>
      {list.length > 0 && (
        <div className="kg-object-controls">
          {active && (
          <div className="kg-tool-options kg-object-row">
            <RepeatButton label={t('objects.left')} disabled={locked} onStep={nudge(-1, 0)}>←</RepeatButton>
            <RepeatButton label={t('objects.up')} disabled={locked} onStep={nudge(0, -1)}>↑</RepeatButton>
            <RepeatButton label={t('objects.down')} disabled={locked} onStep={nudge(0, 1)}>↓</RepeatButton>
            <RepeatButton label={t('objects.right')} disabled={locked} onStep={nudge(1, 0)}>→</RepeatButton>
            <span className="kg-object-row__gap" />
            {TURNS.map((tr) => {
              const Icon = TRANSFORM_ICONS[tr];
              return (
                <button key={tr} type="button" className="kg-icon-btn kg-icon-btn--framed" disabled={locked}
                  aria-label={t(`edit.${tr}`)} title={t(`edit.${tr}`)}
                  onClick={() => report(applyNow((c) => transformObjectIn(c, active.id, tr)))}>
                  <Icon />
                </button>
              );
            })}
          </div>
          )}
          <div className="kg-tool-options kg-object-row">
            {active && (
              <>
                <button type="button" className="kg-btn kg-btn--small kg-btn--toggle" aria-pressed={modify} disabled={locked}
                  onClick={() => setModify(!modify)}>{modify ? t('objects.modifyDone') : t('objects.modify')}</button>
                <button type="button" className="kg-btn kg-btn--small" onClick={() => setMerging('one')}>{t('objects.merge')}</button>
                {/* Delete the chosen inserted chart from the main bar (owner 2026-12-09); one undo step. */}
                <button type="button" className="kg-btn kg-btn--small kg-btn--danger-plain" onClick={() => {
                  const err = applyNow((c) => deleteObject(c, active.id));
                  report(err);
                  if (!err) { setModify(false); setActive(null); }
                }}>{t('objects.delete')}</button>
              </>
            )}
            <button type="button" className="kg-btn kg-btn--small" disabled={!anyVisible} onClick={() => setMerging('all')}>{t('objects.mergeAll')}</button>
          </div>
        </div>
      )}
      {merging === 'one' && active && (
        <ConfirmDialog open title={t('objects.mergeOneTitle', { name: active.name })}
          confirmLabel={t('objects.mergeConfirm')} onCancel={() => setMerging(null)} onConfirm={merge}>
          <p>{t('objects.mergeOneText')}</p>
        </ConfirmDialog>
      )}
      {merging === 'all' && (
        <ConfirmDialog open title={t('objects.mergeAllTitle')}
          confirmLabel={t('objects.mergeConfirm')} onCancel={() => setMerging(null)} onConfirm={merge}>
          <p>{t('objects.mergeAllText')}</p>
        </ConfirmDialog>
      )}
      {layers && <LayerSheet chart={chart} onClose={() => setLayers(false)} />}
      {picking && (
        <InsertChartSheet host={chart} onClose={() => setPicking(false)}
          onInserted={(c, id) => {
            useEditor.getState().perform(stateEdit(chart, c));
            setActive(id);
            setPicking(false);
          }} />
      )}
    </>
  );
}
