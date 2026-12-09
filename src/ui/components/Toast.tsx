import { useEffect } from 'react';
import { createPortal } from 'react-dom';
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
  /** The dialog that was on top when the toast was shown: the toast goes inside it (owner 2026-12-09). */
  host: HTMLElement | null;
  show: (message: string, kind?: 'info' | 'error', options?: ToastOptions) => void;
  hide: () => void;
}

/** The topmost open dialog, if any: a toast must be inside it, or the dialog covers it (owner 2026-12-09). */
function topDialog(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const open = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
  return open.length ? open[open.length - 1]! : null;
}

/** One short message at a time; errors stay until dismissed. */
export const useToast = create<ToastState>()((set, get) => ({
  message: null,
  kind: 'info',
  options: {},
  serial: 0,
  host: null,
  show: (message, kind = 'info', options = {}) => set({ message, kind, options, serial: get().serial + 1, host: topDialog() }),
  hide: () => set({ message: null, options: {}, host: null }),
}));

export function Toast({ dismissLabel }: { dismissLabel: string }) {
  const { message, kind, options, serial, hide, host } = useToast();
  const ms = options.ms ?? 3000;
  useEffect(() => {
    if (!message || kind === 'error') return;
    const t = setTimeout(hide, ms);
    return () => clearTimeout(t);
  }, [message, kind, hide, ms, serial]);
  if (!message) return null;
  const action = options.action;
  const box = (
    <div className={`kg-toast kg-toast--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span className="kg-toast__text">{message}</span>
      {action && <button type="button" className="kg-btn kg-btn--plain" onClick={() => { hide(); action.run(); }}>{action.label}</button>}
      <button type="button" className="kg-btn kg-btn--plain" onClick={hide}>{dismissLabel}</button>
    </div>
  );
  // Modal dialogs sit above everything else: a toast outside the open one is hidden behind it.
  return host && host.isConnected ? createPortal(box, host) : box;
}
