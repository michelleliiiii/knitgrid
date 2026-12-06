import { describe, expect, it } from 'vitest';
import { createCounterProject, createGauge, createYarn } from '../../../src/core/model/factories';
import type { KnitProject } from '../../../src/core/model/types';
import {
  contentKey, fingerprint, nearMatchKey, normalizeNeedleSize, sameContent,
} from '../../../src/core/importexport/fingerprint';
import { emptyRemap, rewriteChart, rewriteReferences } from '../../../src/core/importexport/references';
import { at, exampleChart, uid } from '../../fixtures/example';

const yarn = createYarn({ id: uid(1), now: at(0) }, { name: 'Merino Sky', weight: 'DK', colors: [{ id: uid(1), hex: '#2F8FD8' }] });

function chartProject(over: Partial<KnitProject> = {}): KnitProject {
  const c = exampleChart();
  return {
    ...createCounterProject({ id: uid(20), now: at(0) }, { name: 'Scarf' }),
    chart: { type: c.type, width: c.width, height: c.height, palette: c.palette, backgroundColorId: 0, gauge: c.gauge, cells: c.cells },
    ...over,
  };
}

describe('contentKey: all content (agreed §5.6 change)', () => {
  it('ignores id, createdAt, updatedAt and lastOpenedAt only', () => {
    const p = chartProject();
    expect(sameContent(p, { ...p, id: uid(99), createdAt: at(5), updatedAt: at(6), lastOpenedAt: at(7) })).toBe(true);
    expect(sameContent(p, { ...p, viewMode: 'whole' })).toBe(false);
    expect(sameContent(p, { ...p, notes: 'x' })).toBe(false);
    const c = exampleChart();
    expect(sameContent(c, { ...c, folderId: uid(3) })).toBe(false);
  });

  it('is stable regardless of key order', () => {
    const reordered = Object.fromEntries(Object.entries(yarn).reverse());
    expect(contentKey(reordered)).toBe(contentKey(yarn));
  });

  it('sees a single changed cell', () => {
    const c = exampleChart();
    const d = { ...c, cells: c.cells.slice() };
    d.cells[0] = 1;
    expect(sameContent(c, d)).toBe(false);
  });
});

describe('fingerprint: narrow, for different ids (plan §5.6 table)', () => {
  it('excludes ids, timestamps and other excluded fields', () => {
    expect(fingerprint('yarn', { ...yarn, id: uid(2), updatedAt: at(9), notes: 'soft', colors: [{ id: uid(7), hex: '#2F8FD8', name: 'Sky' }] }))
      .toBe(fingerprint('yarn', yarn));
  });

  it('normalizes yarn name case/space and hex case', () => {
    expect(fingerprint('yarn', { ...yarn, name: '  merino   SKY ', colors: [{ id: uid(8), hex: '#2f8fd8' }] })).toBe(fingerprint('yarn', yarn));
    expect(fingerprint('yarn', { ...yarn, weight: 'Worsted' })).not.toBe(fingerprint('yarn', yarn));
  });

  it('normalizes needle sizes', () => {
    expect(normalizeNeedleSize(' 3,5 MM')).toBe('3.5mm');
    const g = createGauge({ id: uid(5), now: at(0) }, { stitchType: 'stockinette', needleSize: '3.5 mm', stitchesPer10cm: 22, rowsPer10cm: 30 });
    expect(fingerprint('gauge', { ...g, needleSize: '3.5mm' })).toBe(fingerprint('gauge', g));
    expect(fingerprint('gauge', { ...g, rowsPer10cm: 31 })).not.toBe(fingerprint('gauge', g));
  });

  it('chart: includes the name (A-05) and cells; excludes folder, object names and opacity', () => {
    const c = exampleChart();
    const fp = fingerprint('chart', c);
    expect(fingerprint('chart', { ...c, name: 'Example motif copy' })).not.toBe(fp);
    expect(fingerprint('chart', { ...c, folderId: uid(3), derivedFromId: uid(4) })).toBe(fp);
    const withImage = { ...c, referenceImage: { assetId: 'a'.repeat(64), pixelWidth: 40, pixelHeight: 30, x: 0, y: 0, scale: 1, opacity: 0.4, visible: true } };
    expect(fingerprint('chart', { ...withImage, referenceImage: { ...withImage.referenceImage, opacity: 0.9, visible: false } }))
      .toBe(fingerprint('chart', withImage));
    expect(fingerprint('chart', { ...withImage, referenceImage: { ...withImage.referenceImage, x: 2 } }))
      .not.toBe(fingerprint('chart', withImage));
  });

  it('project: excludes viewMode (agreed change), lastOpenedAt, notes and tag ids', () => {
    const p = chartProject({ tags: [{ id: uid(30), label: 'Cuff', fromRow: 1, toRow: 4 }] });
    const fp = fingerprint('project', p);
    expect(fingerprint('project', {
      ...p, viewMode: 'whole', lastOpenedAt: at(9), notes: 'n', tags: [{ id: uid(31), label: 'Cuff', fromRow: 1, toRow: 4 }],
    })).toBe(fp);
    expect(fingerprint('project', { ...p, currentRow: 2 })).not.toBe(fp);
    expect(fingerprint('project', { ...p, completedUnits: [0] })).not.toBe(fp);
  });

  it('project: order of yarn ids and completed units does not matter', () => {
    const p = chartProject({ yarnIds: [uid(1), uid(2)], completedUnits: [0, 2] });
    expect(fingerprint('project', { ...p, yarnIds: [uid(2), uid(1)], completedUnits: [2, 0] })).toBe(fingerprint('project', p));
  });

  it('kinds never collide', () => {
    const f = { id: uid(1), createdAt: at(0), updatedAt: at(0), name: 'Merino Sky' };
    expect(fingerprint('folder', f)).not.toBe(fingerprint('yarn', { ...yarn }));
  });
});

