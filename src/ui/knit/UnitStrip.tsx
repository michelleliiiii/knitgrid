import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { rowStartSide } from '../../core/knit/coords';
import { firstOpenUnit, rowUnits } from '../../core/knit/tracker';
import type { KnitProject } from '../../core/model/types';

/**
 * Unit strip (KNT-08, D-18, NS-09): the current row's real stitches in groups
 * of unitSize. Unit 1 is where the row starts, so the strip runs the same way
 * as the chart (right to left when the row starts on the right) and each unit
 * shows its cells as on the chart. Tap a unit to mark it done; the first unit
 * not done is kept in view.
 */
export function UnitStrip({ project, onToggle }: { project: KnitProject; onToggle: (index: number) => void }) {
  const { t } = useTranslation('knit');
  const strip = useRef<HTMLOListElement>(null);
  const units = rowUnits(project);
  const done = new Set(project.completedUnits);
  const open = firstOpenUnit(project);
  const colors = new Map((project.chart?.palette ?? []).map((p) => [p.id, p.hex]));
  const fromRight = rowStartSide(project.currentRow, project.construction, project.startSide) === 'right';

  // Keep the first open unit (or the last one) in view.
  const focus = open ?? units.length - 1;
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>(`[data-unit="${focus}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [focus, project.currentRow]);

  if (units.length === 0) return null;
  return (
    <ol ref={strip} className={`kg-units${fromRight ? ' kg-units--rtl' : ''}`} aria-label={t('tracker.units', { row: project.currentRow })}>
      {units.map((u) => {
        const isDone = done.has(u.index);
        // Cells in chart order (left to right), whichever way the row is knitted.
        const order = u.xs.map((x, i) => ({ x, c: u.colors[i]! })).sort((a, b) => a.x - b.x);
        return (
          <li key={u.index} data-unit={u.index}>
            <button type="button" className={`kg-unit${isDone ? ' kg-unit--done' : ''}${u.index === open ? ' kg-unit--current' : ''}`}
              aria-pressed={isDone} onClick={() => onToggle(u.index)}
              aria-label={t(isDone ? 'tracker.unitDone' : 'tracker.unit', { n: u.index + 1, count: u.xs.length })}>
              <span className="kg-unit__n">{isDone ? '✓' : u.index + 1}</span>
              <span className="kg-unit__cells" aria-hidden="true">
                {order.map(({ x, c }) => <span key={x} className="kg-unit__cell" style={{ background: colors.get(c) ?? '#ff00ff' }} />)}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
