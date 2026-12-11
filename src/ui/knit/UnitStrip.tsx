import { Fragment, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { rowStartSide } from '../../core/knit/coords';
import { pairRuns, type PairRun } from '../../core/knit/doubleSided';
import { colorRuns, firstOpenUnit, stripUnits, type ColorRun } from '../../core/knit/tracker';
import type { KnitProject } from '../../core/model/types';

/**
 * "□ 2 → ■ 3 → □ 3": color runs in knitting order (owner's picture, 2026-12-06),
 * laid out like the chart: a row knitted from the right reads right to left, arrows ←.
 */
function Runs({ runs, colors, fromRight }: { runs: ColorRun[]; colors: Map<number, string>; fromRight: boolean }) {
  const shown = fromRight ? [...runs].reverse() : runs;
  return (
    <span className="kg-runs">
      {shown.map((r, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="kg-runs__arrow" aria-hidden="true">{fromRight ? '←' : '→'}</span>}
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
 * Double-sided projects (owner 2026-12-11): stitch pairs as two-color swatches,
 * "AB × 2 ← BA × 1". Each swatch shows the pair as it lies in the chart: knitted
 * from the right, the first stitch of the pair is the right half.
 */
function Pairs({ runs, colors, fromRight }: { runs: PairRun[]; colors: Map<number, string>; fromRight: boolean }) {
  const shown = fromRight ? [...runs].reverse() : runs;
  const hex = (id: number) => colors.get(id) ?? '#ff00ff';
  return (
    <span className="kg-runs">
      {shown.map((r, i) => {
        const [left, right] = fromRight ? [r.second, r.first] : [r.first, r.second];
        return (
          <Fragment key={i}>
            {i > 0 && <span className="kg-runs__arrow" aria-hidden="true">{fromRight ? '←' : '→'}</span>}
            <span className="kg-runs__run">
              <span className="kg-runs__pair" aria-hidden="true">
                <span style={{ background: hex(left) }} /><span style={{ background: hex(right) }} />
              </span>
              <span className="kg-runs__count">{r.count}</span>
            </span>
          </Fragment>
        );
      })}
    </span>
  );
}

/**
 * The top strip (KNT-08, D-18, NS-09; owner's layout 2026-12-06): the current
 * row's real stitches in knitting order, written as color runs ("white 2 →
 * blue 3"). The strip runs in the knitting direction of the row (owner's review
 * 2026-12-06): from the right, unit 1 is the rightmost box and arrows point left.
 * With units on, one box per unit — tap to mark it done; with units off, the
 * whole row in one box. Centred; on narrow screens it scrolls and
 * keeps the first open unit in view. Flat double knitting shows even rows with
 * the colors reversed (stripUnits, owner 2026-12-11); a double-sided project
 * shows stitch pairs, a unit being unitSize pairs.
 */
export function UnitStrip({ project, onToggle }: { project: KnitProject; onToggle: (index: number) => void }) {
  const { t } = useTranslation('knit');
  const scroller = useRef<HTMLDivElement>(null);
  const colors = new Map((project.chart?.palette ?? []).map((p) => [p.id, p.hex]));
  const pairs = !!project.sides;
  const units = project.unitsOff ? [] : stripUnits(project);
  const done = new Set(project.completedUnits);
  const open = firstOpenUnit(project);
  const fromRight = rowStartSide(project.currentRow, project.construction, project.startSide) === 'right';
  const runsOf = (c: number[]) => (pairs
    ? <Pairs runs={pairRuns(c)} colors={colors} fromRight={fromRight} />
    : <Runs runs={colorRuns(c)} colors={colors} fromRight={fromRight} />);
  const shown = fromRight ? [...units].reverse() : units;

  const focus = open ?? units.length - 1;
  useEffect(() => {
    if (focus < 0) return;
    const box = scroller.current, el = box?.querySelector<HTMLElement>(`[data-unit="${focus}"]`);
    if (!box || !el || box.scrollWidth <= box.clientWidth) return;
    box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
  }, [focus, project.currentRow, fromRight]);

  if (project.unitsOff) {
    const row = stripUnits(project).flatMap((u) => u.colors);
    if (row.length === 0) return null;
    return (
      <div className="kg-units" ref={scroller}>
        <div className="kg-units__list">
          <div className="kg-unit kg-unit--row" aria-label={t('tracker.units', { row: project.currentRow })}>
            {runsOf(row)}
          </div>
        </div>
      </div>
    );
  }

  if (units.length === 0) return null;
  return (
    <div className="kg-units" ref={scroller}>
      <ol className="kg-units__list" aria-label={t('tracker.units', { row: project.currentRow })}>
        {shown.map((u) => {
          const isDone = done.has(u.index);
          return (
            <li key={u.index} data-unit={u.index}>
              <button type="button" className={`kg-unit${isDone ? ' kg-unit--done' : ''}${u.index === open ? ' kg-unit--current' : ''}`}
                aria-pressed={isDone} onClick={() => onToggle(u.index)}
                aria-label={t(isDone ? 'tracker.unitDone' : 'tracker.unit', { n: u.index + 1, count: u.xs.length })}>
                <span className="kg-unit__n">{isDone ? '✓' : u.index + 1}</span>
                {runsOf(u.colors)}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
