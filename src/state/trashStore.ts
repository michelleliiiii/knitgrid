// The Recently deleted bin for the Settings page (owner 2026-12-06).

import { create } from 'zustand';
import { sortTrash } from '../core/library/trash';
import type { TrashEntry, TrashKind, UUID } from '../core/model/types';
import { deleteFromTrash, emptyTrash, listTrash, restoreFromTrash, type RestoreResult } from '../storage/trash';
import { cleanUpAssets } from './assets';
import { getDb } from './db';
import { nowIso } from './ids';
import { useLibrary } from './libraryStore';
import { useSettings } from './settingsStore';

interface TrashState {
  entries: TrashEntry[];
  load: () => Promise<void>;
  restore: (kind: TrashKind, id: UUID) => Promise<RestoreResult>;
  remove: (kind: TrashKind, id: UUID) => Promise<void>;
  empty: () => Promise<void>;
}

export const useTrash = create<TrashState>()((set, get) => ({
  entries: [],

  async load() {
    set({ entries: sortTrash(await listTrash(getDb())) });
  },

  async restore(kind, id) {
    const result = await restoreFromTrash(getDb(), kind, id, nowIso());
    await get().load();
    if (result === 'restored') {
      await useLibrary.getState().load(); // links to it may have changed too
      if (useSettings.getState().settings) await useSettings.getState().markChanged();
    }
    return result;
  },

  async remove(kind, id) {
    await deleteFromTrash(getDb(), kind, id);
    await get().load();
    await cleanUpAssets();
  },

  async empty() {
    await emptyTrash(getDb());
    await get().load();
    await cleanUpAssets();
  },
}));
