import { afterEach } from 'vitest';
import { KnitGridDb } from '../../src/storage/db';

const open: KnitGridDb[] = [];
let n = 0;

/** A fresh, empty database per test (IndexedDB is provided by fake-indexeddb). */
export function freshDb(): KnitGridDb {
  const db = new KnitGridDb(`knitgrid-test-${++n}`);
  open.push(db);
  return db;
}

afterEach(async () => {
  for (const db of open.splice(0)) await db.delete();
});
