import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { rememberedFolder } from '../app/folderRoute';
import { folderHash, parseSub } from '../app/routes';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** The project id in "#/knit/<id>", or null on the project list. */
export function useOpenProjectId(): string | null {
  const sub = useSyncExternalStore(subscribe, () => parseSub(window.location.hash));
  return sub || null;
}

export function openProject(id: string) {
  window.location.hash = `#/knit/${id}`;
}

/** Back to the list, in the folder it was opened from. */
export function closeProjectRoute() {
  window.location.hash = folderHash('knit', rememberedFolder('knit'));
}

/** A chart waiting to become a new project ("Start knitting" in the Library or the editor). */
export const usePendingStart = create<{ chartId: string | null; clear: () => void }>()((set) => ({
  chartId: null,
  clear: () => set({ chartId: null }),
}));

/** Goes to the Knit tab and opens the new-project form with this chart chosen (KNT-01). */
export function startKnitting(chartId: string) {
  usePendingStart.setState({ chartId });
  window.location.hash = '#/knit';
}
