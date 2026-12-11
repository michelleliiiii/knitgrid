import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cellAspect } from '../../core/gauge/aspect';
import { isFinished, progress, totalRows } from '../../core/knit/tracker';
import { folderEntries } from '../../core/library/charts';
import { childFolders, folderPath, foldersOfScope } from '../../core/model/folders';
import type { KnitProject, UUID } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { CellsThumb } from '../components/CellsThumb';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SelectField, TextField } from '../components/fields';
import { useSwipeBack } from '../components/useSwipeBack';
import { enterFolder, leaveFolder, showFolder, useOpenFolderId } from '../app/folderRoute';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { useLongPress } from '../components/useLongPress';
import { formatDateTime } from '../format';
import {
  FolderHead, folderPathText, FolderRow, FolderSheets, MoveToFolderSheet, NewFolderButton, useFolderCount, type FolderDialog,
} from '../library/FoldersSheet';
import { SelectBar, SelectMark } from '../library/SelectBar';
import { openProject } from './knitRoute';

type Dialog =
  | { kind: 'actions' | 'rename' | 'delete' | 'move'; project: KnitProject }
  | { kind: 'moveSelected' | 'deleteSelected'; project?: undefined }
  | null;

/**
 * KNT-02, same for chart and row-counter projects (owner 2026-12-06):
 * "Flat · Row 12 / 40 · 28 %", "Loop · Finished 40 / 40 · 100 %", or "Flat · Row 12" without a total.
 */
function useProgressText() {
  const { t } = useTranslation('knit');
  return (p: KnitProject) => {
    const total = totalRows(p);
    const parts = [t(p.construction === 'loop' ? 'list.loop' : 'list.flat')];
    if (total === null) parts.push(t('list.rowNoTotal', { row: p.currentRow }));
    else {
      parts.push(isFinished(p) ? t('list.finished', { total }) : t('list.row', { row: p.currentRow, total }));
      parts.push(t('list.percent', { percent: Math.floor((progress(p) ?? 0) * 100) }));
    }
    return parts.join(' · ');
  };
}

/**
 * One project: a tap opens it; holding it (or ⋯) shows the actions (same as the chart list).
 * In select mode (owner 2026-12-06) the row is a checkbox and a tap calls onToggle.
 */
function ProjectRow({ project, onActions, selected, onToggle, note }: {
  project: KnitProject; onActions: () => void; selected?: boolean | undefined; onToggle?: () => void;
  /** Where a search result lives ("In Scarves"). */
  note?: string | undefined;
}) {
  const { t, i18n } = useTranslation('knit');
  const progressText = useProgressText();
  const selecting = selected !== undefined;
  const tap = selecting && onToggle ? onToggle : () => openProject(project.id);
  const press = useLongPress(tap, selecting ? tap : onActions);
  // A double-sided project shows its front chart (owner 2026-12-11).
  const s = project.sides?.front ?? project.chart;
  return (
    <li className="kg-row-wrap">
      <button type="button" className="kg-row kg-row--press kg-project-row" {...press}
        {...(selecting ? { role: 'checkbox', 'aria-checked': selected } : {})}>
        {selecting && <SelectMark on={selected} />}
        <span className="kg-project-row__thumb">
          {s && <CellsThumb width={s.width} height={s.height} cells={s.cells} palette={s.palette} size={44} aspect={cellAspect(project.gauge ?? s.gauge)} />}
        </span>
        <span className="kg-row__main">
          <span className="kg-row__title">{project.name}</span>
          <span className="kg-row__sub">{progressText(project)}</span>
          <span className="kg-row__sub">
            {project.lastOpenedAt ? t('list.opened', { date: formatDateTime(project.lastOpenedAt, i18n.language) }) : t('list.notOpened')}
          </span>
          {note && <span className="kg-row__sub">{note}</span>}
        </span>
      </button>
      {!selecting && (
        <button type="button" className="kg-row__more-btn" onClick={onActions}
          aria-label={t('list.more', { name: project.name })} title={t('list.more', { name: project.name })}>⋯</button>
      )}
    </li>
  );
}

/**
 * Project list (KNT-02), with project folders like the chart list in Design
 * (owner 2026-12-06): the main list shows the folders, then the projects in no
 * folder; tap a folder to open it. In every list the projects being knitted
 * come first and the finished ones are in their own list at the bottom.
 * Newest opened first; open, rename, move, duplicate, delete. Restart and
 * update chart live in the tracker settings.
 */
