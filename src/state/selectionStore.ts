// Rectangle selection and clipboard (ED-07). In memory only.

import { create } from 'zustand';
import type { Rect } from '../core/chart/selection';
import type { Grid } from '../core/chart/transform';

interface SelectionState {
  rect: Rect | null;
  clipboard: Grid | null;
  /** Background cells of a moved or pasted selection do not overwrite (default on, ED-07). */
  transparent: boolean;
  setRect: (r: Rect | null) => void;
  setClipboard: (g: Grid | null) => void;
  setTransparent: (v: boolean) => void;
}

export const useSelection = create<SelectionState>()((set) => ({
  rect: null,
  clipboard: null,
  transparent: true,
  setRect: (rect) => set({ rect }),
  setClipboard: (clipboard) => set({ clipboard }),
  setTransparent: (transparent) => set({ transparent }),
}));
