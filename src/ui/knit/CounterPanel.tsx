import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isFinished, nextRow, previousRow, totalRows } from '../../core/knit/tracker';
import type { KnitProject } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';

const MAX_NOTES = 5000;

interface Props {
  project: KnitProject;
  update: (change: (p: KnitProject) => KnitProject) => void;
}

/**
 * KNT-16: the main screen of a counter-only project. A large row counter with
 * − and +, the total when there is one, the project's yarns and gauge, and a
 * notes field (saved as you type, with the rest of the project). Jump to row,
 * the total and the stitch counter are in the gear settings.
 */
export function CounterPanel({ project, update }: Props) {
  const { t } = useTranslation('knit');
  const yarns = useLibrary((s) => s.yarns);
  const [notes, setNotes] = useState(project.notes ?? '');
  const total = totalRows(project);
  const finished = isFinished(project);
  const used = project.yarnIds.map((id) => yarns.find((y) => y.id === id)).filter((y) => y !== undefined);
  const g = project.gauge;

  const changeNotes = (text: string) => {
    const v = text.slice(0, MAX_NOTES);
    setNotes(v);
    update((p) => {
      if (v === '') { const q = { ...p }; delete q.notes; return q; }
      return { ...p, notes: v };
    });
  };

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
                <span key={y.id} className="kg-counterpanel__yarn">
                  <span className="kg-swatch kg-swatch--small" style={{ background: y.colorHex }} aria-hidden="true" />{y.name}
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

      <label className="kg-field kg-counterpanel__notes">
        <span className="kg-field__label">{t('counter.notes')}</span>
        <textarea className="kg-input" rows={4} value={notes} maxLength={MAX_NOTES} placeholder={t('counter.notesHint')}
          onChange={(e) => changeNotes(e.target.value)} />
      </label>
    </div>
  );
}
