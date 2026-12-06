import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Yarn } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { YarnForm } from './YarnForm';
import { weightLabel } from './weights';
import { YarnSwatches } from './YarnSwatches';

/** Yarn list (LIB-01). Tap a yarn to edit it. */
export function YarnsView() {
  const { t } = useTranslation('library');
  const yarns = useLibrary((s) => s.yarns);
  const [editing, setEditing] = useState<Yarn | 'new' | null>(null);
  const sorted = [...yarns].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section aria-label={t('page.yarns')}>
      <div className="kg-toolbar">
        <button type="button" className="kg-btn kg-btn--primary" onClick={() => setEditing('new')}>
          {t('yarns.add')}
        </button>
      </div>
      {sorted.length === 0 ? (
        <p className="kg-empty">{t('yarns.empty')}</p>
      ) : (
        <ul className="kg-list">
          {sorted.map((y) => (
            <li key={y.id}>
              <button type="button" className="kg-row" onClick={() => setEditing(y)}>
                <YarnSwatches yarn={y} />
                <span className="kg-row__main">
                  <span className="kg-row__title kg-selectable">{y.name}</span>
                  <span className="kg-row__sub">
                    {[
                      weightLabel(y.weight, t),
                      y.skeinLength !== undefined && y.skeinLengthUnit && y.skeinGrams !== undefined
                        ? t('yarns.skeinSummary', { length: y.skeinLength, unit: t(`yarns.skeinUnits.${y.skeinLengthUnit}`), grams: y.skeinGrams })
                        : null,
                      t('yarns.colorCount', { count: y.colors.length }),
                    ].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <YarnForm yarn={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </section>
  );
}