describe('reference rewriting before hashing', () => {
  it('two charts linked to "the same" yarn compare equal once the yarn ids are merged', () => {
    const c = exampleChart();
    const a = { ...c, palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8', yarnId: uid(1) }] };
    const b = { ...c, id: uid(50), palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8', yarnId: uid(2) }] };
    expect(fingerprint('chart', b)).not.toBe(fingerprint('chart', a));
    const remap = emptyRemap();
    remap.yarn.set(uid(2), uid(1));
    expect(fingerprint('chart', rewriteChart(b, remap))).toBe(fingerprint('chart', a));
  });

  it('rewrites every reference kind and does not mutate', () => {
    const c = {
      ...exampleChart(), folderId: uid(3), derivedFromId: uid(4),
      gauge: { stitchesPer10cm: 22, rowsPer10cm: 30, sourceGaugeId: uid(5) },
    };
    const remap = emptyRemap();
    remap.folder.set(uid(3), uid(13));
    remap.chart.set(uid(4), uid(14));
    remap.gauge.set(uid(5), uid(15));
    const out = rewriteReferences('chart', c, remap);
    expect(out).toMatchObject({ folderId: uid(13), derivedFromId: uid(14), gauge: { sourceGaugeId: uid(15) } });
    expect(c.folderId).toBe(uid(3));

    const p = chartProject({ yarnIds: [uid(1), uid(2)], gaugeId: uid(5) });
    const r2 = emptyRemap();
    r2.yarn.set(uid(2), uid(1));
    r2.gauge.set(uid(5), uid(15));
    expect(rewriteReferences('project', p, r2)).toMatchObject({ yarnIds: [uid(1)], gaugeId: uid(15) });
  });
});

describe('nearMatchKey (A-07)', () => {
  it('yarns: same name and color', () => {
    expect(nearMatchKey('yarn', { ...yarn, weight: 'Worsted', id: uid(2) })).toBe(nearMatchKey('yarn', yarn));
  });
  it('projects: same name and same snapshot, any progress', () => {
    const p = chartProject();
    expect(nearMatchKey('project', { ...p, currentRow: 3 })).toBe(nearMatchKey('project', p));
    expect(nearMatchKey('project', { ...p, name: 'Other' })).not.toBe(nearMatchKey('project', p));
  });
  it('other kinds have none', () => {
    expect(nearMatchKey('chart', exampleChart())).toBeNull();
  });
});

describe('folder fingerprint (owner decision)', () => {
  const f = { id: uid(1), createdAt: at(0), updatedAt: at(0), name: 'Scarf' };
  it('is case-sensitive', () => {
    expect(fingerprint('folder', { ...f, name: 'scarf' })).not.toBe(fingerprint('folder', f));
  });
  it('matches exactly equal names, ignoring outer spaces', () => {
    expect(fingerprint('folder', { ...f, id: uid(2), name: ' Scarf ' })).toBe(fingerprint('folder', f));
  });
});
