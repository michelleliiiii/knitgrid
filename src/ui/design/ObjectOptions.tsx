import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stateEdit } from '../../core/chart/edits';
import { nudgeObject } from '../../core/compose/arrange';
import type { OpError } from '../../core/chart/result';
import type { Chart } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { useTools } from '../../state/toolStore';
import { useToast } from '../components/Toast';
import { InsertChartSheet } from './InsertChartSheet';
import { LayerSheet } from './LayerSheet';

/** Moves the chosen inserted chart by whole cells (CMP-05); one undo step per move. */
export function nudgeActive(dx: number, dy: number): OpError | null {
  const c = useEditor.getState().chart;
  const id = useTools.getState().activeObjectId;
  if (!c || !id) return null;
  const r = nudgeObject(c, id, dx, dy);
  if (!r.ok) return r.error;
  const o = r.content.objects.find((p) => p.id === id);
  const before = c.objects.find((p) => p.id === id);
  if (o && before && (o.x !== before.x || o.y !== before.y)) useEditor.getState().perform(stateEdit(c, r.content));
  return null;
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

/**
 * Insert → Chart (CMP-01 to CMP-05, owner's layout): add a chart, pick the
 * inserted chart to work on from a list of names, and nudge it. Dragging on the
 * chart moves it.
 */
export function ObjectOptions({ chart }: { chart: Chart }) {
  const { t } = useTranslation('design');
  const toast = useToast((s) => s.show);
  const activeId = useTools((s) => s.activeObjectId);
  const setActive = useTools((s) => s.setActiveObject);
  const [picking, setPicking] = useState(false);
  const [layers, setLayers] = useState(false);
  const editObject = useTools((s) => s.editObject);
  const setEditObject = useTools((s) => s.setEditObject);
  const active = chart.objects.find((o) => o.id === activeId) ?? null;
  // Newest (topmost) first, like a layer list.
  const list = [...chart.objects].reverse();
  const nudge = (dx: number, dy: number) => () => {
    const err = nudgeActive(dx, dy);
    if (err) toast(t(`palette.errors.${err}`), 'error');
  };
  const locked = !active || active.locked;

  return (
    <>
      <div className="kg-tool-options">
        <button type="button" className="kg-btn kg-btn--small" onClick={() => setPicking(true)}>{t('objects.add')}</button>
        {list.length > 0 ? (
          <select className="kg-input kg-select kg-object-select" aria-label={t('objects.pick')} value={active?.id ?? ''}
            onChange={(e) => setActive(e.target.value || null)}>
            <option value="">{t('objects.choose')}</option>
            {list.map((o) => <option key={o.id} value={o.id}>{o.locked ? `🔒 ${o.name}` : o.name}</option>)}
          </select>
        ) : (
          <span className="kg-tool-options__hint">{t('objects.none')}</span>
        )}
        {list.length > 0 && (
          <button type="button" className="kg-btn kg-btn--small" onClick={() => setLayers(true)}>{t('objects.layers')}</button>
        )}
      </div>
      {active && (
        <div className="kg-tool-options">
          <RepeatButton label={t('objects.left')} disabled={locked} onStep={nudge(-1, 0)}>←</RepeatButton>
          <RepeatButton label={t('objects.up')} disabled={locked} onStep={nudge(0, -1)}>↑</RepeatButton>
          <RepeatButton label={t('objects.down')} disabled={locked} onStep={nudge(0, 1)}>↓</RepeatButton>
          <RepeatButton label={t('objects.right')} disabled={locked} onStep={nudge(1, 0)}>→</RepeatButton>
          <button type="button" className="kg-btn kg-btn--small kg-btn--toggle" aria-pressed={editObject} disabled={active.locked}
            onClick={() => setEditObject(!editObject)}>{t('objects.draw')}</button>
          {active.locked && <span className="kg-tool-options__hint">{t('palette.errors.objectLocked')}</span>}
        </div>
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

