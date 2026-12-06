import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkFolderName } from '../../core/model/folders';
import type { Chart, Folder, UUID } from '../../core/model/types';
import { TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';

const MAX_FOLDER_NAME = 60;

/**
 * LIB-05: name a new folder or rename one. Names are case-sensitive and must be
 * unique (owner decision): an exact repeat is refused with the reason.
 */
export function FolderNameSheet({ folders, folder, onSave, onClose }: {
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
