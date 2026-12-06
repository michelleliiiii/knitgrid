// Library data in memory, kept in sync with IndexedDB (LIB-01 to LIB-06).
// Every action writes to the database first and updates memory only after the
// write succeeded, so the screen never shows something that was not saved.

import { create } from 'zustand';
import {
  duplicateChart as duplicateChartCore, moveChartToFolder, moveProjectToFolder, renameChart as renameChartCore, renameFolder as renameFolderCore, unfileCharts, unfileProjects,
} from '../core/library/charts';
import { liftSubfolders, setFolderParent } from '../core/model/folders';
import { createChart as createChartCore, createFolder as createFolderCore, type NewChartParams } from '../core/model/factories';
import {
  createProject as createProjectCore, duplicateProject as duplicateProjectCore, type NewProjectParams,
} from '../core/knit/tracker';
import { requestPersistentStorage } from '../storage/persistence';
import type { Chart, Folder, FolderScope, Gauge, KnitProject, SkeinLengthUnit, StitchType, UUID, Yarn } from '../core/model/types';
import { deleteEntity, listEntities, putEntities, putEntity } from '../storage/repositories';
import { deleteChart, deleteGaugeAndUnlink, deleteYarnAndUnlink, saveYarnAndUnlink } from '../storage/library';
import { validateYarn } from '../core/model/validate';
import { getDb } from './db';
import { newId, nowIso } from './ids';
import { useSettings } from './settingsStore';

/** Every successful change counts for the backup reminder. */
const changed = () => useSettings.getState().settings && useSettings.getState().markChanged();

