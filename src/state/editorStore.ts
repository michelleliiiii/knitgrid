// The chart open in the Design tab: its current content, undo history and
// autosave (plan §4.7, §4.8; ED-17, ED-18). History lives in memory only and is
// cleared when the chart is closed (A-02).

import { create } from 'zustand';
import { applyEdit, type Edit } from '../core/chart/edits';
import {
  canRedo as historyCanRedo, canUndo as historyCanUndo, emptyHistory, perform as historyPerform,
  record as historyRecord, redo as historyRedo, undo as historyUndo, type History,
} from '../core/chart/history';
import type { Chart, UUID } from '../core/model/types';
import { putEntity } from '../storage/repositories';
import { cleanUpAssets } from './assets';
import { Autosaver, CHART_SAVE_DELAY_MS, type SaveStatus } from './autosave';
import { getDb } from './db';
import { nowIso } from './ids';
import { useLibrary } from './libraryStore';
import { useSettings } from './settingsStore';

export const autosaver = new Autosaver();

interface EditorState {
  chart: Chart | null;
  history: History;
  saveStatus: SaveStatus;
  /** Opens a chart from the library. Returns false if it does not exist. */
  open: (id: UUID) => boolean;
  /** Saves anything pending and closes the chart (clears undo history). */
  close: () => Promise<void>;
  /** Applies an edit and records it for undo. */
  perform: (edit: Edit) => void;
  /** Records an edit whose result is already shown (e.g. a stroke painted live). */
  commit: (edit: Edit, chartAfter: Chart) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  /** Name and other details that are not part of undo (CR-06: rename is not undoable). */
  updateDetails: (patch: Partial<Pick<Chart, 'name' | 'folderId'>>) => void;
}

autosaver.subscribe((status) => useEditor.setState({ saveStatus: status }));

/** Stores the new version: in memory at once, in IndexedDB after a short pause. */
function store(chart: Chart): Chart {
  const saved = { ...chart, updatedAt: nowIso() };
  useLibrary.getState().replaceChartInMemory(saved);
  autosaver.schedule(`chart:${saved.id}`, async () => {
    const latest = useEditor.getState().chart;
    const toSave = latest && latest.id === saved.id ? latest : saved;
    await putEntity(getDb(), 'chart', toSave);
    if (useSettings.getState().settings) await useSettings.getState().markChanged();
  }, CHART_SAVE_DELAY_MS);
  return saved;
}

export const useEditor = create<EditorState>()((set, get) => ({
  chart: null,
  history: emptyHistory(),
  saveStatus: 'saved',

  open(id) {
    const current = get().chart;
    if (current?.id === id) return true;
    const chart = useLibrary.getState().charts.find((c) => c.id === id);
    if (!chart) return false;
    if (current) void autosaver.flush();
    set({ chart, history: emptyHistory() });
    return true;
  },

  async close() {
    await autosaver.flush();
    set({ chart: null, history: emptyHistory() });
    // A removed or replaced reference image stays until here, so undo can bring it back (REF-04).
    await cleanUpAssets();
  },

  perform(edit) {
    const { chart, history } = get();
    if (!chart) return;
    const next = historyPerform(chart, history, edit);
    set({ chart: store(next.chart), history: next.history });
  },

  commit(edit, chartAfter) {
    const { chart, history } = get();
    if (!chart) return;
    set({ chart: store(chartAfter), history: historyRecord(history, edit) });
  },

  undo() {
    const { chart, history } = get();
    if (!chart || !historyCanUndo(history)) return;
    const next = historyUndo(chart, history);
    set({ chart: store(next.chart), history: next.history });
  },

  redo() {
    const { chart, history } = get();
    if (!chart || !historyCanRedo(history)) return;
    const next = historyRedo(chart, history);
    set({ chart: store(next.chart), history: next.history });
  },

  canUndo: () => historyCanUndo(get().history),
  canRedo: () => historyCanRedo(get().history),

  updateDetails(patch) {
    const { chart } = get();
    if (!chart) return;
    set({ chart: store({ ...chart, ...patch }) });
  },
}));

export { applyEdit };
