import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../../../src/core/model/constants';
import { NO_STITCH, TRANSPARENT } from '../../../src/core/model/constants';
import { createCounterProject, createFolder, createGauge, createYarn, defaultSettings } from '../../../src/core/model/factories';
import type { Chart, KnitProject, PlacedChart } from '../../../src/core/model/types';
import {
  validateChart, validateFolder, validateGauge, validateKnitProject, validateSettings, validateYarn,
  type IssueCode,
} from '../../../src/core/model/validate';
import { exampleChart, ID, NOW } from '../../fixtures/example';

const codes = (issues: { path: string; code: IssueCode }[]) => issues.map((i) => `${i.path}:${i.code}`);

function simpleChart(): Chart {
  return {
    ...exampleChart(),
    type: 'simple',
    palette: [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#2F8FD8' }, { id: 5, hex: '#D96C4F' }],
  };
}

function object(over: Partial<PlacedChart> = {}): PlacedChart {
  return {
    id: ID.b, name: 'Motif', x: -1, y: 2, width: 2, height: 2,
    cells: Uint8Array.from([1, TRANSPARENT, 5, 0]), visible: true, locked: false, ...over,
  };
}

describe('validateChart', () => {
  it('accepts the Appendix A chart', () => {
    expect(validateChart(exampleChart())).toEqual([]);
  });

  it('rejects non-objects and missing fields', () => {
    expect(codes(validateChart(null))).toEqual([':notObject']);
    const { name: _name, ...noName } = exampleChart();
    expect(codes(validateChart(noName))).toEqual(['name:required']);
  });

  it('enforces the size limits (D-09)', () => {
    expect(codes(validateChart({ ...exampleChart(), width: 0 }))).toContain('width:range');
    expect(codes(validateChart({ ...exampleChart(), width: 501 }))).toContain('width:range');
    expect(codes(validateChart({ ...exampleChart(), height: 2001 }))).toContain('height:range');
    expect(codes(validateChart({ ...exampleChart(), width: 2.5 }))).toContain('width:integer');
  });

  it('checks the cell array length (plan §5.5)', () => {
    expect(codes(validateChart({ ...exampleChart(), cells: new Uint8Array(19) }))).toEqual(['cells:cellsLength']);
    expect(codes(validateChart({ ...exampleChart(), cells: [0, 1] }))).toEqual(['cells:type']);
  });

  it('only allows palette ids in cells', () => {
    const c = exampleChart();
    c.cells[7] = 9;
    expect(codes(validateChart(c))).toEqual(['cells.7:cellValue']);
  });

  it('allows NO_STITCH only in Simple charts (D-32)', () => {
    const dk = exampleChart();
    dk.cells[3] = NO_STITCH;
    expect(codes(validateChart(dk))).toEqual(['cells.3:cellValue']);
    const simple = simpleChart();
    simple.cells[3] = NO_STITCH;
    expect(validateChart(simple)).toEqual([]);
  });

  it('never allows TRANSPARENT in a chart\'s own cells', () => {
    const c = simpleChart();
    c.cells[0] = TRANSPARENT;
    expect(codes(validateChart(c))).toEqual(['cells.0:cellValue']);
  });

  describe('palette rules (plan §5.4)', () => {
    it('needs 2 to 64 colors', () => {
      expect(codes(validateChart({ ...simpleChart(), palette: [{ id: 0, hex: '#FFFFFF' }], cells: new Uint8Array(20) })))
        .toContain('palette:paletteSize');
      const many = Array.from({ length: 65 }, (_, i) => ({ id: i, hex: `#0000${i.toString(16).padStart(2, '0')}` }));
      expect(codes(validateChart({ ...simpleChart(), palette: many }))).toContain('palette:paletteSize');
    });

    it('needs exactly 2 colors for double knitting', () => {
      expect(codes(validateChart({ ...exampleChart(), palette: simpleChart().palette }))).toEqual(['palette:paletteDkSize']);
    });

    it('rejects duplicate ids and case-insensitively duplicate hex values', () => {
      const dupId = [{ id: 0, hex: '#FFFFFF' }, { id: 0, hex: '#000000' }];
      expect(codes(validateChart({ ...exampleChart(), palette: dupId }))).toContain('palette.1.id:paletteDuplicateId');
      const dupHex = [{ id: 0, hex: '#FFFFFF' }, { id: 1, hex: '#ffffff' }];
      expect(codes(validateChart({ ...exampleChart(), palette: dupHex }))).toEqual(['palette.1.hex:paletteDuplicateHex']);
    });

    it('rejects ids outside 0..63 and bad hex', () => {
      const bad = [{ id: 0, hex: '#FFFFFF' }, { id: 64, hex: 'blue' }];
      expect(codes(validateChart({ ...exampleChart(), palette: bad }))).toEqual(
        expect.arrayContaining(['palette.1.id:range', 'palette.1.hex:hex']),
      );
    });

    it('needs the background color to be in the palette', () => {
      expect(codes(validateChart({ ...exampleChart(), backgroundColorId: 7 }))).toContain('backgroundColorId:backgroundNotInPalette');
    });
  });

  it('checks the guide interval range 2..50', () => {
    expect(codes(validateChart({ ...exampleChart(), guideInterval: 1 }))).toEqual(['guideInterval:range']);
    expect(codes(validateChart({ ...exampleChart(), guideInterval: 51 }))).toEqual(['guideInterval:range']);
  });

  it('refuses a schema version newer than this app', () => {
    expect(codes(validateChart({ ...exampleChart(), schemaVersion: SCHEMA_VERSION + 1 }))).toEqual(['schemaVersion:range']);
  });

  it('checks the reference image', () => {
    const ok = { assetId: 'a'.repeat(64), pixelWidth: 40, pixelHeight: 30, x: 0, y: 0, scale: 1, opacity: 0.4, visible: true };
    expect(validateChart({ ...exampleChart(), referenceImage: ok })).toEqual([]);
    expect(codes(validateChart({ ...exampleChart(), referenceImage: { ...ok, opacity: 2, scale: 0 } }))).toEqual([
      'referenceImage.scale:range', 'referenceImage.opacity:range',
    ]);
  });

  describe('objects', () => {
    it('accepts palette ids and TRANSPARENT; may extend past the edge', () => {
      expect(validateChart({ ...simpleChart(), objects: [object()] })).toEqual([]);
    });

    it('never allows NO_STITCH inside objects (D-35)', () => {
      const bad = object({ cells: Uint8Array.from([1, NO_STITCH, 5, 0]) });
      expect(codes(validateChart({ ...simpleChart(), objects: [bad] }))).toEqual(['objects.0.cells.1:cellValue']);
    });

    it('rejects duplicate object ids and more than 200 objects', () => {
      expect(codes(validateChart({ ...simpleChart(), objects: [object(), object()] }))).toEqual(['objects.1.id:duplicateId']);
      const many = Array.from({ length: 201 }, (_, i) => object({ id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}` }));
      expect(codes(validateChart({ ...simpleChart(), objects: many }))).toEqual(['objects:tooManyObjects']);
    });

    it('checks object cell length', () => {
      expect(codes(validateChart({ ...simpleChart(), objects: [object({ width: 3 })] }))).toEqual(['objects.0.cells:cellsLength']);
    });
  });
});

describe('validateYarn / validateGauge / validateFolder', () => {
  const yarn = createYarn({ id: ID.a, now: NOW }, { name: 'Merino', weight: 'DK', colors: [{ id: ID.a, hex: '#2F8FD8' }] });
  const gauge = createGauge({ id: ID.b, now: NOW }, { stitchType: 'double-knitting', needleSize: '3.5 mm', stitchesPer10cm: 22, rowsPer10cm: 30 });

  it('accepts valid entities', () => {
    expect(validateYarn(yarn)).toEqual([]);
    expect(validateYarn({ ...yarn, colors: [{ id: ID.a, hex: '#2F8FD8', name: 'Sky' }], notes: 'soft' })).toEqual([]);
    expect(validateGauge(gauge)).toEqual([]);
    expect(validateGauge({ ...gauge, yarnId: ID.a })).toEqual([]);
    expect(validateFolder(createFolder({ id: ID.c, now: NOW }, 'Scarf'))).toEqual([]);
  });

  it('rejects bad values', () => {
    expect(codes(validateYarn({ ...yarn, name: '  ', colors: [{ id: ID.a, hex: '#12' }] }))).toEqual(['name:emptyName', 'colors.0.hex:hex']);
    expect(codes(validateYarn({ ...yarn, colors: [] }))).toEqual(['colors:type']);
    expect(codes(validateYarn({ ...yarn, colors: [{ id: ID.a, hex: '#000000' }, { id: ID.a, hex: '#FFFFFF' }] }))).toEqual(['colors.1.id:duplicateId']);
    expect(codes(validateGauge({ ...gauge, stitchesPer10cm: 0, stitchType: 'garter' }))).toEqual([
      'stitchType:enum', 'stitchesPer10cm:range',
    ]);
    expect(codes(validateGauge({ ...gauge, yarnId: 'x' }))).toEqual(['yarnId:uuid']);
    expect(codes(validateYarn({ ...yarn, updatedAt: 'yesterday' }))).toEqual(['updatedAt:date']);
  });
});

describe('validateKnitProject', () => {
  const counter = createCounterProject({ id: ID.a, now: NOW }, { name: 'Socks' });
  const c = exampleChart();
  const withChart: KnitProject = {
    ...counter,
    chart: {
      originChartId: c.id, type: c.type, width: c.width, height: c.height,
      palette: c.palette, backgroundColorId: c.backgroundColorId, gauge: c.gauge, cells: c.cells,
    },
    yarnIds: [ID.b],
    currentRow: 3,
    completedUnits: [0],
    stitchInRow: 2,
    tags: [{ id: ID.c, label: 'Cuff', fromRow: 1, toRow: 4 }],
    lastOpenedAt: NOW,
  };

  it('accepts counter-only and chart projects', () => {
    expect(validateKnitProject(counter)).toEqual([]);
    expect(validateKnitProject(withChart)).toEqual([]);
  });

  it('rejects bad progress and tags', () => {
    expect(codes(validateKnitProject({
      ...withChart, currentRow: 0, completedUnits: [1, 1, -1], unitSize: 1,
      tags: [{ id: ID.c, label: 'x', fromRow: 5, toRow: 2 }], viewMode: 'all',
    }))).toEqual([
      'unitSize:range', 'currentRow:range', 'completedUnits.1:duplicateId', 'completedUnits.2:range',
      'viewMode:enum', 'tags.0:tagRange',
    ]);
  });

  it('rejects a bad lastOpenedAt and TRANSPARENT in a snapshot', () => {
    const cells = c.cells.slice();
    cells[0] = TRANSPARENT;
    expect(codes(validateKnitProject({ ...withChart, lastOpenedAt: 'x', chart: { ...withChart.chart!, cells } })))
      .toEqual(['chart.cells.0:cellValue', 'lastOpenedAt:date']);
  });
});

describe('validateSettings', () => {
  it('accepts defaults (autoAdvance off)', () => {
    const s = defaultSettings('en');
    expect(validateSettings(s)).toEqual([]);
    expect(s.autoAdvance).toBe(false);
  });
  it('rejects bad values', () => {
    expect(codes(validateSettings({ ...defaultSettings('zh-CN'), autoAdvance: 'yes', language: 'fr' }))).toEqual([
      'language:enum', 'autoAdvance:type',
    ]);
  });
});
