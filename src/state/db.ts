import { KnitGridDb } from '../storage/db';

let db: KnitGridDb | null = null;

/** The app's database, opened on first use. */
export function getDb(): KnitGridDb {
  db ??= new KnitGridDb();
  return db;
}

/** Tests: use a separate database. */
export function setDbForTests(next: KnitGridDb | null) {
  db = next;
}
