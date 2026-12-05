// A paint stroke: finger down to finger up is one undo step (plan §4.7).
// The builder paints into its own copy of the cells so the screen can show the
// stroke live; finish() turns it into a cells edit. Nothing is committed if the
// stroke is cancelled (a second finger touched down, plan §7.4).

import type { CellDiff } from './edits';
import { brushCells, cellIndex, inBounds, lineCells, type Point, type Size } from './geometry';

export class StrokeBuilder {
  /** Working cells with the stroke so far (a copy; the chart is untouched). */
  readonly cells: Uint8Array;
  private readonly original: Map<number, number> = new Map();
  private last: Point | null = null;

  constructor(
    private readonly size: Size,
    source: Uint8Array,
    private readonly value: number,
    private readonly brush = 1,
    /** Extra positions to paint for each painted cell (mirror drawing, ED-08). */
    private readonly expand: (p: Point) => Point[] = (p) => [p],
  ) {
    this.cells = source.slice();
  }

  /** Paints at p, joining it to the previous point with a line so there are no gaps. */
  moveTo(p: Point): number[] {
    const path = this.last ? lineCells(this.last, p) : [p];
    this.last = p;
    const changed: number[] = [];
    for (const q of path) {
      for (const b of brushCells(q, this.brush)) {
        for (const m of this.expand(b)) {
          if (!inBounds(this.size, m.x, m.y)) continue;
          const i = cellIndex(this.size, m.x, m.y);
          if (this.cells[i] === this.value) continue;
          if (!this.original.has(i)) this.original.set(i, this.cells[i]!);
          this.cells[i] = this.value;
          changed.push(i);
        }
      }
    }
    return changed;
  }

  /** The stroke as a diff (only cells whose final value differs from the start). */
  finish(): CellDiff {
    const idx: number[] = [];
    const before: number[] = [];
    const after: number[] = [];
    for (const [i, old] of [...this.original].sort((a, b) => a[0] - b[0])) {
      if (this.cells[i] !== old) { idx.push(i); before.push(old); after.push(this.cells[i]!); }
    }
    return { indices: Uint32Array.from(idx), before: Uint8Array.from(before), after: Uint8Array.from(after) };
  }
}
