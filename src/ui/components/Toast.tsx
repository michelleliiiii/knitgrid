import { useEffect } from 'react';
import { create } from 'zustand';

export interface ToastOptions {
  /** A button in the toast, e.g. Undo (KNT-10); pressing it also hides the toast. */
  action?: { label: string; run: () => void } | undefined;
  /** How long an info toast stays, in ms (default 3000). */
  ms?: number | undefined;
}

interface ToastState {
  message: string | null;
  kind: 'info' | 'error';
  options: ToastOptions;
  /** Changes for every new toast, so the same text shown twice restarts the timer. */
  serial: number;
  show: (message: string, kind?: 'info' | 'error', options?: ToastOptions) => void;
  hide: () => void;
}

/** One short message at a time; errors stay until dismissed. */
export const useToast = create<ToastState>()((set, get) => ({
  message: null,
  kind: 'info',
  options: {},
  serial: 0,
  show: (message, kind = 'info', options = {}) => set({ message, kind, options, serial: get().serial + 1 }),
  hide: () => set({ message: null, options: {} }),
}));

export function Toast({ dismissLabel }: { dismissLabel: string }) {
  const { message, kind, options, serial, hide } = useToast();
  const ms = options.ms ?? 3000;
  useEffect(() => {
    if (!message || kind === 'error') return;
    const t = setTimeout(hide, ms);
    return () => clearTimeout(t);
  }, [message, kind, hide, ms, serial]);
  if (!message) return null;
  const action = options.action;
  return (
    <div className={`kg-toast kg-toast--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span className="kg-toast__text">{message}</span>
      {action && <button type="button" className="kg-btn kg-btn--plain" onClick={() => { hide(); action.run(); }}>{action.label}</button>}
      <button type="button" className="kg-btn kg-btn--plain" onClick={hide}>{dismissLabel}</button>
    </div>
  );
}
