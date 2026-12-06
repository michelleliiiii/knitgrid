import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { addRowNote, checkRowNote, deleteRowNote, MAX_ROW_NOTE, timeline, updateRowNote } from '../../core/knit/rowNotes';
import { addTag, checkTag, closeTag, deleteTag, MAX_TAG_LABEL, startTag, tagEnd, updateTag, type TagDraft } from '../../core/knit/tags';
import { isFinished, totalRows } from '../../core/knit/tracker';
import type { KnitProject, RowNote, RowTag } from '../../core/model/types';
import { newId } from '../../state/ids';
import { ColorField, Segmented, TextField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 5);
const DEFAULT_TAG_COLOR = '#E07A5F';

type Update = (change: (p: KnitProject) => KnitProject) => void;

/** What is being added or edited from the tags-and-notes list. */
export type TimelineEdit =
  | { kind: 'add' }
  | { kind: 'tag'; tag: RowTag | null }
  | { kind: 'note'; note: RowNote }
  | null;

/** "Rows 5–9", "Row 5", "From row 5 (open)". */
export function useTagRange() {
  const { t } = useTranslation('knit');
  return (tag: RowTag, currentRow: number) => {
    if (tag.open) return t('tags.rangeOpen', { from: tag.fromRow, to: tagEnd(tag, currentRow) });
    return tag.fromRow === tag.toRow ? t('tags.rangeOne', { row: tag.fromRow }) : t('tags.range', { from: tag.fromRow, to: tag.toRow });
  };
}

/** The last row a note or a new tag can use now: the current row, or the last row once finished. */
function workingRow(p: KnitProject): number {
  const total = totalRows(p);
  return total === null ? p.currentRow : Math.min(p.currentRow, total);
}

export const NoteIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 3h10l4 4v14H5z" /><path d="M9 11h6M9 15h6" />
  </svg>
);

/**
 * Tags and notes in one list sorted by row (owner 2026-12-06). Items on the
 * current row are highlighted; tap one to edit it; an open tag has "Close at row N".
 */
