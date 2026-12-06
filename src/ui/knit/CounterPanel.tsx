import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isFinished, nextRow, previousRow, totalRows } from '../../core/knit/tracker';
import type { KnitProject } from '../../core/model/types';
import { yarnColorLabel } from '../../core/library/yarns';
import { useLibrary } from '../../state/libraryStore';
import { Timeline, TimelineEditor, type TimelineEdit } from './TagsSheet';

interface Props {
  project: KnitProject;
  update: (change: (p: KnitProject) => KnitProject) => void;
}

/**
 * KNT-16: the main screen of a counter-only project. A large row counter with
 * − and +, the total when there is one, the project's yarns and gauge, and the
 * tags and notes sorted by row with one "+ Add" (owner 2026-12-06). Project
 * notes, jump to row, the total and the stitch counter are in the gear settings.
 */
export function CounterPanel({ project, update }: Props) {
  const { t } = useTranslation('knit');
  const yarns = useLibrary((s) => s.yarns);
  const [edit, setEdit] = useState<TimelineEdit>(null);
  const total = totalRows(project);
  const finished = isFinished(project);
  // The chosen colors of the project's yarns; without a choice (old data), every color of each yarn.
  const used = project.yarnIds.flatMap((id) => {
    const y = yarns.find((x) => x.id === id);
    if (!y) return [];
    const picked = project.yarnColorIds ? y.colors.filter((c) => project.yarnColorIds!.includes(c.id)) : y.colors;
    return (picked.length ? picked : y.colors).map((c) => ({ key: `${y.id}/${c.id}`, hex: c.hex, label: yarnColorLabel(y, c) }));
  });
  const g = project.gauge;

  return (
    <div className="kg-counterpanel">
      <div className="kg-counterpanel__main">
        <button type="button" className="kg-btn kg-counterpanel__btn" disabled={project.currentRow <= 1}
          onClick={() => update(previousRow)} aria-label={t('tracker.previous')} title={t('tracker.previous')}>−</button>
        <div className="kg-counterpanel__value" role="status">
          {finished ? <span className="kg-counterpanel__done">{t('tracker.finished')}</span> : (
            <>
              <span className="kg-counterpanel__label">{t('counter.row')}</span>
              <span className="kg-counterpanel__row">{project.currentRow}</span>
              {total !== null && <span className="kg-counterpanel__label">{t('counter.of', { total })}</span>}
            </>
          )}
        </div>
        <button type="button" className="kg-btn kg-btn--primary kg-counterpanel__btn" disabled={finished}
          onClick={() => update(nextRow)} aria-label={t('tracker.next')} title={t('tracker.next')}>+</button>
      </div>

      <dl className="kg-counterpanel__details">
        {used.length > 0 && (
          <>
            <dt>{t('counter.yarns')}</dt>
            <dd className="kg-counterpanel__yarns">
              {used.map((y) => (
                <span key={y.key} className="kg-counterpanel__yarn">
                  <span className="kg-swatch kg-swatch--small" style={{ background: y.hex }} aria-hidden="true" />{y.label}
                </span>
              ))}
            </dd>
          </>
        )}
        {g && (
          <>
            <dt>{t('counter.gauge')}</dt>
            <dd>{t('counter.gaugeText', { stitches: g.stitchesPer10cm, rows: g.rowsPer10cm })}{g.label ? ` · ${g.label}` : ''}</dd>
          </>
        )}
      </dl>

      <section className="kg-counterpanel__notes" aria-label={t('notes.title')}>
        <div className="kg-counterpanel__notes-head">
          <h2 className="kg-card__title">{t('notes.title')}</h2>
          <button type="button" className="kg-btn kg-btn--primary" onClick={() => setEdit({ kind: 'add' })}>+ {t('notes.add')}</button>
        </div>
        <Timeline project={project} update={update} onEdit={setEdit} />
      </section>
      <TimelineEditor project={project} update={update} edit={edit} onDone={() => setEdit(null)} />
    </div>
  );
}
