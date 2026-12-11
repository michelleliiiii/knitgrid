import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { chartsInFolder, filterAndSortCharts, folderEntries, type ChartSort } from '../../core/library/charts';
import { childFolders, folderPath, foldersOfScope } from '../../core/model/folders';
import type { Chart, UUID } from '../../core/model/types';
import { hasPrevious, restorePrevious } from '../../state/backupActions';
import { useLibrary } from '../../state/libraryStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SelectField, TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { enterFolder, leaveFolder, showFolder, useOpenFolderId } from '../app/folderRoute';
import { tabHash } from '../app/routes';
import { useSwipeBack } from '../components/useSwipeBack';
import { startKnitting } from '../knit/knitRoute';
import { ChartRow } from './ChartRow';
import {
  FolderHead, folderPathText, FolderRow, FolderSheets, MoveToFolderSheet, NewFolderButton, useFolderCount, type FolderDialog,
} from './FoldersSheet';
import { SelectBar } from './SelectBar';

type Dialog =
  | { kind: 'actions'; chart: Chart }
  | { kind: 'rename'; chart: Chart }
  | { kind: 'delete'; chart: Chart }
  | { kind: 'move'; chart: Chart }
  | { kind: 'moveSelected' }
  | { kind: 'deleteSelected' }
  | null;

/**
 * Chart list like a file system (LIB-03, LIB-05, owner 2026-12-06): the main
 * list shows the folders, then the charts in no folder; tapping a folder opens
 * it, "‹ Charts", the path or a swipe to the right goes back. The open folder is
 * in the URL hash (owner 2026-12-11), so the browser's back goes up too. Searching from the main list finds charts in every
 * folder. Chart actions (LIB-04) by holding a row or its ⋯ button.
 */
