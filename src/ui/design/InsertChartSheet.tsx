import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { contentOf, type ChartContent } from '../../core/chart/edits';
import {
  addSourceColors, gaugeDifference, insertBlocker, insertChart, matchColors, needsGaugeWarning, type ColorMatch,
} from '../../core/compose/insert';
import { filterAndSortCharts } from '../../core/library/charts';
import type { Chart } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { newId } from '../../state/ids';
import { useLibrary } from '../../state/libraryStore';
import { TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { editorCanvas } from './cellTool';

interface Props {
  host: Chart;
  onClose: () => void;
  /** The chart content with the new object on top, and the object's id. */
  onInserted: (content: ChartContent, id: string) => void;
}

interface Pending { source: Chart; match: ColorMatch; warn: boolean; dk: Map<number, number> }

/**
 * Insert → Chart → Add chart (CMP-01 to CMP-03): pick a chart from the library
 * (charts with missing stitches are shown disabled with the reason, D-35), then,
 * when needed, one step for the gauge warning and the colors.
 */
export function InsertChartSheet({ host, onClose, onInserted }: Props) {
  const { t } = useTranslation('design');
  const toast = useToast((s) => s.show);
  const charts = useLibrary((s) => s.charts);
  const [pending, setPending] = useState<Pending | null>(null);
  const [query, setQuery] = useState('');
  // The open chart can be inserted into itself: use its current content. Search by name (owner 2026-12-09).
  const sources = filterAndSortCharts(charts.map((c) => (c.id === host.id ? host : c)), query, 'date');

  const insert = (source: Chart, match: ColorMatch, dk: Map<number, number>) => {
    const c = useEditor.getState().chart;
    if (!c) return;
    let content = contentOf(c);
    let mapping = new Map(match.matched);
    if (c.type === 'simple') {
      const r = addSourceColors(content, match);
      if (!r.ok) { toast(t(`palette.errors.${r.error}`), 'error'); return; }
      content = r.content;
      mapping = r.mapping;
    } else {
      for (const [from, to] of dk) mapping.set(from, to);
    }
    const id = newId();
    const centre = editorCanvas.current?.viewCentre() ?? { x: c.width / 2, y: c.height / 2 };
    const r = insertChart(content, source, { id, centre, mapping });
    if (!r.ok) { toast(t(`palette.errors.${r.error}`), 'error'); return; }
    onInserted(r.content, id);
  };

  const choose = (source: Chart) => {
    const match = matchColors(source, host);
    const warn = needsGaugeWarning(source, host);
    if (!warn && match.unmatched.length === 0) { insert(source, match, new Map()); return; }
    // Double knitting: each unmatched color starts as the host's non-background color.
    const other = host.palette.find((p) => p.id !== host.backgroundColorId)?.id ?? host.backgroundColorId;
    const dk = new Map(host.type === 'double-knitting' ? match.unmatched.map((u) => [u.id, other] as [number, number]) : []);
    setPending({ source, match, warn, dk });
  };

  if (pending) {
    const { source, match, warn, dk } = pending;
    const percent = Math.round(gaugeDifference(source, host) * 100);
    return (
      <Sheet open title={t('objects.checkTitle', { name: source.name })} onClose={onClose}
        submitLabel={t('objects.insert')} onSubmit={() => insert(source, match, dk)}>
        {warn && <p className="kg-warning">{t('objects.gaugeWarning', { percent })}</p>}
        {match.unmatched.length > 0 && host.type === 'simple' && (
          <>
            <p>{t('objects.addColors', { count: match.unmatched.length })}</p>
            <ul className="kg-swatch-list">
              {match.unmatched.map((u) => (
                <li key={u.id}><span className="kg-swatch" style={{ background: u.hex }} aria-hidden="true" /> {u.name ?? u.hex}</li>
              ))}
            </ul>
          </>
        )}
        {match.unmatched.length > 0 && host.type === 'double-knitting' && (
          <>
            <p>{t('objects.mapColors')}</p>
            <ul className="kg-swatch-list">
              {match.unmatched.map((u) => (
                <li key={u.id}>
                  <span className="kg-swatch" style={{ background: u.hex }} aria-hidden="true" />
                  <span>{u.name ?? u.hex} →</span>
                  {host.palette.map((p) => (
                    <button key={p.id} type="button" className="kg-swatch-btn" aria-pressed={dk.get(u.id) === p.id}
                      aria-label={t('objects.mapTo', { color: p.name ?? p.hex })} title={p.name ?? p.hex}
                      onClick={() => setPending({ ...pending, dk: new Map(dk).set(u.id, p.id) })}>
                      <span className="kg-swatch" style={{ background: p.hex }} />
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          </>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet open title={t('objects.pickTitle')} onClose={onClose}>
      {charts.length > 0 && <TextField label={t('objects.search')} value={query} onChange={setQuery} maxLength={100} />}
      {sources.length === 0 ? <p className="kg-empty">{query.trim() ? t('objects.noMatch') : t('objects.noCharts')}</p> : (
        <ul className="kg-list">
          {sources.map((c) => {
            const blocker = insertBlocker(host, c);
            return (
              <li key={c.id}>
                <button type="button" className="kg-row" disabled={blocker !== null} onClick={() => choose(c)}>
                  <span className="kg-row__main">
                    <span className="kg-row__title">{c.name}{c.id === host.id ? ` · ${t('objects.thisChart')}` : ''}</span>
                    <span className="kg-row__sub">
                      {blocker ? t(`palette.errors.${blocker}`) : t('editor.cells', { width: c.width, height: c.height })}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