export function ProjectsView({ actions }: { /** Shown above the main list only, not inside a folder. */ actions?: ReactNode }) {
  const { t, i18n } = useTranslation('knit');
  const { t: tl } = useTranslation('library');
  const { t: tc } = useTranslation('common');
  const toast = useToast((s) => s.show);
  const {
    projects, folders: allFolders, saveProject, duplicateProject, deleteProject, moveProject, createFolder, renameFolder, moveFolder, deleteFolder,
    moveProjects, deleteProjects,
  } = useLibrary();
  const folders = useMemo(() => foldersOfScope(allFolders, 'project'), [allFolders]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [folderDialog, setFolderDialog] = useState<FolderDialog>(null);
  const [newName, setNewName] = useState('');
  const openId = useOpenFolderId('knit');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'date' | 'name'>('date');
  /** Select mode (owner 2026-12-06): the ticked projects, or null when not selecting. */
  const [selected, setSelected] = useState<Set<UUID> | null>(null);
  const current = openId ? folders.find((f) => f.id === openId) ?? null : null;
  const openFolder = (id: UUID | null) => { setSelected(null); enterFolder('knit', id); };
  // A new folder starts without a search or a selection.
  const [shownFolder, setShownFolder] = useState(openId);
  if (shownFolder !== openId) { setShownFolder(openId); setQuery(''); setSelected(null); }
  const swipe = useSwipeBack<HTMLElement>(current !== null, () => {
    if (current) leaveFolder('knit', folderPath(folders, current.id).at(-2)?.id ?? null);
  });
  const toggle = (id: UUID) => setSelected((s) => {
    if (!s) return s;
    const next = new Set(s);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const picked = selected ? [...selected].filter((id) => projects.some((x) => x.id === id)) : [];
  const folderCount = useFolderCount((count) => t('folders.count', { count }));

  // Search and order (owner 2026-12-11), like the chart list: inside a folder the
  // search looks in that folder; from the main list it finds projects in every folder.
  const lang = i18n.language;
  const q = query.trim().toLowerCase();
  const searchAll = q !== '' && !current;
  const { entries, list } = useMemo(() => {
    const collator = new Intl.Collator(lang, { sensitivity: 'base', numeric: true });
    // Folder rows (folders inside folders, owner 2026-12-06).
    const entries = folderEntries(searchAll ? folders : childFolders(folders, current?.id ?? null), projects, sort, collator.compare, folders)
      .filter((e) => !q || e.folder.name.toLowerCase().includes(q));
    const known = new Set(folders.map((f) => f.id));
    const here = searchAll ? projects
      : projects.filter((p) => current ? p.folderId === current.id : !p.folderId || !known.has(p.folderId));
    const list = here.filter((p) => !q || p.name.toLowerCase().includes(q)).sort((a, b) => sort === 'name'
      ? collator.compare(a.name, b.name) || (a.id < b.id ? -1 : 1)
      : (b.lastOpenedAt ?? b.updatedAt).localeCompare(a.lastOpenedAt ?? a.updatedAt));
    return { entries, list };
  }, [projects, folders, current, q, searchAll, sort, lang]);
  const inFolderNote = (id: UUID | null | undefined) => {
    if (!searchAll) return undefined;
    const where = folderPathText(folders, id);
    return where ? tl('folders.inFolder', { name: where }) : undefined;
  };
  const working = list.filter((x) => !isFinished(x));
  const done = list.filter((x) => isFinished(x));

  const run = async (action: () => Promise<unknown>, done?: string) => {
    setDialog(null);
    try {
      await action();
      if (done) toast(done);
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    }
  };

  const p = dialog?.project;

  const nothing = list.length === 0 && entries.length === 0;

  return (
    <section ref={swipe} className="kg-folder-view">
      {/* Owner 2026-12-11: search and order at the very top, then the folder bar, then the rest. */}
      {(projects.length > 0 || folders.length > 0) && (
        <div className="kg-filters">
          <TextField label={t('list.search')} value={query} onChange={setQuery} maxLength={100} />
          <SelectField
            label={t('list.sort')} value={sort} onChange={setSort}
            options={[{ value: 'date', label: t('list.sortOpened') }, { value: 'name', label: t('list.sortName') }]}
          />
        </div>
      )}
      {current ? (
        <FolderHead folder={current} folders={folders} rootText={t('folders.back')} rootLabel={t('folders.backLabel')}
          onBack={(parentId) => leaveFolder('knit', parentId)} onGo={openFolder}
          onActions={() => setFolderDialog({ kind: 'actions', folder: current })} />
      ) : actions}
      <div className="kg-list-tools">
        {selected ? <p className="kg-muted">{tl('select.hintProjects')}</p> : (
          <>
            <NewFolderButton folders={folders} openId={current?.id ?? null} onClick={() => setFolderDialog({ kind: 'new' })} />
            {list.length > 0 && <button type="button" className="kg-btn" onClick={() => setSelected(new Set())}>{tl('select.start')}</button>}
          </>
        )}
      </div>
      {nothing ? <p className="kg-empty">{q ? t('list.noMatch') : current ? t('folders.empty') : t('list.empty')}</p> : (
        <>
          {entries.length > 0 && (
            <ul className="kg-list" aria-label={tl('folders.listLabel')}>
              {entries.map((e) => (
                <FolderRow key={e.folder.id} entry={e} countText={folderCount(e)} note={inFolderNote(e.folder.parentId)}
                  onOpen={() => openFolder(e.folder.id)} onActions={() => setFolderDialog({ kind: 'actions', folder: e.folder })} />
              ))}
            </ul>
          )}
          {/* Projects being knitted first; finished ones in their own list at the bottom (owner 2026-12-06). */}
          {working.length > 0 && (
            <ul className="kg-list" aria-label={t('page.working')}>
              {working.map((x) => (
                <ProjectRow key={x.id} project={x} onActions={() => setDialog({ kind: 'actions', project: x })}
                  selected={selected ? selected.has(x.id) : undefined} onToggle={() => toggle(x.id)} note={inFolderNote(x.folderId)} />
              ))}
            </ul>
          )}
          {done.length > 0 && (
            <section className="kg-projects-finished">
              <h2 className="kg-card__title">{t('page.finishedList')}</h2>
              <ul className="kg-list">
                {done.map((x) => (
                  <ProjectRow key={x.id} project={x} onActions={() => setDialog({ kind: 'actions', project: x })}
                    selected={selected ? selected.has(x.id) : undefined} onToggle={() => toggle(x.id)} note={inFolderNote(x.folderId)} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {selected && (
        <SelectBar count={picked.length} onMove={() => setDialog({ kind: 'moveSelected' })} onDelete={() => setDialog({ kind: 'deleteSelected' })}
          onDone={() => setSelected(null)} />
      )}

      <Sheet open={dialog?.kind === 'actions'} title={p?.name ?? ''} onClose={() => setDialog(null)}>
        {dialog?.kind === 'actions' && p && (
          <div className="kg-actions">
            <button type="button" className="kg-btn kg-btn--block" onClick={() => { setNewName(p.name); setDialog({ kind: 'rename', project: p }); }}>
              {t('list.rename')}
            </button>
            <button type="button" className="kg-btn kg-btn--block" onClick={() => setDialog({ kind: 'move', project: p })}>
              {tl('folders.move')}
            </button>
            <button type="button" className="kg-btn kg-btn--block"
              onClick={() => void run(() => duplicateProject(p.id, t('list.copyName', { name: p.name })))}>
              {t('list.duplicate')}
            </button>
            <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain" onClick={() => setDialog({ kind: 'delete', project: p })}>
              {t('list.delete')}
            </button>
          </div>
        )}
      </Sheet>

      <Sheet open={dialog?.kind === 'rename'} title={t('list.renameTitle')} onClose={() => setDialog(null)}
        submitDisabled={newName.trim() === ''}
        onSubmit={() => { if (p) void run(() => saveProject({ ...p, name: newName.trim() })); }}>
        {dialog?.kind === 'rename' && (
          <TextField label={t('list.name')} value={newName} onChange={setNewName} autoFocus maxLength={100}
            error={newName.trim() === '' ? t('list.nameRequired') : null} />
        )}
      </Sheet>

      {dialog?.kind === 'move' && p && (
        <MoveToFolderSheet title={tl('folders.moveTitle', { name: p.name })} folderId={p.folderId ?? null} folders={folders}
          onClose={() => setDialog(null)} onMove={(folderId) => void run(() => moveProject(p.id, folderId))} />
      )}
      {dialog?.kind === 'moveSelected' && (
        <MoveToFolderSheet title={t('select.moveTitle', { count: picked.length })} folderId={undefined} folders={folders}
          onClose={() => setDialog(null)}
          onMove={(folderId) => void run(async () => { await moveProjects(picked, folderId); setSelected(null); })} />
      )}
      <ConfirmDialog open={dialog?.kind === 'deleteSelected'} danger title={t('select.deleteTitle', { count: picked.length })}
        confirmLabel={tc('action.delete')} onCancel={() => setDialog(null)}
        onConfirm={() => void run(async () => { await deleteProjects(picked); setSelected(null); })}>
        <p>{t('list.deleteText')}</p>
      </ConfirmDialog>

      <FolderSheets dialog={folderDialog} setDialog={setFolderDialog} folders={folders} openId={current?.id ?? null}
        onOpen={(id) => showFolder('knit', id)} deleteText={t('folders.deleteText')}
        onCreate={(name, parentId) => void run(() => createFolder(name, 'project', parentId))}
        onRename={(id, name) => void run(() => renameFolder(id, name))}
        onMove={(id, parentId) => void run(() => moveFolder(id, parentId))}
        onDelete={(id) => void run(() => deleteFolder(id))} />

      <ConfirmDialog open={dialog?.kind === 'delete'} danger title={t('list.deleteTitle', { name: p?.name ?? '' })}
        confirmLabel={tc('action.delete')} onCancel={() => setDialog(null)}
        onConfirm={() => { if (p) void run(() => deleteProject(p.id)); }}>
        <p>{t('list.deleteText')}</p>
      </ConfirmDialog>
    </section>
  );
}
