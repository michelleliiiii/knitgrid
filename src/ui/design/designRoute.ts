import { useSyncExternalStore } from 'react';
import { rememberedFolder } from '../app/folderRoute';
import { folderHash, parseSub } from '../app/routes';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** The chart id in "#/design/<id>", or null on the Design home screen. */
export function useOpenChartId(): string | null {
  const sub = useSyncExternalStore(subscribe, () => parseSub(window.location.hash));
  return sub || null;
}

export function openChart(id: string) {
  window.location.hash = `#/design/${id}`;
}

/** Back to the list, in the folder it was opened from. */
export function closeChartRoute() {
  window.location.hash = folderHash('design', rememberedFolder('design'));
}
