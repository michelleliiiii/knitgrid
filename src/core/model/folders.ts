// Folder names (owner decision): names are case-sensitive, and no two folders
// may have exactly the same name. "Scarf" and "scarf" are different folders.
// Only spaces at the start and end are ignored, since they are invisible.

import type { Folder, UUID } from './types';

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
