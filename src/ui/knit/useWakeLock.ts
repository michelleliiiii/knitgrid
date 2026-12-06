import { useEffect } from 'react';

/**
 * KNT-12: keeps the screen on while `active` (the tracker is open and the
 * setting is on). Asks again whenever the page comes back to the foreground,
 * because the browser drops the lock when it is hidden. Unsupported browsers
 * and refusals are ignored silently (iOS Home Screen apps need 18.4, plan §9).
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let stopped = false;
    const acquire = async () => {
      if (stopped || document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return;
      try {
        const s = await navigator.wakeLock.request('screen');
        if (stopped) void s.release().catch(() => undefined);
        else sentinel = s;
      } catch {
        // Not allowed now (low battery, not visible…): try again on the next return.
      }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void acquire(); };
    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisible);
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => undefined);
    };
  }, [active]);
}
