// Library data in memory, kept in sync with IndexedDB (LIB-01 to LIB-06).
// Every action writes to the database first and updates memory only after the
// write succeeded, so the screen never shows something that was not saved.

import { create } from 'zustand';
import { duplicateChart as duplicateChartCore, renameChart as renameChartCore } from '../core/library/charts';
import { createChart as createChartCore, type NewChartParams } from '../core/model/factories';
import { requestPersistentStorage } from '../storage/persistence';
import type { Chart, Folder, Gauge, KnitProject, SkeinLengthUnit, StitchType, UUID, Yarn } from '../core/model/types';
import { listEntities, putEntity } from '../storage/repositories';
import { deleteChart, deleteGaugeAndUnlink, deleteYarnAndUnlink } from '../storage/library';
import { getDb } from './db';
import { newId, nowIso } from './ids';
import { useSettings } from './settingsStore';

/** Every successful change counts for the backup reminder. */
const changed = () => useSettings.getState().settings && useSettings.getState().markChanged();

export interface YarnDraft {
  name: string;
  weight: string;
  colorHex: string;
  colorName: string;
  notes: string;
  /** Length and weight from the label, or null when not given. */
  skein: { length: number; unit: SkeinLengthUnit; grams: number } | null;
}

export interface GaugeDraft {
  yarnId: UUID | null;
  stitchType: StitchType;
  stitchTypeLabel: string;
  needleSize: string;
  stitchesPer10cm: number;
  rowsPer10cm: number;
}

interface LibraryState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  yarns: Yarn[];
  gauges: Gauge[];
  folders: Folder[];
  charts: Chart[];
  projects: KnitProject[];
  load: () => Promise<void>;
  saveYarn: (draft: YarnDraft, id?: UUID) => Promise<Yarn>;
  deleteYarn: (id: UUID) => Promise<void>;
  saveGauge: (draft: GaugeDraft, id?: UUID) => Promise<Gauge>;
  deleteGauge: (id: UUID) => Promise<void>;
  renameChart: (id: UUID, name: string) => Promise<void>;
  duplicateChart: (id: UUID, name: string) => Promise<Chart>;
  deleteChart: (id: UUID) => Promise<void>;
  /** Creates and saves a new chart (CR-01); asks for persistent storage after the first one (BKP-05). */
  createChart: (params: NewChartParams) => Promise<Chart>;
  /** Saves a complete chart made elsewhere (e.g. Resize → Save as a new chart). */
  addChart: (chart: Chart) => Promise<void>;
  /** Keeps the list in step with the open editor (the editor saves the chart itself). */
  replaceChartInMemory: (chart: Chart) => void;
}

/** Optional text fields are left out when empty. */
function optional<K extends string>(key: K, value: string): { [P in K]?: string } {
  const v = value.trim();
  return (v ? { [key]: v } : {}) as { [P in K]?: string };
}

function upsert<T extends { id: UUID }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  return i < 0 ? [...list, item] : list.map((x) => (x.id === item.id ? item : x));
}

export const useLibrary = create<LibraryState>()((set, get) => ({
  status: 'idle',
  yarns: [],
  gauges: [],
  folders: [],
  charts: [],
  projects: [],

  async load() {
    set({ status: 'loading' });
    try {
      const db = getDb();
      const [yarns, gauges, folders, charts, projects] = await Promise.all([
        listEntities(db, 'yarn'), listEntities(db, 'gauge'), listEntities(db, 'folder'),
        listEntities(db, 'chart'), listEntities(db, 'project'),
      ]);
      set({ status: 'ready', yarns, gauges, folders, charts, projects });
    } catch (error) {
      set({ status: 'error' });
      throw error;
    }
  },

  async saveYarn(draft, id) {
    const now = nowIso();
    const existing = id ? get().yarns.find((y) => y.id === id) : undefined;
    const yarn: Yarn = {
      id: existing?.id ?? newId(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      name: draft.name.trim(),
      weight: draft.weight.trim(),
      colorHex: draft.colorHex.toUpperCase(),
      ...optional('colorName', draft.colorName),
      ...optional('notes', draft.notes),
      ...(draft.skein ? { skeinLength: draft.skein.length, skeinLengthUnit: draft.skein.unit, skeinGrams: draft.skein.grams } : {}),
    };
    await putEntity(getDb(), 'yarn', yarn);
    set({ yarns: upsert(get().yarns, yarn) });
    await changed();
    return yarn;
  },

  async deleteYarn(id) {
    await deleteYarnAndUnlink(getDb(), id, nowIso());
    await changed();
    await get().load(); // gauges, charts and projects may have changed
  },

  async saveGauge(draft, id) {
    const now = nowIso();
    const existing = id ? get().gauges.find((g) => g.id === id) : undefined;
    const gauge: Gauge = {
      id: existing?.id ?? newId(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      yarnId: draft.yarnId,
      stitchType: draft.stitchType,
      ...(draft.stitchType === 'other' ? optional('stitchTypeLabel', draft.stitchTypeLabel) : {}),
      needleSize: draft.needleSize.trim(),
      stitchesPer10cm: draft.stitchesPer10cm,
      rowsPer10cm: draft.rowsPer10cm,
    };
    await putEntity(getDb(), 'gauge', gauge);
    set({ gauges: upsert(get().gauges, gauge) });
    await changed();
    return gauge;
  },

  async deleteGauge(id) {
    await deleteGaugeAndUnlink(getDb(), id, nowIso());
    await changed();
    await get().load();
  },

  async renameChart(id, name) {
    const chart = get().charts.find((c) => c.id === id);
    if (!chart) return;
    const renamed = renameChartCore(chart, name, nowIso());
    await putEntity(getDb(), 'chart', renamed);
    set({ charts: upsert(get().charts, renamed) });
    await changed();
  },

  async duplicateChart(id, name) {
    const chart = get().charts.find((c) => c.id === id);
    if (!chart) throw new Error(`No chart ${id}`);
    const copy = duplicateChartCore(chart, { id: newId(), now: nowIso() }, name, newId);
    await putEntity(getDb(), 'chart', copy);
    set({ charts: [...get().charts, copy] });
    await changed();
    return copy;
  },

  async createChart(params) {
    const firstChart = get().charts.length === 0;
    const chart = createChartCore({ id: newId(), now: nowIso() }, params);
    await putEntity(getDb(), 'chart', chart);
    set({ charts: [...get().charts, chart] });
    await changed();
    if (firstChart && typeof navigator !== 'undefined') void requestPersistentStorage(navigator.storage);
    return chart;
  },

  async addChart(chart) {
    await putEntity(getDb(), 'chart', chart);
    set({ charts: [...get().charts, chart] });
    await changed();
  },

  replaceChartInMemory(chart) {
    set({ charts: upsert(get().charts, chart) });
  },

  async deleteChart(id) {
    await deleteChart(getDb(), id);
    set({ charts: get().charts.filter((c) => c.id !== id) });
    await changed();
  },
}));
