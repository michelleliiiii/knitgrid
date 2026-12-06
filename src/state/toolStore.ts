// The active tool and its options (plan §4.1 toolStore; ED-01 to ED-08, ED-14).

import { create } from 'zustand';
import type { ShapeKind } from '../core/chart/shapes';
import { NO_MIRROR, type MirrorAxes } from '../core/chart/mirror';
import { clampBrush } from '../core/chart/geometry';
import type { PenValue, Tool } from '../core/chart/tools';

export type InsertKind = ShapeKind | 'image';

interface ToolState {
  tool: Tool;
  pen: PenValue;
  brush: number;
  /** Insert tool: an outline shape (owner's decision 2026-12-05) or the reference image (REF). */
  insert: InsertKind;
  /** Mirror drawing axes (ED-08); both null = off. Stays on when another tool is chosen. */
  mirror: MirrorAxes;
  setMirror: (m: MirrorAxes) => void;
  setTool: (t: Tool) => void;
  setPen: (v: PenValue) => void;
  setBrush: (n: number) => void;
  setInsert: (k: InsertKind) => void;
}

export const useTools = create<ToolState>()((set) => ({
  tool: 'pen',
  pen: 1,
  brush: 1,
  insert: 'rectangle',
  mirror: NO_MIRROR,
  setMirror: (mirror) => set({ mirror }),
  setTool: (tool) => set({ tool }),
  setPen: (pen) => set({ pen }),
  setBrush: (n) => set({ brush: clampBrush(n) }),
  setInsert: (insert) => set({ insert }),
}));
