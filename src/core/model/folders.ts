// Folder names (owner decision): names are case-sensitive, and no two folders
// may have exactly the same name. "Scarf" and "scarf" are different folders.
// Only spaces at the start and end are ignored, since they are invisible.

import { MAX_FOLDER_DEPTH } from './constants';
import type { Folder, FolderScope, IsoDate, UUID } from './types';

/** Chart folders (Design) have no scope; project folders (Knit) have scope 'project'. */
export function foldersOfScope<F extends Pick<Folder, 'scope'>>(folders: readonly F[], scope: FolderScope | undefined): F[] {
  return folders.filter((f) => f.scope === scope);
}

/** The form a folder name is stored and compared in. */
export function folderNameKey(name: string): string {
  return name.trim();
}

/**
 * True when another folder already has exactly this name. Pass `exceptId`
 * when renaming, so a folder does not clash with itself.
 */
export function isFolderNameTaken(name: string, folders: readonly Folder[], exceptId?: UUID): boolean {
  const key = folderNameKey(name);
  return folders.some((f) => f.id !== exceptId && folderNameKey(f.name) === key);
}

export type FolderNameProblem = 'empty' | 'taken';

/** Checks a name before creating or renaming a folder; null means it is fine. */
export function checkFolderName(name: string, folders: readonly Folder[], exceptId?: UUID): FolderNameProblem | null {
  if (folderNameKey(name) === '') return 'empty';
  return isFolderNameTaken(name, folders, exceptId) ? 'taken' : null;
}

/**
 * `name` if no other folder has it, otherwise "name (2)", "name (3)", ...
 * (the first free one). Used when an import would create a clash.
 */
