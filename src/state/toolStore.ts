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
  /** Mirror drawing axes (ED-08); both null = off. Stays on when another tool is chosen. */
  mirror: MirrorAxes;
  setMirror: (m: MirrorAxes) => void;
  setTool: (t: Tool) => void;
  setPen: (v: PenValue) => void;
  setBrush: (n: number) => void;
  setInsert: (k: InsertKind) => void;
  setActiveObject: (id: string | null) => void;
}

export const useTools = create<ToolState>()((set) => ({
  tool: 'pen',
  pen: 1,
  brush: 1,
  insert: 'rectangle',
  lastShape: 'rectangle',
  activeObjectId: null,
  mirror: NO_MIRROR,
  setMirror: (mirror) => set({ mirror }),
  setTool: (tool) => set({ tool }),
  setPen: (pen) => set({ pen }),
  setBrush: (n) => set({ brush: clampBrush(n) }),
  setInsert: (insert) => set(insert === 'image' || insert === 'chart' ? { insert } : { insert, lastShape: insert }),
  setActiveObject: (activeObjectId) => set({ activeObjectId }),
}));
