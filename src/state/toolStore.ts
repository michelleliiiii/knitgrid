// The active tool and its options (plan §4.1 toolStore; ED-01 to ED-08, ED-14, CMP-01 to CMP-05).

import { create } from 'zustand';
import type { ShapeKind } from '../core/chart/shapes';
import { NO_MIRROR, type MirrorAxes } from '../core/chart/mirror';
import { clampBrush } from '../core/chart/geometry';
import type { PenValue, Tool } from '../core/chart/tools';

/** Insert tool: an outline shape (owner's decision 2026-12-05), the reference image (REF) or a chart (CMP). */
export type InsertKind = ShapeKind | 'image' | 'chart';

interface ToolState {
  tool: Tool;
  pen: PenValue;
  brush: number;
  insert: InsertKind;
  /** The shape Insert → Shapes goes back to. */
  lastShape: ShapeKind;
  /** The inserted chart being worked on (Insert → Chart dropdown, owner), or null. */
  activeObjectId: string | null;
  /** CMP-08 "Modify" (owner): in Insert → Chart, one finger paints the chosen inserted chart instead of moving it. */
  editObject: boolean;
  /** Mirror drawing axes (ED-08); both null = off. Stays on when another tool is chosen. */
  mirror: MirrorAxes;
  setMirror: (m: MirrorAxes) => void;
  setTool: (t: Tool) => void;
  setPen: (v: PenValue) => void;
  setBrush: (n: number) => void;
  setInsert: (k: InsertKind) => void;
  setActiveObject: (id: string | null) => void;
  setEditObject: (on: boolean) => void;
}

export const useTools = create<ToolState>()((set) => ({
  tool: 'pen',
  pen: 1,
  brush: 1,
  insert: 'rectangle',
  lastShape: 'rectangle',
  activeObjectId: null,
  editObject: false,
  mirror: NO_MIRROR,
  setMirror: (mirror) => set({ mirror }),
  setTool: (tool) => set({ tool, editObject: false }),
  setPen: (pen) => set({ pen }),
  setBrush: (n) => set({ brush: clampBrush(n) }),
  setInsert: (insert) => set(insert === 'image' || insert === 'chart' ? { insert, editObject: false } : { insert, lastShape: insert, editObject: false }),
  setActiveObject: (activeObjectId) => set(activeObjectId ? { activeObjectId } : { activeObjectId, editObject: false }),
  setEditObject: (editObject) => set({ editObject }),
}));

/** CMP-08: the inserted chart being modified (Insert → Chart → Modify), or null. */
export function editTargetObject<O extends { id: string }>(
  objects: readonly O[], s: Pick<ToolState, 'editObject' | 'activeObjectId' | 'tool' | 'insert'>,
): O | null {
  if (s.tool !== 'insert' || s.insert !== 'chart' || !s.editObject || !s.activeObjectId) return null;
  return objects.find((o) => o.id === s.activeObjectId) ?? null;
}