export function uniqueFolderName(name: string, folders: readonly Folder[]): string {
  const base = folderNameKey(name);
  if (!isFolderNameTaken(base, folders)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} (${n})`;
    if (!isFolderNameTaken(candidate, folders)) return candidate;
  }
}

// ---------------------------------------------------------------------------
// Folders inside folders (owner 2026-12-06): at most MAX_FOLDER_DEPTH levels.
// A folder's parent is `parentId` (absent = top level). Names are unique among
// siblings (same scope, same parent). Data from an import may hold a missing
// parent or a loop; such a folder is shown at the top level.

type Tree = Pick<Folder, 'id' | 'name' | 'scope' | 'parentId'>;

/** The parent id that counts: absent, unknown, other-scope or looping parents mean top level (null). */
export function effectiveParentId<F extends Tree>(f: F, byId: ReadonlyMap<UUID, F>): UUID | null {
  const first = f.parentId === undefined ? undefined : byId.get(f.parentId);
  if (!first || first.scope !== f.scope) return null;
  // Walk up: reaching the top (or a broken link above) is fine; coming back to a folder seen before is a loop.
  const seen = new Set<UUID>([f.id]);
  let cur: F | undefined = first;
  while (cur) {
    if (seen.has(cur.id)) return null;
    seen.add(cur.id);
    const next: F | undefined = cur.parentId === undefined ? undefined : byId.get(cur.parentId);
    cur = next && next.scope === cur.scope ? next : undefined;
  }
  return first.id;
}

function mapOf<F extends Tree>(folders: readonly F[]): Map<UUID, F> {
  return new Map(folders.map((f) => [f.id, f]));
}

/** Folders directly inside `parentId` (null = top level). Pass folders of one scope. */
export function childFolders<F extends Tree>(folders: readonly F[], parentId: UUID | null): F[] {
  const byId = mapOf(folders);
  return folders.filter((f) => effectiveParentId(f, byId) === parentId);
}

/** The folders from the top level down to `id` (empty when unknown). */
export function folderPath<F extends Tree>(folders: readonly F[], id: UUID | null): F[] {
  if (id === null) return [];
  const byId = mapOf(folders);
  const path: F[] = [];
  let cur = byId.get(id);
  while (cur) {
    path.unshift(cur);
    const pid = effectiveParentId(cur, byId);
    cur = pid === null ? undefined : byId.get(pid);
  }
  return path;
}

/** 1 for a top-level folder, 2 inside it, … */
export function folderDepth<F extends Tree>(folders: readonly F[], id: UUID): number {
  return folderPath(folders, id).length;
}

/** The folder and every folder inside it, at any level. */
export function folderSubtree<F extends Tree>(folders: readonly F[], id: UUID): Set<UUID> {
  const byId = mapOf(folders);
  const out = new Set<UUID>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      const pid = effectiveParentId(f, byId);
      if (!out.has(f.id) && pid !== null && out.has(pid)) { out.add(f.id); grew = true; }
    }
  }
  return out;
}

/** Levels in the folder's subtree, itself included (1 = no subfolders). */
export function subtreeHeight<F extends Tree>(folders: readonly F[], id: UUID): number {
  const base = folderDepth(folders, id);
  let max = base;
  for (const sid of folderSubtree(folders, id)) max = Math.max(max, folderDepth(folders, sid));
  return max - base + 1;
}

/** Whether a new folder can be made inside `parentId` (null = top level, always fine). */
export function canAddFolderIn<F extends Tree>(folders: readonly F[], parentId: UUID | null): boolean {
  return parentId === null || folderDepth(folders, parentId) < MAX_FOLDER_DEPTH;
}

export type FolderMoveProblem = 'self' | 'tooDeep' | 'taken';

/** Checks moving a folder (with everything in it) into `parentId` (null = top level). */
export function checkFolderMove<F extends Tree>(folders: readonly F[], id: UUID, parentId: UUID | null): FolderMoveProblem | null {
  const f = folders.find((x) => x.id === id);
  if (!f) return null;
  if (parentId !== null && folderSubtree(folders, id).has(parentId)) return 'self';
  const above = parentId === null ? 0 : folderDepth(folders, parentId);
  if (above + subtreeHeight(folders, id) > MAX_FOLDER_DEPTH) return 'tooDeep';
  const siblings = childFolders(folders, parentId).filter((s) => s.id !== id);
  return siblings.some((s) => folderNameKey(s.name) === folderNameKey(f.name)) ? 'taken' : null;
}

/** The folder with a new parent (null = top level). Unchanged when it is already there. */
export function setFolderParent<F extends Folder>(f: F, parentId: UUID | null, now: IsoDate): F {
  if ((f.parentId ?? null) === parentId) return f;
  const out: F = { ...f, updatedAt: now };
  if (parentId === null) delete out.parentId;
  else out.parentId = parentId;
  return out;
}

/**
 * Deleting a folder: the folders directly inside it move up to its parent
 * (renamed "Name (2)" … when the parent already has that name). Returns only
 * the changed folders. Charts and projects move up with `parentOfDeleted`.
 */
export function liftSubfolders<F extends Folder>(folders: readonly F[], id: UUID, now: IsoDate): { changed: F[]; parentId: UUID | null } {
  const f = folders.find((x) => x.id === id);
  const byId = mapOf(folders);
  const parentId = f ? effectiveParentId(f, byId) : null;
  const siblings: Folder[] = childFolders(folders, parentId).filter((s) => s.id !== id);
  const changed: F[] = [];
  for (const child of childFolders(folders, id)) {
    let moved = setFolderParent(child, parentId, now);
    const name = uniqueFolderName(moved.name, siblings);
    if (name !== moved.name) moved = { ...moved, name, updatedAt: now };
    siblings.push(moved);
    changed.push(moved);
  }
  return { changed, parentId };
}

/** Incoming folders sorted so every parent comes before its children (for import). Unreadable items keep their place at the end. */
export function parentsFirst(items: readonly unknown[]): unknown[] {
  const byId = new Map<string, { id: string; parentId?: unknown }>();
  for (const it of items) {
    const r = it as { id?: unknown; parentId?: unknown } | null;
    if (r && typeof r === 'object' && typeof r.id === 'string') byId.set(r.id, r as { id: string; parentId?: unknown });
  }
  const depth = (id: string): number => {
    let d = 0;
    const seen = new Set<string>();
    let cur = byId.get(id);
    while (cur && typeof cur.parentId === 'string' && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = byId.get(cur.parentId);
      d++;
    }
    return d;
  };
  const keyed = items.map((it, i) => {
    const id = (it as { id?: unknown } | null)?.id;
    return { it, i, d: typeof id === 'string' ? depth(id) : Number.MAX_SAFE_INTEGER };
  });
  return keyed.sort((a, b) => a.d - b.d || a.i - b.i).map((k) => k.it);
}
