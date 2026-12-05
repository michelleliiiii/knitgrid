import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cellAspect } from '../../core/gauge/aspect';
import type { Gauge } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { formatNumber } from '../format';
import { CellShape } from './CellShape';
import { GaugeForm } from './GaugeForm';

/** Gauge list (LIB-02). */
export function GaugesView() {
  const { t, i18n } = useTranslation('library');
  const { gauges, yarns } = useLibrary();
  const [editing, setEditing] = useState<Gauge | 'new' | null>(null);
  const lang = i18n.language;
  const sorted = [...gauges].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  return (
    <section aria-label={t('page.gauges')}>
      <div className="kg-toolbar">
        <button type="button" className="kg-btn kg-btn--primary" onClick={() => setEditing('new')}>
          {t('gauges.add')}
        </button>
      </div>
      {sorted.length === 0 ? (
        <p className="kg-empty">{t('gauges.empty')}</p>
      ) : (
        <ul className="kg-list">
          {sorted.map((g) => {
            const yarn = g.yarnId ? yarns.find((y) => y.id === g.yarnId) : undefined;
            const type = g.stitchType === 'other' && g.stitchTypeLabel ? g.stitchTypeLabel : t(`gauges.types.${g.stitchType}`);
            const counts = t(g.stitchType === 'double-knitting' ? 'gauges.summaryPairs' : 'gauges.summary', {
              stitches: formatNumber(g.stitchesPer10cm, lang), rows: formatNumber(g.rowsPer10cm, lang),
            });
            return (
              <li key={g.id}>
                <button type="button" className="kg-row" onClick={() => setEditing(g)}>
                  <CellShape aspect={cellAspect(g)} />
                  <span className="kg-row__main">
                    <span className="kg-row__title">{counts}</span>
                    <span className="kg-row__sub">
                      {[type, g.needleSize, yarn?.name].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {yarn && <span className="kg-swatch kg-swatch--small" style={{ background: yarn.colorHex }} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <GaugeForm gauge={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
