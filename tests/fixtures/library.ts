// A small but complete library used by backup tests: every entity kind, with
// references between them, an object on a chart, a reference image and a project.
import { sha256Hex } from '../../src/core/importexport/sha256';
import type { BackupData } from '../../src/core/importexport/backupFormat';
import { NO_STITCH, SCHEMA_VERSION, TRANSPARENT } from '../../src/core/model/constants';
import { at, exampleChart, uid } from './example';

export function sampleLibrary(): BackupData {
  const imageBytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  const assetId = sha256Hex(imageBytes);
  // Appendix A is a schema-1 file; the library holds current data.
  const base = { ...exampleChart(), schemaVersion: SCHEMA_VERSION };
  const shaped = {
    ...base,
    id: uid(31),
    name: 'Shaped',
    type: 'simple' as const,
    folderId: uid(20),
    cells: base.cells.map((v, i) => (i === 0 ? NO_STITCH : v)),
  };
  return {
    yarns: [
      { id: uid(1), createdAt: at(0), updatedAt: at(0), name: 'Merino White', weight: 'DK', colors: [{ id: uid(1), hex: '#FFFFFF' }] },
      { id: uid(2), createdAt: at(0), updatedAt: at(0), name: 'Merino Blue', weight: 'DK', colors: [{ id: uid(2), hex: '#2F8FD8' }], notes: '毛线' },
      { id: uid(3), createdAt: at(0), updatedAt: at(0), name: 'Unused', weight: 'Fingering', colors: [{ id: uid(3), hex: '#000000' }] },
    ],
    gauges: [{
      id: uid(10), createdAt: at(0), updatedAt: at(0), yarnId: uid(2), stitchType: 'double-knitting',
      needleSize: '3.5 mm', stitchesPer10cm: 22, rowsPer10cm: 30,
    }],
    folders: [{ id: uid(20), createdAt: at(0), updatedAt: at(0), name: 'Scarf' }],
    charts: [
      {
        ...base,
        id: uid(30),
        palette: [{ id: 0, hex: '#FFFFFF', yarnId: uid(1), yarnColorId: uid(1) }, { id: 1, hex: '#2F8FD8', yarnId: uid(2), yarnColorId: uid(2) }],
        gauge: { stitchesPer10cm: 22, rowsPer10cm: 30, sourceGaugeId: uid(10) },
        referenceImage: { assetId, pixelWidth: 4, pixelHeight: 3, x: 1, y: 1, scale: 0.5, opacity: 0.4, visible: true },
        objects: [{
          id: uid(32), name: 'Dot', x: 3, y: -1, width: 2, height: 2,
          cells: Uint8Array.from([1, TRANSPARENT, TRANSPARENT, 1]), visible: true, locked: false, sourceChartId: uid(31),
        }],
      },
      shaped,
    ],
    projects: [{
      id: uid(40), createdAt: at(0), updatedAt: at(1), name: 'Scarf project',
      chart: {
        originChartId: uid(30), type: base.type, width: base.width, height: base.height,
        palette: base.palette, backgroundColorId: 0, gauge: base.gauge, cells: base.cells,
      },
      yarnIds: [uid(1), uid(2)], gaugeId: uid(10), construction: 'flat', startSide: 'right', unitSize: 5,
      currentRow: 3, completedUnits: [0], stitchInRow: null, viewMode: 'working',
      tags: [{ id: uid(41), label: 'Border', fromRow: 1, toRow: 2 }], lastOpenedAt: at(2),
    }],
    assets: [{ id: assetId, mimeType: 'image/png', bytes: imageBytes, createdAt: at(0) }],
  };
}
