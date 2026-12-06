import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { addTag, checkTag, closeTag, deleteTag, MAX_TAG_LABEL, startTag, tagEnd, updateTag, type TagDraft } from '../../core/knit/tags';
import { isFinished, totalRows } from '../../core/knit/tracker';
import type { KnitProject, RowTag } from '../../core/model/types';
import { newId } from '../../state/ids';
import { ColorField, TextField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 5);
const DEFAULT_TAG_COLOR = '#E07A5F';

interface Props {
  project: KnitProject;
  update: (change: (p: KnitProject) => KnitProject) => void;
  onClose: () => void;
}

/** "Rows 5–9", "Row 5", "From row 5 (open)". */
export function useTagRange() {
  const { t } = useTranslation('knit');
  return (tag: RowTag, currentRow: number) => {
    if (tag.open) return t('tags.rangeOpen', { from: tag.fromRow, to: tagEnd(tag, currentRow) });
    return tag.fromRow === tag.toRow ? t('tags.rangeOne', { row: tag.fromRow }) : t('tags.range', { from: tag.fromRow, to: tag.toRow });
  };
}

/**
 * Row tags (KNT-17, D-23): the list (tags containing the current row are
 * highlighted), "Start a tag at row N" (open until closed), and a form to add
 * or edit a tag with a label, optional color and rows from–to.
 */
export function TagsSheet({ project, update, onClose }: Props) {
  const { t } = useTranslation('knit');
  const range = useTagRange();
  const [editing, setEditing] = useState<RowTag | 'new' | null>(null);
  const [quickLabel, setQuickLabel] = useState('');
  const row = project.currentRow;
  const finished = isFinished(project);
  const canStart = !finished && quickLabel.trim() !== '';

  const start = () => {
    if (!canStart) return;
    update((p) => startTag(p, newId(), quickLabel));
    setQuickLabel('');
  };

  if (editing) {
    return <TagForm project={project} tag={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
      onSave={(d) => {
        if (editing === 'new') update((p) => addTag(p, newId(), d));
        else update((p) => updateTag(p, editing.id, d));
        setEditing(null);
      }}
      onDelete={editing === 'new' ? null : () => { update((p) => deleteTag(p, editing.id)); setEditing(null); }} />;
  }

  return (
    <Sheet open title={t('tags.title')} onClose={onClose}>
      {!finished && (
        <fieldset className="kg-fieldset">
          <legend className="kg-field__label">{t('tags.startTitle', { row })}</legend>
          <div className="kg-inline-form">
            <TextField label={t('tags.label')} value={quickLabel} onChange={setQuickLabel} maxLength={MAX_TAG_LABEL} />
            <button type="button" className="kg-btn" disabled={!canStart} onClick={start}>{t('tags.start')}</button>
          </div>
          <p className="kg-field__hint">{t('tags.startHint')}</p>
        </fieldset>
      )}

      {project.tags.length === 0 ? <p className="kg-muted">{t('tags.empty')}</p> : (
        <ul className="kg-list kg-tags">
          {project.tags.map((tag) => {
            const here = tag.fromRow <= row && row <= tagEnd(tag, row);
            return (
              <li key={tag.id} className={`kg-tags__item${here ? ' kg-tags__item--here' : ''}`}>
                <button type="button" className="kg-row kg-tags__main" onClick={() => setEditing(tag)}
                  aria-label={t('tags.edit', { label: tag.label })}>
                  <span className="kg-swatch kg-swatch--small" style={{ background: tag.colorHex ?? 'var(--kg-accent)' }} aria-hidden="true" />
                  <span className="kg-row__main">
                    <span className="kg-row__title">{tag.label}</span>
                    <span className="kg-row__sub">{range(tag, row)}{here ? ` · ${t('tags.here')}` : ''}</span>
                  </span>
                </button>
                {tag.open && (
                  <button type="button" className="kg-btn" onClick={() => update((p) => closeTag(p, tag.id))}>
                    {t('tags.close', { row: Math.max(tag.fromRow, Math.min(row, totalRows(project) ?? row)) })}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <button type="button" className="kg-btn kg-btn--block" onClick={() => setEditing('new')}>{t('tags.add')}</button>
    </Sheet>
  );
}

function TagForm({ project, tag, onSave, onDelete, onClose }: {
  project: KnitProject; tag: RowTag | null; onSave: (d: TagDraft) => void; onDelete: (() => void) | null; onClose: () => void;
}) {
  const { t } = useTranslation('knit');
  const total = totalRows(project);
  const startRow = Math.min(project.currentRow, total ?? project.currentRow);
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
