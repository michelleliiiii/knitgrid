import { useCallback, useSyncExternalStore } from 'react';
import { rememberedFolder } from './folderRoute';
import { folderHash, parseTab, tabHash, type Tab } from './routes';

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
    // Design and Knit come back to the folder last shown there; tapping the tab
    // you are already on goes to its main list (owner 2026-12-11, like iOS).
    const same = parseTab(window.location.hash) === next;
    const hash = !same && (next === 'design' || next === 'knit') ? folderHash(next, rememberedFolder(next)) : tabHash(next);
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }, []);
  return [tab, setTab];
}
