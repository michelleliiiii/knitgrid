import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chartsInFolder, filterAndSortCharts, folderEntries, type ChartSort, type FolderEntry } from '../../core/library/charts';
import type { Chart, Folder, UUID } from '../../core/model/types';
import { hasPrevious, restorePrevious } from '../../state/backupActions';
import { useLibrary } from '../../state/libraryStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SelectField, TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { useLongPress } from '../components/useLongPress';
import { tabHash } from '../app/routes';
import { formatDateTime } from '../format';
import { startKnitting } from '../knit/knitRoute';
import { ChartRow } from './ChartRow';
import { FolderNameSheet, MoveToFolderSheet } from './FoldersSheet';

type Dialog =
  | { kind: 'actions'; chart: Chart }
  | { kind: 'rename'; chart: Chart }
  | { kind: 'delete'; chart: Chart }
  | { kind: 'move'; chart: Chart }
  | { kind: 'newFolder' }
  | { kind: 'folderActions'; folder: Folder }
  | { kind: 'renameFolder'; folder: Folder }
  | { kind: 'deleteFolder'; folder: Folder }
  | null;

/** The open folder survives switching tabs (opening a chart and coming back). */
let lastFolderId: UUID | null = null;

function FolderIcon() {
  return (
    <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2.2h8.4A1.5 1.5 0 0 1 21 8.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />
    </svg>
  );
}

/** A folder in the chart list: tap opens it; hold or ⋯ shows Rename and Delete. */
function FolderRow({ entry, onOpen, onActions }: { entry: FolderEntry<Folder>; onOpen: () => void; onActions: () => void }) {
  const { t, i18n } = useTranslation('library');
  const press = useLongPress(onOpen, onActions);
  const name = entry.folder.name;
  return (
    <li className="kg-row-wrap">
      <button type="button" className="kg-row kg-row--press kg-chart-row" {...press}>
        <span className="kg-chart-row__thumb kg-folder-thumb"><FolderIcon /></span>
        <span className="kg-row__main">
          <span className="kg-row__title">{name}</span>
          <span className="kg-row__sub">{t('folders.count', { count: entry.count })}</span>
          <span className="kg-row__sub">{t('charts.edited', { date: formatDateTime(entry.updatedAt, i18n.language) })}</span>
        </span>
      </button>
      <button type="button" className="kg-row__more-btn" onClick={onActions}
        aria-label={t('folders.more', { name })} title={t('folders.more', { name })}>⋯</button>
    </li>
  );
}

/**
 * Chart list like a file system (LIB-03, LIB-05, owner 2026-12-06): the main
 * list shows the folders, then the charts in no folder; tapping a folder opens
 * it, "‹ Charts" goes back. Searching from the main list finds charts in every
 * folder. Chart actions (LIB-04) by holding a row or its ⋯ button.
 */
