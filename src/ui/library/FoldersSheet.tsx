import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FolderEntry } from '../../core/library/charts';
import { MAX_FOLDER_DEPTH } from '../../core/model/constants';
import { canAddFolderIn, checkFolderMove, checkFolderName, childFolders, folderPath, type FolderMoveProblem } from '../../core/model/folders';
import type { Folder, UUID } from '../../core/model/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useLongPress } from '../components/useLongPress';
import { formatDateTime } from '../format';

const MAX_FOLDER_NAME = 60;

/**
 * LIB-05: name a new folder or rename one. Names are case-sensitive and must be
 * unique among the folders next to it (same list, same parent; owner decision):
 * an exact repeat is refused with the reason.
 */
export function FolderNameSheet({ folders, folder, onSave, onClose }: {
  /** The folders next to it (same list, same parent folder). */
  folders: Folder[];
  /** The folder being renamed; absent = new folder. */
  folder?: Folder;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('library');
  const [name, setName] = useState(folder?.name ?? '');
  const problem = name.trim() && checkFolderName(name, folders, folder?.id) === 'taken' ? t('folders.taken', { name: name.trim() }) : null;
  const same = !!folder && name.trim() === folder.name;
  return (
    <Sheet open title={t(folder ? 'folders.renameTitle' : 'folders.newTitle')} onClose={onClose}
      submitDisabled={!name.trim() || !!problem || same} onSubmit={() => onSave(name)}>
      <TextField label={t('folders.name')} value={name} onChange={setName} maxLength={MAX_FOLDER_NAME} autoFocus error={problem} />
    </Sheet>
  );
}

/** The folders of one list as a tree, depth first, names sorted. */
function treeOrder(folders: readonly Folder[], lang: string): { folder: Folder; depth: number }[] {
  const collator = new Intl.Collator(lang, { numeric: true });
  const out: { folder: Folder; depth: number }[] = [];
  const walk = (parentId: UUID | null, depth: number) => {
    for (const f of childFolders(folders, parentId).sort((a, b) => collator.compare(a.name, b.name))) {
      out.push({ folder: f, depth });
      walk(f.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** "Hats › Winter": where a folder is. */
export function folderPathText(folders: readonly Folder[], id: UUID | null | undefined): string | undefined {
  if (!id) return undefined;
  const path = folderPath(folders, id);
  return path.length ? path.map((f) => f.name).join(' › ') : undefined;
}

/**
 * LIB-05: "Move to folder" for charts, projects or a folder. The folders are
 * shown as a tree (folders inside folders, owner 2026-12-06). `reason` greys
 * out a folder that cannot be chosen and says why.
 */
export function MoveToFolderSheet({ title, folderId, folders, topLabel, reason, onMove, onClose }: {
  title: string;
  /** Where it is now (null = no folder); undefined when several items are moved. */
  folderId: UUID | null | undefined;
  /** Every folder of the list. */
  folders: Folder[];
  /** Label of the "no folder" choice. */
  topLabel?: string;
  reason?: (target: UUID | null) => string | null;
  onMove: (folderId: UUID | null) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation('library');
  const tree = useMemo(() => treeOrder(folders, i18n.language), [folders, i18n.language]);
  const choices = [{ id: null as UUID | null, name: topLabel ?? t('folders.unfiled'), depth: 0 }, ...tree.map((e) => ({ id: e.folder.id as UUID | null, name: e.folder.name, depth: e.depth }))];
  return (
    <Sheet open title={title} onClose={onClose}>
      <div className="kg-choices" role="radiogroup" aria-label={title}>
        {choices.map((c) => {
          const why = reason?.(c.id) ?? null;
          return (
            <button key={c.id ?? 'unfiled'} type="button" role="radio" aria-checked={folderId === c.id} className="kg-choice"
              style={{ paddingInlineStart: `calc(var(--kg-space-3) + ${c.depth * 16}px)` }}
              disabled={why !== null} onClick={() => onMove(c.id)}>
              <span>{c.name}</span>
              {why && <span className="kg-muted kg-choice__why">{why}</span>}
            </button>
          );
        })}
      </div>
      {folders.length === 0 && <p className="kg-muted">{t('folders.noneYet')}</p>}
    </Sheet>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2.2h8.4A1.5 1.5 0 0 1 21 8.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />
    </svg>
  );
}

/** "2 folders · 5 charts": what is directly in a folder. */
export function useFolderCount(itemCount: (count: number) => string) {
  const { t } = useTranslation('library');
  return (e: FolderEntry<Folder>) => (e.folders > 0 ? `${t('folders.subfolders', { count: e.folders })} · ${itemCount(e.count)}` : itemCount(e.count));
}

/** A folder in a list: tap opens it; hold or ⋯ shows its actions. */
export function FolderRow({ entry, countText, note, onOpen, onActions }: {
  entry: FolderEntry<Folder>; countText: string; note?: string | undefined; onOpen: () => void; onActions: () => void;
}) {
  const { t, i18n } = useTranslation('library');
  const press = useLongPress(onOpen, onActions);
  const name = entry.folder.name;
  return (
    <li className="kg-row-wrap">
      <button type="button" className="kg-row kg-row--press kg-chart-row" {...press}>
        <span className="kg-chart-row__thumb kg-folder-thumb"><FolderIcon /></span>
        <span className="kg-row__main">
          <span className="kg-row__title">{name}</span>
          <span className="kg-row__sub">{countText}</span>
          <span className="kg-row__sub">{t('charts.edited', { date: formatDateTime(entry.updatedAt, i18n.language) })}</span>
          {note && <span className="kg-row__sub">{note}</span>}
        </span>
      </button>
      <button type="button" className="kg-row__more-btn" onClick={onActions}
        aria-label={t('folders.more', { name })} title={t('folders.more', { name })}>⋯</button>
    </li>
  );
}

/**
 * Bar above an open folder (owner 2026-12-11). It stays at the top while the list
 * scrolls. Phone: a large "‹ Folder above" button and ⋯, then the folder name as a
 * big title. Wide screens (≥ 720 px): ‹ and the whole path "Charts › A › B", every
 * part clickable. Swiping the list to the right also goes back (useSwipeBack).
 */
export function FolderHead({ folder, folders, rootText, rootLabel, onBack, onGo, onActions }: {
  folder: Folder; folders: Folder[]; rootText: string; rootLabel: string;
  /** Up one level (the folder above, or null for the main list). */
  onBack: (parentId: UUID | null) => void;
  /** Jump to a folder further up the path. */
  onGo: (id: UUID | null) => void;
  onActions: () => void;
}) {
  const { t } = useTranslation('library');
  const path = folderPath(folders, folder.id);
  const parent = path.length > 1 ? path[path.length - 2]! : null;
  const backLabel = parent ? t('folders.backTo', { name: parent.name }) : rootLabel;
  return (
    <>
      <nav className="kg-folder-bar" aria-label={t('folders.pathLabel')}>
        <button type="button" className="kg-folder-bar__back" onClick={() => onBack(parent?.id ?? null)}
          aria-label={backLabel} title={backLabel}>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4"
            strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
          <span className="kg-folder-bar__back-text">{parent?.name ?? rootText}</span>
        </button>
        <ol className="kg-crumbs">
          <li><button type="button" className="kg-crumbs__link" onClick={() => onGo(null)}>{rootText}</button></li>
          {path.map((f) => (
            <li key={f.id}>
              <span className="kg-crumbs__sep" aria-hidden="true">›</span>
              {f.id === folder.id
                ? <span className="kg-crumbs__here" aria-current="page">{f.name}</span>
                : <button type="button" className="kg-crumbs__link" onClick={() => onGo(f.id)}>{f.name}</button>}
            </li>
          ))}
        </ol>
        <button type="button" className="kg-row__more-btn kg-folder-bar__more" onClick={onActions}
          aria-label={t('folders.more', { name: folder.name })} title={t('folders.more', { name: folder.name })}>⋯</button>
      </nav>
      <h2 className="kg-folder-title">{folder.name}</h2>
    </>
  );
}

/** "+ New folder" (in the open folder too, while it is less than 10 levels deep). */
export function NewFolderButton({ folders, openId, onClick }: { folders: Folder[]; openId: UUID | null; onClick: () => void }) {
  const { t } = useTranslation('library');
  if (!canAddFolderIn(folders, openId)) return <p className="kg-muted">{t('folders.maxDepth', { max: MAX_FOLDER_DEPTH })}</p>;
  return <button type="button" className="kg-btn" onClick={onClick}>+ {t('folders.newFolder')}</button>;
}

export type FolderDialog =
  | { kind: 'new' }
  | { kind: 'actions'; folder: Folder }
  | { kind: 'rename'; folder: Folder }
  | { kind: 'move'; folder: Folder }
  | { kind: 'delete'; folder: Folder }
  | null;

/** The folder sheets of a list: New, actions (Open / Rename / Move / Delete), rename, move, delete confirmation. */
export function FolderSheets({ dialog, setDialog, folders, openId, onOpen, deleteText, onCreate, onRename, onMove, onDelete }: {
  dialog: FolderDialog; setDialog: (d: FolderDialog) => void;
  /** Folders of this list only (all levels). */
  folders: Folder[];
  openId: UUID | null;
  onOpen: (id: UUID | null) => void;
  deleteText: string;
  /** A new folder goes into the open folder (null = main list). */
  onCreate: (name: string, parentId: UUID | null) => void;
  onRename: (id: UUID, name: string) => void;
  onMove: (id: UUID, parentId: UUID | null) => void;
  onDelete: (id: UUID) => void;
}) {
  const { t } = useTranslation('library');
  const { t: tc } = useTranslation('common');
  const siblingsOf = (f: Folder) => {
    const path = folderPath(folders, f.id);
    return childFolders(folders, path.length > 1 ? path[path.length - 2]!.id : null);
  };
  const moveReasons: Record<FolderMoveProblem, string> = {
    self: t('folders.moveSelf'), tooDeep: t('folders.moveTooDeep', { max: MAX_FOLDER_DEPTH }), taken: t('folders.moveTaken'),
  };
  return (
    <>
      <Sheet open={dialog?.kind === 'actions'} title={dialog?.kind === 'actions' ? dialog.folder.name : ''} onClose={() => setDialog(null)}>
        {dialog?.kind === 'actions' && (
          <div className="kg-actions">
            {openId !== dialog.folder.id && (
              <button type="button" className="kg-btn kg-btn--block" onClick={() => { setDialog(null); onOpen(dialog.folder.id); }}>
                {t('folders.open')}
              </button>
            )}
            <button type="button" className="kg-btn kg-btn--block" onClick={() => setDialog({ kind: 'rename', folder: dialog.folder })}>
              {t('folders.rename')}
            </button>
            <button type="button" className="kg-btn kg-btn--block" onClick={() => setDialog({ kind: 'move', folder: dialog.folder })}>
              {t('folders.move')}
            </button>
            <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain" onClick={() => setDialog({ kind: 'delete', folder: dialog.folder })}>
              {tc('action.delete')}
            </button>
          </div>
        )}
      </Sheet>
      {dialog?.kind === 'new' && (
        <FolderNameSheet folders={childFolders(folders, openId)} onClose={() => setDialog(null)}
          onSave={(name) => { setDialog(null); onCreate(name, openId); }} />
      )}
      {dialog?.kind === 'rename' && (
        <FolderNameSheet folders={siblingsOf(dialog.folder)} folder={dialog.folder} onClose={() => setDialog(null)}
          onSave={(name) => { setDialog(null); onRename(dialog.folder.id, name); }} />
      )}
      {dialog?.kind === 'move' && (
        <MoveToFolderSheet title={t('folders.moveTitle', { name: dialog.folder.name })} folders={folders}
          folderId={folderPath(folders, dialog.folder.id).at(-2)?.id ?? null} topLabel={t('folders.topLevel')}
          reason={(target) => {
            const problem = checkFolderMove(folders, dialog.folder.id, target);
            return problem ? moveReasons[problem] : null;
          }}
          onClose={() => setDialog(null)}
          onMove={(parentId) => { setDialog(null); onMove(dialog.folder.id, parentId); }} />
      )}
      <ConfirmDialog
        open={dialog?.kind === 'delete'} danger title={t('folders.deleteTitle', { name: dialog?.kind === 'delete' ? dialog.folder.name : '' })}
        confirmLabel={tc('action.delete')} onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (dialog?.kind !== 'delete') return;
          const id = dialog.folder.id;
          setDialog(null);
          // The open folder deleted: show the folder above (its contents move there).
          if (openId === id) onOpen(folderPath(folders, id).at(-2)?.id ?? null);
          onDelete(id);
        }}
      >
        <p>{deleteText}</p>
      </ConfirmDialog>
    </>
  );
}
