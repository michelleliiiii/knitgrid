import { useSyncExternalStore } from 'react';
import { folderHash, parseFolder, parseSub, parseTab, type Tab } from './routes';

/** Tabs with a folder list (charts in Design, projects in Knit). */
export type FolderTab = Extract<Tab, 'design' | 'knit'>;

// The last folder shown in each tab, so switching tabs (or closing a chart or a
// project) comes back to it.
const remembered: Record<FolderTab, string | null> = { design: null, knit: null };

function note() {
  const hash = window.location.hash;
  const tab = parseTab(hash);
  if ((tab === 'design' || tab === 'knit') && parseSub(hash) === '') remembered[tab] = parseFolder(hash);
}
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', note);
  note();
}

export function rememberedFolder(tab: FolderTab): string | null {
  return remembered[tab];
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** The folder open in this tab's list (from the hash), or null for the main list. */
export function useOpenFolderId(tab: FolderTab): string | null {
  return useSyncExternalStore(subscribe, () => {
    const hash = window.location.hash;
    return parseTab(hash) === tab ? parseFolder(hash) : null;
  });
}

interface BackState { kgFolderBack: string }

/** Opens a folder as a new history step (going into it). */
export function enterFolder(tab: FolderTab, id: string | null) {
  const from = parseFolder(window.location.hash);
  window.location.hash = folderHash(tab, id);
  // Remember where this step came from: "back" to that folder is a history step back.
  window.history.replaceState({ kgFolderBack: from ?? '' } satisfies BackState, '');
}

/** Shows a folder in place of the current one (no new history step). */
export function showFolder(tab: FolderTab, id: string | null) {
  window.history.replaceState(null, '', folderHash(tab, id));
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** Goes up to the folder above: a history step back when that is where we came from. */
export function leaveFolder(tab: FolderTab, parentId: string | null) {
  const state = window.history.state as Partial<BackState> | null;
  if (state && state.kgFolderBack === (parentId ?? '')) window.history.back();
  else showFolder(tab, parentId);
}