export function ChartsView() {
  const { t, i18n } = useTranslation('library');
  const { t: tc } = useTranslation('common');
  const { charts, folders, renameChart, duplicateChart, deleteChart, moveChart, createFolder, renameFolder, deleteFolder } = useLibrary();
  const [openId, setOpenId] = useState<UUID | null>(lastFolderId);
  const toast = useToast((s) => s.show);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ChartSort>('date');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [newName, setNewName] = useState('');
  /** Id of the chart known to have a previous version (BKP-03). */
  const [restorableId, setRestorableId] = useState<string | null>(null);
  const actionsFor = dialog?.kind === 'actions' ? dialog.chart.id : null;
  const canRestore = actionsFor !== null && restorableId === actionsFor;
  // A deleted folder falls back to the main list.
  const current = openId ? folders.find((f) => f.id === openId) ?? null : null;
  const lang = i18n.language;

  const openFolder = (id: UUID | null) => {
    lastFolderId = id;
    setOpenId(id);
    setQuery('');
  };

  // BKP-03: offer "Restore previous version" when an import kept one for this chart.
  useEffect(() => {
    let live = true;
    if (actionsFor) void hasPrevious('chart', actionsFor).then((v) => { if (live) setRestorableId(v ? actionsFor : null); });
    return () => { live = false; };
  }, [actionsFor]);

  const sortedFolders = useMemo(() => {
    const collator = new Intl.Collator(lang, { numeric: true });
    return [...folders].sort((a, b) => collator.compare(a.name, b.name));
  }, [folders, lang]);

  const view = useMemo(() => {
    const collator = new Intl.Collator(lang, { sensitivity: 'base', numeric: true });
    const q = query.trim().toLowerCase();
    if (current) {
      return { folders: [], charts: filterAndSortCharts(chartsInFolder(charts, current.id), query, sort, collator.compare) };
    }
    const entries = folderEntries(folders, charts, sort, collator.compare).filter((e) => !q || e.folder.name.toLowerCase().includes(q));
    // From the main list a search looks in every folder.
    return { folders: entries, charts: filterAndSortCharts(q ? charts : chartsInFolder(charts, 'unfiled'), query, sort, collator.compare) };
  }, [charts, folders, current, query, sort, lang]);

  const folderName = (id: UUID | null) => (id ? folders.find((f) => f.id === id)?.name : undefined);

  const run = async (action: () => Promise<unknown>) => {
    setDialog(null);
    try {
      await action();
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    }
  };

  const nothing = view.folders.length === 0 && view.charts.length === 0;

  return (
    <section aria-label={t('page.charts')}>
      {current && (
        <div className="kg-folder-head">
          <button type="button" className="kg-btn kg-btn--plain" onClick={() => openFolder(null)} aria-label={t('folders.backLabel')}>
            ‹ {t('folders.back')}
          </button>
          <h2 className="kg-folder-head__name">{current.name}</h2>
          <button type="button" className="kg-row__more-btn" onClick={() => setDialog({ kind: 'folderActions', folder: current })}
            aria-label={t('folders.more', { name: current.name })} title={t('folders.more', { name: current.name })}>⋯</button>
        </div>
      )}
      {(charts.length > 0 || folders.length > 0) && (
        <div className="kg-filters">
          <TextField label={t('charts.search')} value={query} onChange={setQuery} maxLength={100} />
          <SelectField
            label={t('charts.sort')} value={sort} onChange={setSort}
            options={[{ value: 'date', label: t('charts.sortDate') }, { value: 'name', label: t('charts.sortName') }]}
          />
        </div>
      )}
      {!current && (
        <div className="kg-actions kg-actions--row kg-folder-new">
          <button type="button" className="kg-btn" onClick={() => setDialog({ kind: 'newFolder' })}>+ {t('folders.newFolder')}</button>
        </div>
      )}

      {charts.length === 0 && folders.length === 0 ? (
        <p className="kg-empty">{t('charts.empty')}</p>
      ) : nothing ? (
        <p className="kg-empty">{query.trim() ? t('charts.noMatch') : current ? t('folders.folderEmpty') : t('charts.empty')}</p>
      ) : (
        <ul className="kg-list">
          {view.folders.map((e) => (
            <FolderRow key={e.folder.id} entry={e} onOpen={() => openFolder(e.folder.id)}
              onActions={() => setDialog({ kind: 'folderActions', folder: e.folder })} />
          ))}
          {view.charts.map((c) => {
            const inFolder = !current ? folderName(c.folderId) : undefined;
            return (
              <ChartRow key={c.id} chart={c}
                onOpen={() => { window.location.hash = `${tabHash('design')}/${c.id}`; }}
                onActions={() => setDialog({ kind: 'actions', chart: c })}
                {...(inFolder ? { note: t('folders.inFolder', { name: inFolder }) } : {})} />
            );
          })}
        </ul>
      )}

      <Sheet open={dialog?.kind === 'actions'} title={dialog?.kind === 'actions' ? dialog.chart.name : ''} onClose={() => setDialog(null)}>
        {dialog?.kind === 'actions' && (
          <div className="kg-actions">
            <button type="button" className="kg-btn kg-btn--block" onClick={() => { const id = dialog.chart.id; setDialog(null); startKnitting(id); }}>
              {t('charts.startKnitting')}
            </button>
            <button type="button" className="kg-btn kg-btn--block" onClick={() => { setNewName(dialog.chart.name); setDialog({ kind: 'rename', chart: dialog.chart }); }}>
              {t('charts.rename')}
            </button>
            <button type="button" className="kg-btn kg-btn--block" onClick={() => setDialog({ kind: 'move', chart: dialog.chart })}>
              {t('folders.move')}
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
        onSubmit={() => { if (dialog?.kind === 'rename') void run(() => renameChart(dialog.chart.id, newName)); }}
      >
        {dialog?.kind === 'rename' && (
          <TextField label={t('charts.name')} value={newName} onChange={setNewName} autoFocus
            error={newName.trim() === '' ? t('charts.nameRequired') : null} />
        )}
      </Sheet>

      {dialog?.kind === 'move' && (
        <MoveToFolderSheet chart={dialog.chart} folders={sortedFolders} onClose={() => setDialog(null)}
          onMove={(folderId) => void run(() => moveChart(dialog.chart.id, folderId))} />
      )}

      <Sheet open={dialog?.kind === 'folderActions'} title={dialog?.kind === 'folderActions' ? dialog.folder.name : ''} onClose={() => setDialog(null)}>
        {dialog?.kind === 'folderActions' && (
          <div className="kg-actions">
            {current?.id !== dialog.folder.id && (
              <button type="button" className="kg-btn kg-btn--block" onClick={() => { setDialog(null); openFolder(dialog.folder.id); }}>
                {t('folders.open')}
              </button>
            )}
            <button type="button" className="kg-btn kg-btn--block" onClick={() => setDialog({ kind: 'renameFolder', folder: dialog.folder })}>
              {t('folders.rename')}
            </button>
            <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain" onClick={() => setDialog({ kind: 'deleteFolder', folder: dialog.folder })}>
              {tc('action.delete')}
            </button>
          </div>
        )}
      </Sheet>
      {dialog?.kind === 'newFolder' && (
        <FolderNameSheet folders={folders} onClose={() => setDialog(null)} onSave={(name) => void run(() => createFolder(name))} />
      )}
      {dialog?.kind === 'renameFolder' && (
        <FolderNameSheet folders={folders} folder={dialog.folder} onClose={() => setDialog(null)}
          onSave={(name) => void run(() => renameFolder(dialog.folder.id, name))} />
      )}
      <ConfirmDialog
        open={dialog?.kind === 'deleteFolder'} danger title={t('folders.deleteTitle', { name: dialog?.kind === 'deleteFolder' ? dialog.folder.name : '' })}
        confirmLabel={tc('action.delete')} onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (dialog?.kind !== 'deleteFolder') return;
          const id = dialog.folder.id;
          if (openId === id) openFolder(null);
          void run(() => deleteFolder(id));
        }}
      >
        <p>{t('folders.deleteText')}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === 'delete'} danger title={t('charts.deleteTitle', { name: dialog?.kind === 'delete' ? dialog.chart.name : '' })}
        confirmLabel={tc('action.delete')} onCancel={() => setDialog(null)}
        onConfirm={() => { if (dialog?.kind === 'delete') void run(() => deleteChart(dialog.chart.id)); }}
      >
        <p>{t('charts.deleteText')}</p>
      </ConfirmDialog>
    </section>
  );
}