export function Timeline({ project, update, onEdit }: { project: KnitProject; update: Update; onEdit: (e: TimelineEdit) => void }) {
  const { t } = useTranslation('knit');
  const range = useTagRange();
  const row = project.currentRow;
  const items = timeline(project);
  if (items.length === 0) return <p className="kg-muted">{t('notes.empty')}</p>;
  return (
    <ul className="kg-list kg-tags">
      {items.map((item) => item.kind === 'tag' ? (
        <li key={item.tag.id} className={`kg-tags__item${item.here ? ' kg-tags__item--here' : ''}`}>
          <button type="button" className="kg-row kg-tags__main" onClick={() => onEdit({ kind: 'tag', tag: item.tag })}
            aria-label={t('tags.edit', { label: item.tag.label })}>
            <span className="kg-swatch kg-swatch--small" style={{ background: item.tag.colorHex ?? 'var(--kg-accent)' }} aria-hidden="true" />
            <span className="kg-row__main">
              <span className="kg-row__title">{item.tag.label}</span>
              <span className="kg-row__sub">{range(item.tag, row)}{item.here ? ` · ${t('tags.here')}` : ''}</span>
            </span>
          </button>
          {item.tag.open && (
            <button type="button" className="kg-btn" onClick={() => update((p) => closeTag(p, item.tag.id))}>
              {t('tags.close', { row: workingRow(project) < item.tag.fromRow ? item.tag.fromRow : workingRow(project) })}
            </button>
          )}
        </li>
      ) : (
        <li key={item.note.id} className={`kg-tags__item${item.here ? ' kg-tags__item--here' : ''}`}>
          <button type="button" className="kg-row kg-tags__main" onClick={() => onEdit({ kind: 'note', note: item.note })}
            aria-label={t('notes.edit', { row: item.note.row })}>
            <span className="kg-tags__icon"><NoteIcon /></span>
            <span className="kg-row__main">
              <span className="kg-row__title kg-tags__note">{item.note.text}</span>
              <span className="kg-row__sub">{t('tags.rangeOne', { row: item.note.row })}{item.here ? ` · ${t('tags.here')}` : ''}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The sheets behind the list: Add (note or tag at this row), edit a tag, edit a note. */
export function TimelineEditor({ project, update, edit, onDone }: { project: KnitProject; update: Update; edit: TimelineEdit; onDone: () => void }) {
  if (!edit) return null;
  if (edit.kind === 'add') return <AddSheet project={project} update={update} onClose={onDone} />;
  if (edit.kind === 'note') return <NoteForm project={project} note={edit.note} update={update} onClose={onDone} />;
  const tag = edit.tag;
  return (
    <TagForm project={project} tag={tag} onClose={onDone}
      onSave={(d) => { update((p) => (tag ? updateTag(p, tag.id, d) : addTag(p, newId(), d))); onDone(); }}
      onDelete={tag ? () => { update((p) => deleteTag(p, tag.id)); onDone(); } : null} />
  );
}

/**
 * Row tags and row notes (KNT-17, D-23; owner 2026-12-06): one "+ Add" for a
 * note at this row or a tag from this row, the list sorted by row, and a form
 * for a tag with chosen rows.
 */
export function TagsSheet({ project, update, onClose }: { project: KnitProject; update: Update; onClose: () => void }) {
  const { t } = useTranslation('knit');
  const [edit, setEdit] = useState<TimelineEdit>(null);
  if (edit) return <TimelineEditor project={project} update={update} edit={edit} onDone={() => setEdit(null)} />;
  return (
    <Sheet open title={t('notes.title')} onClose={onClose}>
      <button type="button" className="kg-btn kg-btn--primary kg-btn--block kg-notes-add" onClick={() => setEdit({ kind: 'add' })}>
        + {t('notes.add')}
      </button>
      <Timeline project={project} update={update} onEdit={setEdit} />
      <button type="button" className="kg-btn kg-btn--block" onClick={() => setEdit({ kind: 'tag', tag: null })}>{t('tags.add')}</button>
    </Sheet>
  );
}

/** "+ Add": type the text, then choose Note at this row or Tag from this row (open until closed). */
function AddSheet({ project, update, onClose }: { project: KnitProject; update: Update; onClose: () => void }) {
  const { t } = useTranslation('knit');
  const finished = isFinished(project);
  const row = workingRow(project);
  const [kind, setKind] = useState<'note' | 'tag'>('note');
  const [text, setText] = useState('');
  const isTag = kind === 'tag' && !finished;
  const tooLong = isTag && text.trim().length > MAX_TAG_LABEL;
  const empty = text.trim() === '';

  const save = () => {
    if (empty || tooLong) return;
    update((p) => (isTag ? startTag(p, newId(), text) : addRowNote(p, newId(), row, text)));
    onClose();
  };

  return (
    <Sheet open title={t('notes.addTitle')} onClose={onClose} onSubmit={save} submitDisabled={empty || tooLong}>
      {!finished && (
        <Segmented label={t('notes.kind')} hideLabel value={kind} onChange={setKind}
          options={[{ value: 'note', label: t('notes.kindNote', { row }) }, { value: 'tag', label: t('notes.kindTag', { row }) }]} />
      )}
      {isTag ? (
        <TextField label={t('tags.label')} value={text} onChange={setText} maxLength={MAX_TAG_LABEL} autoFocus
          hint={t('tags.startHint')} error={tooLong ? t('tags.error.label') : null} />
      ) : (
        <TextField label={t('notes.text')} value={text} onChange={setText} multiline maxLength={MAX_ROW_NOTE} autoFocus
          placeholder={t('notes.placeholder')} hint={t('notes.noteHint', { row })} />
      )}
    </Sheet>
  );
}

function NoteForm({ project, note, update, onClose }: { project: KnitProject; note: RowNote; update: Update; onClose: () => void }) {
  const { t } = useTranslation('knit');
  const [text, setText] = useState(note.text);
  const [row, setRow] = useState(String(note.row));
  const problem = row === '' ? 'row' : checkRowNote(project, Number(row), text);
  const max = totalRows(project);
  return (
    <Sheet open title={t('notes.editTitle')} onClose={onClose} submitDisabled={!!problem}
      onSubmit={() => { if (!problem) { update((p) => updateRowNote(p, note.id, Number(row), text)); onClose(); } }}>
      <TextField label={t('notes.text')} value={text} onChange={setText} multiline maxLength={MAX_ROW_NOTE} />
      <TextField label={t('notes.row')} value={row} onChange={setRow} normalize={digits} inputMode="decimal" maxLength={5}
        error={problem === 'row' ? (max === null ? t('notes.rowError') : t('tags.error.range', { max })) : null} />
      <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain"
        onClick={() => { update((p) => deleteRowNote(p, note.id)); onClose(); }}>{t('notes.delete')}</button>
    </Sheet>
  );
}

function TagForm({ project, tag, onSave, onDelete, onClose }: {
  project: KnitProject; tag: RowTag | null; onSave: (d: TagDraft) => void; onDelete: (() => void) | null; onClose: () => void;
}) {
  const { t } = useTranslation('knit');
  const total = totalRows(project);
  const startRow = workingRow(project);
  const [label, setLabel] = useState(tag?.label ?? '');
  const [colored, setColored] = useState(tag?.colorHex !== undefined);
  const [color, setColor] = useState(tag?.colorHex ?? DEFAULT_TAG_COLOR);
  const [from, setFrom] = useState(String(tag?.fromRow ?? startRow));
  const [to, setTo] = useState(String(tag?.toRow ?? startRow));
  const open = !!tag?.open;

  const draft: TagDraft = {
    label, fromRow: Number(from), toRow: open ? Number(from) : Number(to),
    ...(colored ? { colorHex: color } : {}),
  };
  const problem = from === '' || (!open && to === '') ? 'range' : checkTag(project, draft);
  const error = (p: string) => (problem === p ? t(`tags.error.${p}`, { max: total ?? 0 }) : null);

  return (
    <Sheet open title={tag ? t('tags.editTitle') : t('tags.addTitle')} onClose={onClose}
      onSubmit={() => { if (!problem) onSave(draft); }} submitDisabled={!!problem}>
      <TextField label={t('tags.label')} value={label} onChange={setLabel} maxLength={MAX_TAG_LABEL} autoFocus={!tag}
        error={label !== '' ? error('label') : null} />
      <Toggle label={t('tags.colored')} checked={colored} onChange={setColored} />
      {colored && <ColorField label={t('tags.color')} pickLabel={t('tags.pickColor')} value={color} onChange={setColor} error={error('color')} />}
      <div className="kg-inline-form">
        <TextField label={t('tags.from')} value={from} onChange={setFrom} normalize={digits} inputMode="decimal" maxLength={5} />
        {!open && <TextField label={t('tags.to')} value={to} onChange={setTo} normalize={digits} inputMode="decimal" maxLength={5} />}
      </div>
      {error('range') && <p className="kg-field__error" role="alert">{error('range')}</p>}
      {open && <p className="kg-field__hint">{t('tags.openHint')}</p>}
      {onDelete && (
        <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain" onClick={onDelete}>{t('tags.delete')}</button>
      )}
    </Sheet>
  );
}
