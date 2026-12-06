import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { chartStats, roundedPercents } from '../../core/chart/stats';
import { flatten } from '../../core/compose/flatten';
import type { Chart } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { Sheet } from '../components/Sheet';
import { colorLabel } from './exportPng';
import { findYarnColor, yarnColorLabel } from '../../core/library/yarns';

/** ED-21: stitches per color of the flattened chart; missing stitches counted apart (NS-06). */
export function StatsSheet({ chart, onClose }: { chart: Chart; onClose: () => void }) {
  const { t } = useTranslation('design');
  const yarns = useLibrary((s) => s.yarns);
  const stats = useMemo(() => chartStats(flatten(chart)), [chart]);
  const pct = roundedPercents(stats.colors);
  const yarnName = (id: string, colorId?: string) => {
    const { yarn, color } = findYarnColor(yarns, id, colorId);
    return yarn ? yarnColorLabel(yarn, color) : undefined;
  };
  const hex = (id: number) => chart.palette.find((p) => p.id === id)?.hex ?? '#FF00FF';

  return (
    <Sheet open title={t('stats.title')} onClose={onClose}>
      <p className="kg-note">{t('stats.total', { count: stats.stitches, w: chart.width, h: chart.height })}</p>
      {stats.missing > 0 && <p className="kg-note">{t('stats.missing', { count: stats.missing })}</p>}
      <table className="kg-stats">
        <thead>
          <tr><th scope="col">{t('stats.color')}</th><th scope="col">{t('stats.stitches')}</th><th scope="col">{t('stats.share')}</th></tr>
        </thead>
        <tbody>
          {stats.colors.map((c, i) => (
            <tr key={c.colorId}>
              <th scope="row">
                <span className="kg-stats__color">
                  <span className="kg-swatch kg-swatch--small" style={{ background: hex(c.colorId) }} aria-hidden="true" />
                  {colorLabel(chart, c.colorId, yarnName)}
                </span>
              </th>
              <td>{c.count}</td>
              <td>{pct[i]} %</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="kg-muted">{t('stats.note')}</p>
    </Sheet>
  );
}
