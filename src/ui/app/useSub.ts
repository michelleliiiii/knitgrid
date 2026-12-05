import { useCallback, useSyncExternalStore } from 'react';
import { parseSub, parseTab } from './routes';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** A tab's sub-page kept in the URL hash ("#/library/yarns"), so reloads return to it. */
export function useSub<T extends string>(allowed: readonly T[], fallback: T): [T, (sub: T) => void] {
  const raw = useSyncExternalStore(subscribe, () => parseSub(window.location.hash));
  const sub = (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const setSub = useCallback((next: T) => {
    window.history.replaceState(null, '', `#/${parseTab(window.location.hash)}/${next}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }, []);
  return [sub, setSub];
}
