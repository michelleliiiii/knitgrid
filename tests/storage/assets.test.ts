import { describe, expect, it } from 'vitest';
import type { Asset, Chart } from '../../src/core/model/types';
import { deleteUnusedAssets, getAsset, putAsset } from '../../src/storage/assets';
import { putEntity } from '../../src/storage/repositories';
import { at, exampleChart } from '../fixtures/example';
import { freshDb } from './helpers';

const asset = (c: string): Asset => ({ id: c.repeat(64), mimeType: 'image/png', bytes: new Uint8Array([1, 2, 3]), createdAt: at(0) });
const withImage = (chart: Chart, assetId: string): Chart => ({
  ...chart,
  referenceImage: { assetId, pixelWidth: 10, pixelHeight: 10, x: 0, y: 0, scale: 1, opacity: 0.4, visible: true },
});

describe('reference image assets (REF-01, REF-04)', () => {
  it('stores an asset once per content hash', async () => {
    const db = freshDb();
    await putAsset(db, asset('a'));
    await putAsset(db, { ...asset('a'), createdAt: at(5) });
    expect((await getAsset(db, 'a'.repeat(64)))!.createdAt).toBe(at(0));
    expect(await db.assets.count()).toBe(1);
  });

  it('deletes only assets no chart or previous chart version uses', async () => {
    const db = freshDb();
    await Promise.all(['a', 'b', 'c'].map((c) => putAsset(db, asset(c))));
    const chart = withImage(exampleChart(), 'a'.repeat(64));
    await putEntity(db, 'chart', chart);
    await db.previousVersions.put({ kind: 'chart', entityId: chart.id, savedAt: at(1), data: withImage(chart, 'b'.repeat(64)) });
    expect(await deleteUnusedAssets(db)).toEqual(['c'.repeat(64)]);
    expect((await db.assets.toCollection().primaryKeys()).sort()).toEqual(['a'.repeat(64), 'b'.repeat(64)]);
  });
});
