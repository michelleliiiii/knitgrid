import { useSyncExternalStore } from 'react';
import { parseSub } from '../app/routes';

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

export function closeChartRoute() {
  window.location.hash = '#/design';
}
