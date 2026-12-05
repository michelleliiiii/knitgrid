// Reading and writing entities. Every write is validated with the core
// validators first, so invalid data never reaches the database. Callers set
// updatedAt (state layer); storage never changes entity content.

import { InvalidEntityError } from '../core/model/factories';
import type { EntityByKind, EntityKind, UUID } from '../core/model/types';
import {
  validateChart, validateFolder, validateGauge, validateKnitProject, validateYarn, type ValidationIssue,
} from '../core/model/validate';
import { tableFor, type KnitGridDb } from './db';

const VALIDATORS: { [K in EntityKind]: (v: unknown) => ValidationIssue[] } = {
  yarn: validateYarn,
  gauge: validateGauge,
  folder: validateFolder,
  chart: validateChart,
  project: validateKnitProject,
};

export function assertValid<K extends EntityKind>(kind: K, entity: EntityByKind[K]): void {
  const issues = VALIDATORS[kind](entity);
  if (issues.length) throw new InvalidEntityError(kind, issues);
}

export async function listEntities<K extends EntityKind>(db: KnitGridDb, kind: K): Promise<EntityByKind[K][]> {
  return tableFor(db, kind).toArray();
}

export async function getEntity<K extends EntityKind>(db: KnitGridDb, kind: K, id: UUID): Promise<EntityByKind[K] | undefined> {
  return tableFor(db, kind).get(id);
}

/** Inserts or replaces one entity after validating it. */
export async function putEntity<K extends EntityKind>(db: KnitGridDb, kind: K, entity: EntityByKind[K]): Promise<void> {
  assertValid(kind, entity);
  await tableFor(db, kind).put(entity);
}

/** Inserts or replaces several entities of one kind in one transaction. */
export async function putEntities<K extends EntityKind>(db: KnitGridDb, kind: K, entities: EntityByKind[K][]): Promise<void> {
  for (const e of entities) assertValid(kind, e);
  await tableFor(db, kind).bulkPut(entities);
}

export async function deleteEntity(db: KnitGridDb, kind: EntityKind, id: UUID): Promise<void> {
  await tableFor(db, kind).delete(id);
}
