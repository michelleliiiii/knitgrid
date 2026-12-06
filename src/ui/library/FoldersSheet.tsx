import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkFolderName } from '../../core/model/folders';
import type { Chart, Folder, UUID } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';

const MAX_FOLDER_NAME = 60;

/**
 * LIB-05: folders, one level. Create, rename and delete (its charts go back to
 * Unfiled). Names are case-sensitive and must be unique (owner decision):
 * an exact repeat is refused with the reason.
 */
export function FoldersSheet({ folders, onClose }: { folders: Folder[]; onClose: () => void }) {
  const { t } = useTranslation('library');
  const { t: tc } = useTranslation('common');
  const { charts, createFolder, renameFolder, deleteFolder } = useLibrary();
  const toast = useToast((s) => s.show);
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<{ id: UUID; name: string } | null>(null);
  const [deleting, setDeleting] = useState<Folder | null>(null);

  const problem = (name: string, exceptId?: UUID) => {
    const p = checkFolderName(name, folders, exceptId);
    return p === 'taken' ? t('folders.taken', { name: name.trim() }) : null;
  };
  const createError = newName.trim() ? problem(newName) : null;
  const editError = editing && editing.name.trim() ? problem(editing.name, editing.id) : null;

  const run = async (action: () => Promise<unknown>) => {
    try { await action(); } catch (e) { console.error(e); toast(tc('errors.saveFailed'), 'error'); }
  };

  return (
    <>
      <Sheet open title={t('folders.title')} onClose={onClose}>
        <div className="kg-inline-form">
          <TextField label={t('folders.newName')} value={newName} onChange={setNewName} maxLength={MAX_FOLDER_NAME} error={createError} />
          <button type="button" className="kg-btn kg-btn--primary" disabled={!newName.trim() || !!createError}
            onClick={() => void run(async () => { await createFolder(newName); setNewName(''); })}>
            {t('folders.create')}
          </button>
        </div>

        {folders.length === 0 ? <p className="kg-muted">{t('folders.empty')}</p> : (
          <ul className="kg-list">
            {folders.map((f) => {
              const count = charts.filter((c) => c.folderId === f.id).length;
              if (editing?.id === f.id) {
                return (
                  <li key={f.id} className="kg-folder-edit">
                    <TextField label={t('folders.rename')} value={editing.name} onChange={(name) => setEditing({ id: f.id, name })}
                      maxLength={MAX_FOLDER_NAME} autoFocus error={editError} />
                    <div className="kg-actions kg-actions--row">
                      <button type="button" className="kg-btn kg-btn--primary" disabled={!editing.name.trim() || !!editError}
                        onClick={() => void run(async () => { await renameFolder(f.id, editing.name); setEditing(null); })}>
                        {tc('action.save')}
                      </button>
                      <button type="button" className="kg-btn" onClick={() => setEditing(null)}>{tc('action.cancel')}</button>
                    </div>
                  </li>
                );
              }
              return (
                <li key={f.id} className="kg-row-wrap">
                  <span className="kg-row">
                    <span className="kg-row__main">
                      <span className="kg-row__title">{f.name}</span>
                      <span className="kg-row__sub">{t('folders.count', { count })}</span>
                    </span>
                  </span>
                  <button type="button" className="kg-btn" onClick={() => setEditing({ id: f.id, name: f.name })}>{t('folders.rename')}</button>
                  <button type="button" className="kg-btn kg-btn--danger-plain" onClick={() => setDeleting(f)}>{tc('action.delete')}</button>
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>
      <ConfirmDialog open={!!deleting} danger title={t('folders.deleteTitle', { name: deleting?.name ?? '' })}
        confirmLabel={tc('action.delete')} onCancel={() => setDeleting(null)}
        onConfirm={() => { const f = deleting; setDeleting(null); if (f) void run(() => deleteFolder(f.id)); }}>
        <p>{t('folders.deleteText')}</p>
      </ConfirmDialog>
    </>
  );
}

/** LIB-05: "Move to folder" for one chart. */
export function MoveToFolderSheet({ chart, folders, onMove, onClose }: {
  chart: Chart; folders: Folder[]; onMove: (folderId: UUID | null) => void; onClose: () => void;
}) {
  const { t } = useTranslation('library');
  const choices: { id: UUID | null; name: string }[] = [{ id: null, name: t('folders.unfiled') }, ...folders.map((f) => ({ id: f.id, name: f.name }))];
  return (
    <Sheet open title={t('folders.moveTitle', { name: chart.name })} onClose={onClose}>
      <div className="kg-choices" role="radiogroup" aria-label={t('folders.moveTitle', { name: chart.name })}>
        {choices.map((c) => (
          <button key={c.id ?? 'unfiled'} type="button" role="radio" aria-checked={chart.folderId === c.id} className="kg-choice"
            onClick={() => onMove(c.id)}>
            <span>{c.name}</span>
          </button>
        ))}
      </div>
      {folders.length === 0 && <p className="kg-muted">{t('folders.noneYet')}</p>}
    </Sheet>
  );
}
