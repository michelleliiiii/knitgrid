import { useCallback, useSyncExternalStore } from 'react';
import { parseTab, tabHash, type Tab } from './routes';

// The current tab lives in the URL hash, so a reload (or the iOS app being
// relaunched) returns to the same tab, and no server routing is needed.
function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useTab(): [Tab, (tab: Tab) => void] {
  const tab = useSyncExternalStore(subscribe, () => parseTab(window.location.hash));
  const setTab = useCallback((next: Tab) => {
    // replaceState: switching tabs should not build up a back-button history.
    window.history.replaceState(null, '', tabHash(next));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }, []);
  return [tab, setTab];
}
