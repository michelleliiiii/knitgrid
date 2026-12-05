// The one-tap "Merge" for a possible duplicate in the import report (plan §5.6 (c)):
// every reference to the dropped entity is moved to the kept one, then the
// dropped one is deleted. Pure: returns the records to write and the id to delete.

import { contentKey } from './fingerprint';
import { emptyRemap, rewriteChart, rewriteGauge, rewriteProject } from './references';
import type { Chart, Gauge, IsoDate, KnitProject, UUID } from '../model/types';

export interface MergeDuplicateResult {
  put: { gauge: Gauge[]; chart: Chart[]; project: KnitProject[] };
  deleteId: UUID;
}

/** Only yarns and projects get possible duplicates (A-07). */
export function mergeDuplicate(
  kind: 'yarn' | 'project',
  keepId: UUID,
  dropId: UUID,
  data: { gauges: Gauge[]; charts: Chart[]; projects: KnitProject[] },
  now: IsoDate,
): MergeDuplicateResult {
  if (keepId === dropId) throw new Error('Cannot merge an entity with itself');
  const result: MergeDuplicateResult = { put: { gauge: [], chart: [], project: [] }, deleteId: dropId };
  if (kind === 'project') return result; // nothing refers to projects

  const remap = emptyRemap();
  remap.yarn.set(dropId, keepId);
  const changed = <T extends { updatedAt: IsoDate }>(before: T, after: T): T | null =>
    contentKey(before) === contentKey(after) ? null : { ...after, updatedAt: now };

  for (const g of data.gauges) {
    const out = changed(g, rewriteGauge(g, remap));
    if (out) result.put.gauge.push(out);
  }
  for (const c of data.charts) {
    const out = changed(c, rewriteChart(c, remap));
    if (out) result.put.chart.push(out);
  }
  for (const p of data.projects) {
    const out = changed(p, rewriteProject(p, remap));
    if (out) result.put.project.push(out);
  }
  return result;
}
