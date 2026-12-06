import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { flatten } from '../../core/compose/flatten';
import { cellAspect, physicalSizeCm } from '../../core/gauge/aspect';
import type { Chart } from '../../core/model/types';
import { useSettings } from '../../state/settingsStore';
import { CellsThumb } from '../components/CellsThumb';
import { useLongPress } from '../components/useLongPress';
import { SelectMark } from './SelectBar';
import { formatDateTime, sizeIn } from '../format';

/** The two info lines of a chart: "Simple · 45 × 45 cells · 20.5 × 15 cm" and "Edited …". */
export function useChartInfo(): (c: Chart) => { sub: string; edited: string } {
  const { t, i18n } = useTranslation('library');
  const { t: tc } = useTranslation('common');
  const unit = useSettings((s) => s.settings?.lengthUnit ?? 'cm');
  const lang = i18n.language;
  return (c) => {
    const cm = physicalSizeCm(c.width, c.height, c.gauge);
    const { w, h } = sizeIn(cm.width, cm.height, unit, lang);
    const size = t('charts.size', { width: c.width, height: c.height, w, h, unit: tc(`unit.${unit}`) });
    return { sub: `${t(`charts.types.${c.type}`)} · ${size}`, edited: t('charts.edited', { date: formatDateTime(c.updatedAt, lang) }) };
  };
}

interface Props {
  chart: Chart;
  /** Tap: open the chart. */
  onOpen: () => void;
  /** Hold or ⋯: the chart's actions. Without it the row has no ⋯ button. */
  onActions?: () => void;
  /** Optional extra line, e.g. the folder in search results. */
  note?: string | undefined;
  /** Select mode (owner 2026-12-06): set = the row is a checkbox; a tap calls onOpen to toggle it. */
  selected?: boolean | undefined;
}

/**
 * One chart in a list (Library and Design's recent charts look the same, owner
 * 2026-12-06): thumbnail in true stitch proportions (LIB-03), name, type and
 * size, last edited. Tap opens; hold or ⋯ shows the actions.
 */
export function ChartRow({ chart, onOpen, onActions, note, selected }: Props) {
  const { t } = useTranslation('library');
  const info = useChartInfo()(chart);
  const selecting = selected !== undefined;
  const press = useLongPress(onOpen, selecting ? onOpen : onActions ?? onOpen);
  // LIB-03: the flattened chart (objects included) in its true cell shape.
  const cells = useMemo(() => flatten(chart), [chart]);
  return (
    <li className="kg-row-wrap">
      <button type="button" className="kg-row kg-row--press kg-chart-row" {...press}
        {...(selecting ? { role: 'checkbox', 'aria-checked': selected } : {})}>
        {selecting && <SelectMark on={selected} />}
        <span className="kg-chart-row__thumb">
          <CellsThumb width={chart.width} height={chart.height} cells={cells} palette={chart.palette} size={52} aspect={cellAspect(chart.gauge)} />
        </span>
        <span className="kg-row__main">
          <span className="kg-row__title">{chart.name || t('charts.untitled')}</span>
          <span className="kg-row__sub">{info.sub}</span>
          <span className="kg-row__sub">{info.edited}</span>
          {note && <span className="kg-row__sub">{note}</span>}
        </span>
      </button>
      {onActions && !selecting && (
        <button type="button" className="kg-row__more-btn" onClick={onActions}
          aria-label={t('charts.more', { name: chart.name })} title={t('charts.more', { name: chart.name })}>⋯</button>
      )}
    </li>
  );
}
