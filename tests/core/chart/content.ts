import { contentOf, type ChartContent } from '../../../src/core/chart/edits';
import type { Chart } from '../../../src/core/model/types';
import { validateChart } from '../../../src/core/model/validate';
import { exampleChart } from '../../fixtures/example';
import { cellsFrom } from './draw';

/** A Simple chart from digit rows; palette ids 0 (background), 1, 2, 3. */
export function simple(rows: string[]): ChartContent {
  return {
    ...contentOf(exampleChart()),
    type: 'simple',
    width: rows[0]!.length,
    height: rows.length,
    cells: cellsFrom(rows),
    palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8' }, { id: 2, hex: '#D96C4F' }, { id: 3, hex: '#000000' }],
    backgroundColorId: 0,
  };
}

/** The content as a full chart, checked with the validator. */
export function asChart(c: ChartContent): Chart {
  return { ...exampleChart(), ...c };
}

export function valid(c: ChartContent): string[] {
  return validateChart(asChart(c)).map((i) => `${i.path}:${i.code}`);
}