export interface YarnDraft {
  name: string;
  weight: string;
  /** The yarn's colors; a color without id is new (owner 2026-12-06: several colors per yarn). */
  colors: { id?: UUID; hex: string; name: string }[];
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
  /** LIB-05 folders. Names must be checked with checkFolderName first. */
  /** No scope = chart folder (Design); 'project' = project folder (Knit). */
  createFolder: (name: string, scope?: FolderScope, parentId?: UUID | null) => Promise<Folder>;
  /** Moves a folder (with everything in it) into another folder; check with checkFolderMove first. */
  moveFolder: (id: UUID, parentId: UUID | null) => Promise<void>;
  /** Multiple selection (owner 2026-12-06): several charts or projects at once. */
  moveCharts: (ids: readonly UUID[], folderId: UUID | null) => Promise<void>;
  moveProjects: (ids: readonly UUID[], folderId: UUID | null) => Promise<void>;
  deleteCharts: (ids: readonly UUID[]) => Promise<void>;
  deleteProjects: (ids: readonly UUID[]) => Promise<void>;
  renameFolder: (id: UUID, name: string) => Promise<void>;
  /** Deletes a folder; its charts or projects and the folders inside it move up one level (one transaction). */
  deleteFolder: (id: UUID) => Promise<void>;
  moveChart: (chartId: UUID, folderId: UUID | null) => Promise<void>;
  moveProject: (projectId: UUID, folderId: UUID | null) => Promise<void>;
  /** Creates and saves a new chart (CR-01); asks for persistent storage after the first one (BKP-05). */
  createChart: (params: NewChartParams) => Promise<Chart>;
  /** Saves a complete chart made elsewhere (e.g. Resize → Save as a new chart). */
  addChart: (chart: Chart) => Promise<void>;
  /** Keeps the list in step with the open editor (the editor saves the chart itself). */
  replaceChartInMemory: (chart: Chart) => void;
  /** KNT-01: creates and saves a project; asks for persistent storage after the first one. */
  createProject: (params: NewProjectParams) => Promise<KnitProject>;
  /** Saves a changed project at once (list actions: rename, restart, update chart). */
  saveProject: (project: KnitProject) => Promise<void>;
  duplicateProject: (id: UUID, name: string) => Promise<KnitProject>;
  deleteProject: (id: UUID) => Promise<void>;
  /** Keeps the list in step with the open tracker (the tracker saves the project itself). */
  replaceProjectInMemory: (project: KnitProject) => void;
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
      colors: draft.colors.map((c) => ({ id: c.id ?? newId(), hex: c.hex.toUpperCase(), ...optional('name', c.name) })),
      ...optional('notes', draft.notes),
      ...(draft.skein ? { skeinLength: draft.skein.length, skeinLengthUnit: draft.skein.unit, skeinGrams: draft.skein.grams } : {}),
    };
    const issues = validateYarn(yarn);
    if (issues.length) throw new Error(`Invalid yarn: ${JSON.stringify(issues)}`);
    await saveYarnAndUnlink(getDb(), yarn, now);
    if (existing && existing.colors.some((c) => !yarn.colors.some((n) => n.id === c.id))) await get().load(); // unlinked colors
    else set({ yarns: upsert(get().yarns, yarn) });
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

  async createProject(params) {
    const first = get().projects.length === 0 && get().charts.length === 0;
    const project = createProjectCore({ id: newId(), now: nowIso() }, params);
    await putEntity(getDb(), 'project', project);
    set({ projects: [...get().projects, project] });
    await changed();
    if (first && typeof navigator !== 'undefined') void requestPersistentStorage(navigator.storage);
    return project;
  },

  async saveProject(project) {
    const saved = { ...project, updatedAt: nowIso() };
    await putEntity(getDb(), 'project', saved);
    set({ projects: upsert(get().projects, saved) });
    await changed();
  },

  async duplicateProject(id, name) {
    const p = get().projects.find((x) => x.id === id);
    if (!p) throw new Error(`No project ${id}`);
    const copy = duplicateProjectCore(p, { id: newId(), now: nowIso() }, name);
    await putEntity(getDb(), 'project', copy);
    set({ projects: [...get().projects, copy] });
    await changed();
    return copy;
  },

  async deleteProject(id) {
    await deleteEntity(getDb(), 'project', id);
    set({ projects: get().projects.filter((p) => p.id !== id) });
    await changed();
  },

  replaceProjectInMemory(project) {
    set({ projects: upsert(get().projects, project) });
  },

  async deleteChart(id) {
    await deleteChart(getDb(), id);
    set({ charts: get().charts.filter((c) => c.id !== id) });
    await changed();
  },

  async createFolder(name, scope, parentId = null) {
    let folder = createFolderCore({ id: newId(), now: nowIso() }, name.trim(), scope);
    if (parentId !== null) folder = { ...folder, parentId };
    await putEntity(getDb(), 'folder', folder);
    set({ folders: [...get().folders, folder] });
    await changed();
    return folder;
  },

  async renameFolder(id, name) {
    const folder = get().folders.find((x) => x.id === id);
    if (!folder) return;
    const renamed = renameFolderCore(folder, name, nowIso());
    if (renamed === folder) return;
    await putEntity(getDb(), 'folder', renamed);
    set({ folders: upsert(get().folders, renamed) });
    await changed();
  },

  async deleteFolder(id) {
    const db = getDb();
    const now = nowIso();
    const { changed: lifted, parentId } = liftSubfolders(get().folders, id, now);
    const moved = unfileCharts(get().charts, id, now, parentId);
    const movedProjects = unfileProjects(get().projects, id, now, parentId);
    await db.transaction('rw', [db.folders, db.charts, db.projects], async () => {
      if (lifted.length) await putEntities(db, 'folder', lifted);
      if (moved.length) await putEntities(db, 'chart', moved);
      if (movedProjects.length) await putEntities(db, 'project', movedProjects);
      await deleteEntity(db, 'folder', id);
    });
    let charts = get().charts;
    for (const c of moved) charts = upsert(charts, c);
    let projects = get().projects;
    for (const p of movedProjects) projects = upsert(projects, p);
    let folders = get().folders.filter((x) => x.id !== id);
    for (const f of lifted) folders = upsert(folders, f);
    set({ folders, charts, projects });
    await changed();
  },

  async moveFolder(id, parentId) {
    const folder = get().folders.find((x) => x.id === id);
    if (!folder) return;
    const moved = setFolderParent(folder, parentId, nowIso());
    if (moved === folder) return;
    await putEntity(getDb(), 'folder', moved);
    set({ folders: upsert(get().folders, moved) });
    await changed();
  },

  async moveCharts(ids, folderId) {
    const now = nowIso();
    const moved: Chart[] = [];
    for (const c of get().charts) {
      const m = ids.includes(c.id) ? moveChartToFolder(c, folderId, now) : c;
      if (m !== c) moved.push(m);
    }
    if (!moved.length) return;
    await putEntities(getDb(), 'chart', moved);
    let charts = get().charts;
    for (const c of moved) charts = upsert(charts, c);
    set({ charts });
    await changed();
  },

  async moveProjects(ids, folderId) {
    const now = nowIso();
    const moved: KnitProject[] = [];
    for (const p of get().projects) {
      const m = ids.includes(p.id) ? moveProjectToFolder(p, folderId, now) : p;
      if (m !== p) moved.push(m);
    }
    if (!moved.length) return;
    await putEntities(getDb(), 'project', moved);
    let projects = get().projects;
    for (const p of moved) projects = upsert(projects, p);
    set({ projects });
    await changed();
  },

  async deleteCharts(ids) {
    for (const id of ids) await deleteChart(getDb(), id);
    set({ charts: get().charts.filter((c) => !ids.includes(c.id)) });
    await changed();
  },

  async deleteProjects(ids) {
    const db = getDb();
    await db.transaction('rw', db.projects, async () => { for (const id of ids) await deleteEntity(db, 'project', id); });
    set({ projects: get().projects.filter((p) => !ids.includes(p.id)) });
    await changed();
  },

  async moveProject(projectId, folderId) {
    const project = get().projects.find((p) => p.id === projectId);
    if (!project) return;
    const moved = moveProjectToFolder(project, folderId, nowIso());
    if (moved === project) return;
    await putEntity(getDb(), 'project', moved);
    set({ projects: upsert(get().projects, moved) });
    await changed();
  },

  async moveChart(chartId, folderId) {
    const chart = get().charts.find((c) => c.id === chartId);
    if (!chart) return;
    const moved = moveChartToFolder(chart, folderId, nowIso());
    if (moved === chart) return;
    await putEntity(getDb(), 'chart', moved);
    set({ charts: upsert(get().charts, moved) });
    await changed();
  },
}));
