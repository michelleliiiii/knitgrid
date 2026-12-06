// The project open in the Knit tab (plan §6.9). Every change is shown at once
// and saved after a short pause, and at once when the page is hidden (KNT-15,
// D-22): the shared autosaver is flushed on page hide by the app shell.

import { create } from 'zustand';
import type { KnitProject, UUID } from '../core/model/types';
import { putEntity } from '../storage/repositories';
import { PROGRESS_SAVE_DELAY_MS } from './autosave';
import { getDb } from './db';
import { autosaver } from './editorStore';
import { nowIso } from './ids';
import { useLibrary } from './libraryStore';
import { useSettings } from './settingsStore';

interface TrackerState {
  project: KnitProject | null;
  /** Opens a project from the library and notes when (KNT-02). False if it does not exist. */
  open: (id: UUID) => boolean;
  /** Saves anything waiting and closes the project. */
  close: () => Promise<void>;
  /** Applies a change (a pure function from core/knit/tracker); no-op changes are not saved. */
  update: (change: (p: KnitProject) => KnitProject) => void;
}

/** Saves the newest version soon; an edit (not just opening) also counts for the backup reminder. */
function schedule(project: KnitProject, edited: boolean) {
  autosaver.schedule(`project:${project.id}`, async () => {
    const latest = useTracker.getState().project;
    await putEntity(getDb(), 'project', latest && latest.id === project.id ? latest : project);
    if (edited && useSettings.getState().settings) await useSettings.getState().markChanged();
  }, PROGRESS_SAVE_DELAY_MS);
}

export const useTracker = create<TrackerState>()((set, get) => ({
  project: null,

  open(id) {
    const current = get().project;
    if (current?.id === id) return true;
    const found = useLibrary.getState().projects.find((p) => p.id === id);
    if (!found) return false;
    if (current) void autosaver.flush();
    // Opening is not an edit: updatedAt stays, only lastOpenedAt changes.
    const project = { ...found, lastOpenedAt: nowIso() };
    useLibrary.getState().replaceProjectInMemory(project);
    set({ project });
    schedule(project, false);
    return true;
  },

  async close() {
    await autosaver.flush();
    set({ project: null });
  },

  update(change) {
    const current = get().project;
    if (!current) return;
    const next = change(current);
    if (next === current) return;
    const saved = { ...next, updatedAt: nowIso() };
    useLibrary.getState().replaceProjectInMemory(saved);
    set({ project: saved });
    schedule(saved, true);
  },
}));