export function ChartsView({ actions }: { /** Shown above the list, also inside a folder (owner 2026-12-09); gets the open folder. */ actions?: (folderId: UUID | null) => ReactNode }) {
  const { t, i18n } = useTranslation('library');
  const { t: tc } = useTranslation('common');
  const {
    charts, folders: allFolders, renameChart, duplicateChart, deleteChart, moveChart, createFolder, renameFolder, moveFolder, deleteFolder,
    moveCharts, deleteCharts,
  } = useLibrary();
  // Design shows chart folders only; project folders belong to Knit (owner 2026-12-06).
  const folders = useMemo(() => foldersOfScope(allFolders, undefined), [allFolders]);
  const [folderDialog, setFolderDialog] = useState<FolderDialog>(null);
  const openId = useOpenFolderId('design');
  const toast = useToast((s) => s.show);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ChartSort>('date');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [newName, setNewName] = useState('');
  /** Id of the chart known to have a previous version (BKP-03). */
  const [restorableId, setRestorableId] = useState<string | null>(null);
  /** Select mode (owner 2026-12-06): the ids of the ticked charts, or null when not selecting. */
  const [selected, setSelected] = useState<Set<UUID> | null>(null);
  const folderCount = useFolderCount((count) => t('folders.count', { count }));
  const actionsFor = dialog?.kind === 'actions' ? dialog.chart.id : null;
  const canRestore = actionsFor !== null && restorableId === actionsFor;
  // A deleted folder falls back to the main list.
  const current = openId ? folders.find((f) => f.id === openId) ?? null : null;
  const lang = i18n.language;

  const openFolder = (id: UUID | null) => enterFolder('design', id);
  // A new folder starts without a search.
  const [shownFolder, setShownFolder] = useState(openId);
  if (shownFolder !== openId) { setShownFolder(openId); setQuery(''); }
  const swipe = useSwipeBack<HTMLElement>(current !== null, () => {
    if (current) leaveFolder('design', folderPath(folders, current.id).at(-2)?.id ?? null);
  });
  const toggle = (id: UUID) => setSelected((s) => {
    if (!s) return s;
    const next = new Set(s);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const picked = selected ? [...selected].filter((id) => charts.some((c) => c.id === id)) : [];

  // BKP-03: offer "Restore previous version" when an import kept one for this chart.
  useEffect(() => {
    let live = true;
    if (actionsFor) void hasPrevious('chart', actionsFor).then((v) => { if (live) setRestorableId(v ? actionsFor : null); });
    return () => { live = false; };
  }, [actionsFor]);

  const view = useMemo(() => {
    const collator = new Intl.Collator(lang, { sensitivity: 'base', numeric: true });
    const q = query.trim().toLowerCase();
    if (current) {
      // Folders inside folders (owner 2026-12-06): the open folder's own folders, then its charts.
      const inner = folderEntries(childFolders(folders, current.id), charts, sort, collator.compare, folders)
        .filter((e) => !q || e.folder.name.toLowerCase().includes(q));
      return { folders: inner, charts: filterAndSortCharts(chartsInFolder(charts, current.id), query, sort, collator.compare) };
    }
    // From the main list a search looks in every folder, at every level.
    const entries = folderEntries(q ? folders : childFolders(folders, null), charts, sort, collator.compare, folders)
      .filter((e) => !q || e.folder.name.toLowerCase().includes(q));
    // A chart whose folder is gone counts as having none.
    const known = new Set(folders.map((f) => f.id));
    const unfiled = charts.filter((c) => c.folderId === null || !known.has(c.folderId));
    return { folders: entries, charts: filterAndSortCharts(q ? charts : unfiled, query, sort, collator.compare) };
  }, [charts, folders, current, query, sort, lang]);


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
  const inFolderNote = (id: UUID | null | undefined) => {
    const where = folderPathText(folders, id);
    return where ? t('folders.inFolder', { name: where }) : undefined;
  };

  return (
    <section aria-label={t('page.charts')} ref={swipe} className="kg-folder-view">
      {/* Owner 2026-12-11: search and order at the very top, then the folder bar, then the rest. */}
      {(charts.length > 0 || folders.length > 0) && (
        <div className="kg-filters">
          <TextField label={t('charts.search')} value={query} onChange={setQuery} maxLength={100} />
          <SelectField
            label={t('charts.sort')} value={sort} onChange={setSort}
            options={[{ value: 'date', label: t('charts.sortDate') }, { value: 'name', label: t('charts.sortName') }]}
          />
        </div>
      )}
      {current && (
        <FolderHead folder={current} folders={folders} rootText={t('folders.back')} rootLabel={t('folders.backLabel')}
          onBack={(parentId) => leaveFolder('design', parentId)} onGo={openFolder}
          onActions={() => setFolderDialog({ kind: 'actions', folder: current })} />
      )}
      {actions?.(current?.id ?? null)}
      <div className="kg-list-tools">
        {selected ? <p className="kg-muted">{t('select.hintCharts')}</p> : (
          <>
            <NewFolderButton folders={folders} openId={current?.id ?? null} onClick={() => setFolderDialog({ kind: 'new' })} />
            {view.charts.length > 0 && <button type="button" className="kg-btn" onClick={() => setSelected(new Set())}>{t('select.start')}</button>}
          </>
        )}
      </div>

      {charts.length === 0 && folders.length === 0 ? (
        <p className="kg-empty">{t('charts.empty')}</p>
      ) : nothing ? (
        <p className="kg-empty">{query.trim() ? t('charts.noMatch') : current ? t('folders.folderEmpty') : t('charts.empty')}</p>
      ) : (
        <ul className="kg-list">
          {view.folders.map((e) => (
            <FolderRow key={e.folder.id} entry={e} countText={folderCount(e)} onOpen={() => { setSelected(null); openFolder(e.folder.id); }}
              note={!current && query.trim() ? inFolderNote(e.folder.parentId) : undefined}
              onActions={() => setFolderDialog({ kind: 'actions', folder: e.folder })} />
          ))}
          {view.charts.map((c) => (
            <ChartRow key={c.id} chart={c} selected={selected ? selected.has(c.id) : undefined}
              onOpen={() => { if (selected) toggle(c.id); else window.location.hash = `${tabHash('design')}/${c.id}`; }}
              onActions={() => setDialog({ kind: 'actions', chart: c })}
              note={!current ? inFolderNote(c.folderId) : undefined} />
          ))}
        </ul>
      )}
      {selected && (
        <SelectBar count={picked.length} onMove={() => setDialog({ kind: 'moveSelected' })} onDelete={() => setDialog({ kind: 'deleteSelected' })}
          onDone={() => setSelected(null)} />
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
        <MoveToFolderSheet title={t('folders.moveTitle', { name: dialog.chart.name })} folderId={dialog.chart.folderId} folders={folders}
          onClose={() => setDialog(null)} onMove={(folderId) => void run(() => moveChart(dialog.chart.id, folderId))} />
      )}
      {dialog?.kind === 'moveSelected' && (
        <MoveToFolderSheet title={t('select.moveTitle', { count: picked.length })} folderId={undefined} folders={folders}
          onClose={() => setDialog(null)}
          onMove={(folderId) => void run(async () => { await moveCharts(picked, folderId); setSelected(null); })} />
      )}
      <ConfirmDialog
        open={dialog?.kind === 'deleteSelected'} danger title={t('select.deleteCharts', { count: picked.length })}
        confirmLabel={tc('action.delete')} onCancel={() => setDialog(null)}
        onConfirm={() => void run(async () => { await deleteCharts(picked); setSelected(null); })}
      >
        <p>{t('charts.deleteText')}</p>
      </ConfirmDialog>

      <FolderSheets dialog={folderDialog} setDialog={setFolderDialog} folders={folders} openId={current?.id ?? null}
        onOpen={(id) => showFolder('design', id)} deleteText={t('folders.deleteText')}
        onCreate={(name, parentId) => void run(() => createFolder(name, undefined, parentId))}
        onRename={(id, name) => void run(() => renameFolder(id, name))}
        onMove={(id, parentId) => void run(() => moveFolder(id, parentId))}
        onDelete={(id) => void run(() => deleteFolder(id))} />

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
