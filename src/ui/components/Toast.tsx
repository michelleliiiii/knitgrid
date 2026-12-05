import { useEffect } from 'react';
import { create } from 'zustand';

interface ToastState {
  message: string | null;
  kind: 'info' | 'error';
  show: (message: string, kind?: 'info' | 'error') => void;
  hide: () => void;
}

/** One short message at a time; errors stay until dismissed. */
export const useToast = create<ToastState>()((set) => ({
  message: null,
  kind: 'info',
  show: (message, kind = 'info') => set({ message, kind }),
  hide: () => set({ message: null }),
}));

export function Toast({ dismissLabel }: { dismissLabel: string }) {
  const { message, kind, hide } = useToast();
  useEffect(() => {
    if (!message || kind === 'error') return;
    const t = setTimeout(hide, 3000);
    return () => clearTimeout(t);
  }, [message, kind, hide]);
  if (!message) return null;
  return (
    <div className={`kg-toast kg-toast--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span className="kg-toast__text">{message}</span>
      <button type="button" className="kg-btn kg-btn--plain" onClick={hide}>{dismissLabel}</button>
    </div>
  );
}
