// Appendix A of the plan: a 5 x 4 double-knitting chart, kept as a test fixture.
import { base64ToBytes } from '../../src/core/model/base64';
import type { Chart } from '../../src/core/model/types';
import raw from './example-chart.json';

export const exampleJson = raw;

/** Cells as listed in Appendix A, top row (y = 0) first. */
export const exampleRows = [
  [0, 0, 1, 0, 0],
  [0, 1, 1, 1, 0],
  [1, 1, 0, 1, 1],
  [0, 0, 0, 0, 0],
];

export function exampleChart(): Chart {
  const { cellsBase64, ...rest } = raw;
  return {
    ...rest,
    type: 'double-knitting',
    startSide: 'right',
    cells: base64ToBytes(cellsBase64),
  };
}

export const ID = {
  a: '11111111-1111-4111-8111-111111111111',
  b: '22222222-2222-4222-8222-222222222222',
  c: '33333333-3333-4333-8333-333333333333',
};
export const NOW = '2026-12-05T10:00:00.000Z';

/** Deterministic UUID v4-shaped ids for tests: uid(7) = "00000000-0000-4000-8000-000000000007". */
export function uid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

/** Timestamps a few minutes apart: at(0) < at(1) < ... */
export function at(minute: number): string {
  return new Date(Date.UTC(2026, 11, 5, 10, minute)).toISOString();
}
