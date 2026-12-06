import { Fragment, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { colorRuns, firstOpenUnit, rowRuns, rowUnits, type ColorRun } from '../../core/knit/tracker';
import type { KnitProject } from '../../core/model/types';

/** "□ 2 → ■ 3 → □ 3": color runs in knitting order (owner's picture, 2026-12-06). */
function Runs({ runs, colors }: { runs: ColorRun[]; colors: Map<number, string> }) {
  return (
    <span className="kg-runs">
      {runs.map((r, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="kg-runs__arrow" aria-hidden="true">→</span>}
          <span className="kg-runs__run">
            <span className="kg-runs__swatch" style={{ background: colors.get(r.color) ?? '#ff00ff' }} aria-hidden="true" />
            <span className="kg-runs__count">{r.count}</span>
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/**
 * The top strip (KNT-08, D-18, NS-09; owner's layout 2026-12-06): the current
 * row's real stitches in knitting order, written as color runs ("white 2 →
 * blue 3"). With units on, one box per unit — tap to mark it done; with units
 * off, the whole row in one box. Centred; on narrow screens it scrolls and
 * keeps the first open unit in view.
 */
export function UnitStrip({ project, onToggle }: { project: KnitProject; onToggle: (index: number) => void }) {
  const { t } = useTranslation('knit');
  const scroller = useRef<HTMLDivElement>(null);
  const colors = new Map((project.chart?.palette ?? []).map((p) => [p.id, p.hex]));
  const units = project.unitsOff ? [] : rowUnits(project);
  const done = new Set(project.completedUnits);
  const open = firstOpenUnit(project);

  const focus = open ?? units.length - 1;
  useEffect(() => {
    if (focus < 0) return;
    const box = scroller.current, el = box?.querySelector<HTMLElement>(`[data-unit="${focus}"]`);
    if (!box || !el || box.scrollWidth <= box.clientWidth) return;
    box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
  }, [focus, project.currentRow]);

  if (project.unitsOff) {
    const runs = rowRuns(project);
    if (runs.length === 0) return null;
    return (
      <div className="kg-units" ref={scroller}>
        <div className="kg-units__list">
          <div className="kg-unit kg-unit--row" aria-label={t('tracker.units', { row: project.currentRow })}>
            <Runs runs={runs} colors={colors} />
          </div>
        </div>
      </div>
    );
  }

  if (units.length === 0) return null;
  return (
    <div className="kg-units" ref={scroller}>
      <ol className="kg-units__list" aria-label={t('tracker.units', { row: project.currentRow })}>
        {units.map((u) => {
          const isDone = done.has(u.index);
          return (
            <li key={u.index} data-unit={u.index}>
              <button type="button" className={`kg-unit${isDone ? ' kg-unit--done' : ''}${u.index === open ? ' kg-unit--current' : ''}`}
                aria-pressed={isDone} onClick={() => onToggle(u.index)}
                aria-label={t(isDone ? 'tracker.unitDone' : 'tracker.unit', { n: u.index + 1, count: u.xs.length })}>
                <span className="kg-unit__n">{isDone ? '✓' : u.index + 1}</span>
                <Runs runs={colorRuns(u.colors)} colors={colors} />
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
