import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { physicalSizeCm } from '../../core/gauge/aspect';
import { filterAndSortCharts, type ChartSort } from '../../core/library/charts';
import type { Chart } from '../../core/model/types';
import { hasPrevious, restorePrevious } from '../../state/backupActions';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SelectField, TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { formatDateTime, sizeIn } from '../format';
import { tabHash } from '../app/routes';
import { useLongPress } from '../components/useLongPress';
import { startKnitting } from '../knit/knitRoute';

type Dialog =
  | { kind: 'actions'; chart: Chart }
  | { kind: 'rename'; chart: Chart }
  | { kind: 'delete'; chart: Chart }
  | null;

/**
 * One chart: a tap opens it in Design; holding it (or the ⋯ button) shows
 * Rename, Duplicate, Restore and Delete (owner's request).
 */
function ChartRow({ chart, sub, edited, onActions }: { chart: Chart; sub: string; edited: string; onActions: () => void }) {
  const { t } = useTranslation('library');
  const open = () => { window.location.hash = `${tabHash('design')}/${chart.id}`; };
  const press = useLongPress(open, onActions);
  return (
    <li className="kg-row-wrap">
      <button type="button" className="kg-row kg-row--press" {...press}>
        <span className="kg-row__main">
          <span className="kg-row__title">{chart.name || t('charts.untitled')}</span>
          <span className="kg-row__sub">{sub}</span>
          <span className="kg-row__sub">{edited}</span>
        </span>
      </button>
      <button type="button" className="kg-row__more-btn" onClick={onActions}
        aria-label={t('charts.more', { name: chart.name })} title={t('charts.more', { name: chart.name })}>⋯</button>
    </li>
  );
}

/** Chart list with search and sort (LIB-03) and chart actions (LIB-04). */
export function ChartsView() {
  const { t, i18n } = useTranslation('library');
  const { t: tc } = useTranslation('common');
  const { charts, renameChart, duplicateChart, deleteChart } = useLibrary();
  const unit = useSettings((s) => s.settings?.lengthUnit ?? 'cm');
  const toast = useToast((s) => s.show);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ChartSort>('date');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [newName, setNewName] = useState('');
  /** Id of the chart known to have a previous version (BKP-03). */
  const [restorableId, setRestorableId] = useState<string | null>(null);
  const actionsFor = dialog?.kind === 'actions' ? dialog.chart.id : null;
  const canRestore = actionsFor !== null && restorableId === actionsFor;

  // BKP-03: offer "Restore previous version" when an import kept one for this chart.
  useEffect(() => {
    let live = true;
    if (actionsFor) void hasPrevious('chart', actionsFor).then((v) => { if (live) setRestorableId(v ? actionsFor : null); });
    return () => { live = false; };
  }, [actionsFor]);
  const lang = i18n.language;

  const list = useMemo(() => {
    const collator = new Intl.Collator(lang, { sensitivity: 'base', numeric: true });
    return filterAndSortCharts(charts, query, sort, collator.compare);
  }, [charts, query, sort, lang]);

  const run = async (action: () => Promise<unknown>) => {
    setDialog(null);
    try {
      await action();
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    }
  };

  const describe = (c: Chart) => {
    const cm = physicalSizeCm(c.width, c.height, c.gauge);
    const { w, h } = sizeIn(cm.width, cm.height, unit, lang);
    return t('charts.size', { width: c.width, height: c.height, w, h, unit: tc(`unit.${unit}`) });
  };

  return (
    <section aria-label={t('page.charts')}>
      {charts.length > 0 && (
        <div className="kg-filters">
          <TextField label={t('charts.search')} value={query} onChange={setQuery} maxLength={100} />
          <SelectField
            label={t('charts.sort')} value={sort} onChange={setSort}
            options={[{ value: 'date', label: t('charts.sortDate') }, { value: 'name', label: t('charts.sortName') }]}
          />
        </div>
      )}
      {charts.length === 0 ? (
        <p className="kg-empty">{t('charts.empty')}</p>
      ) : list.length === 0 ? (
        <p className="kg-empty">{t('charts.noMatch')}</p>
      ) : (
        <ul className="kg-list">
          {list.map((c) => (
            <ChartRow key={c.id} chart={c} sub={`${t(`charts.types.${c.type}`)} · ${describe(c)}`}
              edited={t('charts.edited', { date: formatDateTime(c.updatedAt, lang) })}
              onActions={() => setDialog({ kind: 'actions', chart: c })} />
          ))}
        </ul>
      )}

      <Sheet open={dialog?.kind === 'actions'} title={dialog?.chart.name ?? ''} onClose={() => setDialog(null)}>
        {dialog?.kind === 'actions' && (
          <div className="kg-actions">
            <button type="button" className="kg-btn kg-btn--block" onClick={() => { const id = dialog.chart.id; setDialog(null); startKnitting(id); }}>
              {t('charts.startKnitting')}
            </button>
            <button type="button" className="kg-btn kg-btn--block" onClick={() => { setNewName(dialog.chart.name); setDialog({ kind: 'rename', chart: dialog.chart }); }}>
              {t('charts.rename')}
            </button>
            <button type="button" className="kg-btn kg-btn--block"
              onClick={() => void run(() => duplicateChart(dialog.chart.id, t('charts.copyName', { name: dialog.chart.name })))}>
              {t('charts.duplicate')}
            </button>
            {canRestore && (
              <button type="button" className="kg-btn kg-btn--block"
                onClick={() => void run(async () => { await restorePrevious('chart', dialog.chart.id); toast(t('charts.restored')); })}>
                {t('charts.restore')}
              </button>
            )}
            <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain" onClick={() => setDialog({ kind: 'delete', chart: dialog.chart })}>
              {t('charts.delete')}
            </button>
          </div>
        )}
      </Sheet>

      <Sheet
        open={dialog?.kind === 'rename'} title={t('charts.renameTitle')} onClose={() => setDialog(null)}
        submitDisabled={newName.trim() === ''}
        onSubmit={() => { if (dialog) void run(() => renameChart(dialog.chart.id, newName)); }}
      >
        {dialog?.kind === 'rename' && (
          <TextField label={t('charts.name')} value={newName} onChange={setNewName} autoFocus
            error={newName.trim() === '' ? t('charts.nameRequired') : null} />
        )}
      </Sheet>

      <ConfirmDialog
        open={dialog?.kind === 'delete'} danger title={t('charts.deleteTitle', { name: dialog?.chart.name ?? '' })}
        confirmLabel={tc('action.delete')} onCancel={() => setDialog(null)}
        onConfirm={() => { if (dialog) void run(() => deleteChart(dialog.chart.id)); }}
      >
        <p>{t('charts.deleteText')}</p>
      </ConfirmDialog>
    </section>
  );
}
